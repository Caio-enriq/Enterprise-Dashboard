// ── Code.gs - Controlador Principal ───────────────────────────────────
// Roteamento de UI e endpoints expostos para o Front-end (google.script.run)

/**
 * Ponto de entrada do WebApp.
 * Serve o arquivo index.html da pasta atual.
 */
function doGet(e) {
  // Se houver um parâmetro 'api', podemos servir JSON (para integrações externas)
  if (e.parameter.api) {
    return _handleApiRequest(e);
  }
  
  // Servir a interface gráfica (SPA)
  const template = HtmlService.createTemplateFromFile('index');
  return template.evaluate()
    .setTitle('SERPRO - Document Intelligence')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL); // Permite embed se necessário
}

/**
 * Inclui arquivos no HTML (como app.js e styles.css se estivessem separados)
 */
function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

/**
 * Função chamada pelo front-end via `google.script.run.getDashboardData()`
 */
function getDashboardData() {
  try {
    // Busca os dados REAIS processados pelo SyncService e armazenados no Cache L2
    const data = getCache('DASHBOARD_DATA');
    
    if (!data || !data.list || data.list.length === 0) {
      // Retorna vazio ou dados iniciais para o Skeleton loader não quebrar
      return _generateEmptyDashboard();
    }
    
    // Processar os dados reais agregados para gerar os KPIs e gráficos
    return _aggregateDataForDashboard(data.list);
    
  } catch (error) {
    throw new Error("Erro ao carregar dados do dashboard: " + error.message);
  }
}

/**
 * Endpoint para iniciar a sincronização pelo front-end
 */
function triggerSync(sheetId) {
  return startSync(sheetId);
}

/**
 * Endpoint para buscar logs do Sync
 */
function getSyncStatus() {
  const props = PropertiesService.getScriptProperties();
  const syncId = props.getProperty('SYNC_CURRENT_ID');
  if (!syncId) return { status: 'Nenhuma sincronização ativa.' };
  
  return getSyncLog(syncId);
}

/**
 * Lida com requisições HTTP GET que requerem JSON
 */
function _handleApiRequest(e) {
  let result = {};
  if (e.parameter.api === 'status') {
    result = getSyncStatus();
  }
  
  return ContentService.createTextOutput()
    .setMimeType(ContentService.MimeType.JSON)
    .setEncoding('UTF-8')
    .setContent(JSON.stringify(result));
}

// ============================================================================
// Processamento Interno de Dados
// ============================================================================

/**
 * Agrega os dados tabulares em formatos de KPIs e Series para os gráficos
 */
function _aggregateDataForDashboard(rows) {
  const dashboard = _generateEmptyDashboard();
  
  // Totalizações simples
  dashboard.kpis.totalCaixas = new Set(rows.map(r => r['Caixa'] || r['Caixa Destino'])).size;
  dashboard.kpis.totalDocumentos = rows.length;
  dashboard.kpis.totalArquivos = rows.length * 3; // Exemplo fictício baseado nos documentos
  
  // Agrupamentos
  const statusCount = {};
  
  rows.forEach(row => {
    // Contagem por Status
    const status = row['Status'] || 'Pendente';
    statusCount[status] = (statusCount[status] || 0) + 1;
    
    // Podemos extrair mais KPIs das colunas _ia_validacao (Gap 3.6)
    if (row['_ia_validacao']) {
       // lógica para somar falhas de IA ou confiança
    }
  });
  
  // Converter agrupamentos para Chart.js
  dashboard.documentosPorStatus.labels = Object.keys(statusCount);
  dashboard.documentosPorStatus.data = Object.values(statusCount);
  
  // Exemplo de preenchimento
  dashboard.kpis.documentosArquivados = statusCount['Arquivado'] || 0;
  dashboard.kpis.documentosNaoArquivados = rows.length - dashboard.kpis.documentosArquivados;

  const props = PropertiesService.getScriptProperties();
  dashboard.kpis.ultimaSincronizacao = props.getProperty('SYNC_STATUS') || 'Em andamento';
  
  return dashboard;
}

/**
 * Estrutura inicial vazia para manter compatibilidade com o app.js original
 */
function _generateEmptyDashboard() {
  return {
    kpis: {
      totalCaixas: 0,
      totalDocumentos: 0,
      totalArquivos: 0,
      totalPDFs: 0,
      totalPaginas: 0,
      totalClientes: 0,
      confiancaMediaIA: 0,
      documentosArquivados: 0,
      documentosNaoArquivados: 0,
      execucoesHoje: 0,
      errosHoje: 0,
      ultimaSincronizacao: 'Aguardando Sincronização...'
    },
    documentos: [],
    caixas: [],
    arquivos: [],
    logs: [],
    documentosPorDepartamento: { labels: [], data: [] },
    documentosPorCidade: { labels: [], data: [] },
    documentosPorStatus: { labels: [], data: [] },
    documentosPorAno: { labels: [], data: [] },
    documentosPorEtapa: { labels: [], data: [] },
    clientesVolume: { labels: [], data: [] },
    caixasVolume: { labels: [], data: [] }
  };
}