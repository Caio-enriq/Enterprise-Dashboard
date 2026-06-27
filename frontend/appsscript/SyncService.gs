// ── SyncService.gs ────────────────────────────────────────────────
// Serviço de Sincronização Incremental (Chunking + Checkpoint)

const SyncService = {
  // Constantes
  BATCH_SIZE: 100, // Gap 3.1: Chunking de 100 linhas por execução
  MAX_EXECUTION_TIME_MS: 4.5 * 60 * 1000, // 4.5 minutos para garantir folga antes dos 6min

  /**
   * Inicia a sincronização a partir do zero
   */
  startSync: function(sheetId) {
    const props = PropertiesService.getScriptProperties();
    
    if (sheetId) {
      props.setProperty('MAIN_SHEET_ID', sheetId);
    }
    
    const syncId = 'sync-' + Date.now();
    props.setProperty('SYNC_CURRENT_ID', syncId);
    props.setProperty('SYNC_LAST_ROW', '1'); // Ignorar cabeçalho (0)
    
    // Iniciar log de sincronização
    setCache('sync-log-' + syncId, {
      id: syncId,
      startTime: new Date().toISOString(),
      status: 'in_progress',
      documentsProcessed: 0,
      errors: 0
    }, 86400); // 24 horas

    // Remove cache antigo dos dados processados
    clearCache('DASHBOARD_DATA');
    
    // Agendar execução inicial imediatamente para não prender a UI original (se chamado via doGet/doPost)
    this.scheduleNextBatch(10); 
    
    return syncId;
  },

  /**
   * Função executada pelo trigger para processar um lote
   */
  processSyncBatch: function() {
    const startTime = Date.now();
    const props = PropertiesService.getScriptProperties();
    const syncId = props.getProperty('SYNC_CURRENT_ID');
    const sheetId = props.getProperty('MAIN_SHEET_ID');
    
    if (!syncId || !sheetId) return; // Sincronização não configurada ou inativa
    
    const syncLog = getCache('sync-log-' + syncId);
    if (!syncLog || syncLog.status !== 'in_progress') return; // Cancelado ou já concluído
    
    let lastRow = parseInt(props.getProperty('SYNC_LAST_ROW') || '1', 10);
    
    try {
      // Ler planilha (com resiliência a Quotas/Too Many Requests)
      const data = RetryMechanism.execute(() => {
        const ss = SpreadsheetApp.openById(sheetId);
        const sheet = ss.getSheetByName('Página1') || ss.getSheets()[0];
        return sheet.getDataRange().getValues(); // Pegamos tudo na memória, mas processamos parte
      });
      
      const totalRows = data.length;
      if (totalRows <= 1 || lastRow >= totalRows) {
        this._finishSync(syncId, syncLog);
        return;
      }
      
      const headers = data[0];
      let rowsProcessed = 0;
      let currentData = getCache('DASHBOARD_DATA') || { list: [] };
      if (!Array.isArray(currentData.list)) currentData.list = [];

      while (lastRow < totalRows && rowsProcessed < this.BATCH_SIZE) {
        // Verifica Timeout
        if (Date.now() - startTime > this.MAX_EXECUTION_TIME_MS) {
          // Checkpoint e Agenda próximo
          props.setProperty('SYNC_LAST_ROW', lastRow.toString());
          setCache('DASHBOARD_DATA', currentData);
          setCache('sync-log-' + syncId, syncLog);
          this.scheduleNextBatch(30000); // Tentar em 30 segundos
          return;
        }

        const row = data[lastRow];
        let rowData = {};
        for (let i = 0; i < headers.length; i++) {
          rowData[headers[i]] = row[i];
        }
        
        // Gap 3.6 - Ler colunas AD / AE e buscar validação
        // Assumindo Link_Drive em alguma coluna
        let linkDrive = rowData['Link_Drive'] || rowData['Link da Pasta'] || row[29] || '';
        let folderId = this.extractIdFromUrl(linkDrive);
        
        if (folderId) {
          const cpf = rowData['CPF'] || rowData['Documento'] || '';
          const subIA = ValidationSheetParser.parseForDocument(folderId, cpf);
          rowData['_ia_validacao'] = subIA.validacaoIA;
          rowData['_ia_preenchimento'] = subIA.preenchimentoIA;
        }

        currentData.list.push(rowData);
        
        lastRow++;
        rowsProcessed++;
        syncLog.documentsProcessed++;
      }

      // Atualizar cache de dados
      setCache('DASHBOARD_DATA', currentData);
      props.setProperty('SYNC_LAST_ROW', lastRow.toString());
      setCache('sync-log-' + syncId, syncLog);

      if (lastRow >= totalRows) {
        this._finishSync(syncId, syncLog);
      } else {
        this.scheduleNextBatch(30000);
      }
    } catch (e) {
      syncLog.errors++;
      setCache('sync-log-' + syncId, syncLog);
      // Agenda de novo. Se der muitos erros sucessivos, precisamos de um hard stop.
      if (syncLog.errors < 5) {
         this.scheduleNextBatch(60000); 
      } else {
         syncLog.status = 'failed';
         setCache('sync-log-' + syncId, syncLog);
         this.clearSyncTriggers();
      }
    }
  },

  _finishSync: function(syncId, syncLog) {
    syncLog.status = 'completed';
    syncLog.endTime = new Date().toISOString();
    setCache('sync-log-' + syncId, syncLog);
    this.clearSyncTriggers();
  },

  scheduleNextBatch: function(delayMs) {
    this.clearSyncTriggers();
    ScriptApp.newTrigger('processSyncBatchTrigger')
      .timeBased()
      .after(delayMs)
      .create();
  },

  clearSyncTriggers: function() {
    const triggers = ScriptApp.getProjectTriggers();
    for (let i = 0; i < triggers.length; i++) {
      if (triggers[i].getHandlerFunction() === 'processSyncBatchTrigger') {
        ScriptApp.deleteTrigger(triggers[i]);
      }
    }
  },

  extractIdFromUrl: function(url) {
    if (!url) return null;
    const match = url.match(/[-\w]{25,}/);
    return match ? match[0] : null;
  },
  
  cancelSync: function(syncId) {
    this.clearSyncTriggers();
    const syncLog = getCache('sync-log-' + syncId);
    if (syncLog) {
       syncLog.status = 'cancelled';
       syncLog.endTime = new Date().toISOString();
       setCache('sync-log-' + syncId, syncLog);
    }
  },
  
  getSyncLog: function(syncId) {
    return getCache('sync-log-' + syncId);
  }
};

// ============================================================================
// Wrappers Globais para Triggers e UI
// ============================================================================

function processSyncBatchTrigger() {
  SyncService.processSyncBatch();
}

function startSync(sheetId) {
  return SyncService.startSync(sheetId);
}

function cancelSync(syncId) {
  SyncService.cancelSync(syncId);
}

function getSyncLog(syncId) {
  return SyncService.getSyncLog(syncId);
}