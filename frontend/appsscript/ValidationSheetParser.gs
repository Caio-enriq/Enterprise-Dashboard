// ── ValidationSheetParser.gs ──────────────────────────────────────
// Módulo para processamento das planilhas de Validação (AD) e Preenchimento (AE) geradas por IAs secundárias

const ValidationSheetParser = {

  /**
   * Procura arquivos de validação e preenchimento na pasta principal de uma caixa
   * e extrai os dados para consolidação no Dashboard.
   * 
   * @param {string} rootFolderId ID da pasta base onde procurar
   * @param {string} cpf CPF do documento
   * @return {Object} Dados unificados
   */
  parseForDocument: function(rootFolderId, cpf) {
    let result = {
      validacaoIA: null,
      preenchimentoIA: null
    };

    if (!rootFolderId || !cpf) return result;

    try {
      const folder = DriveService.getFolderById(rootFolderId);
      
      // Procurar pela planilha de Validação (_validacao_IA)
      // Geralmente gerada pelo processo de IA 1
      const qValidacao = `title contains '${cpf}' and title contains '_validacao_IA' and mimeType = '${MimeType.GOOGLE_SHEETS}'`;
      const validacaoFiles = RetryMechanism.execute(() => folder.searchFiles(qValidacao));
      
      if (validacaoFiles.hasNext()) {
        const file = validacaoFiles.next();
        result.validacaoIA = this._extractDataFromSheet(file.getId());
      }

      // Procurar pela planilha de Preenchimento (Planilha para preenchimento)
      // Geralmente gerada pelo processo de IA 2
      const qPreenchimento = `title contains '${cpf}' and title contains 'Planilha para preenchimento' and mimeType = '${MimeType.GOOGLE_SHEETS}'`;
      const preenchimentoFiles = RetryMechanism.execute(() => folder.searchFiles(qPreenchimento));
      
      if (preenchimentoFiles.hasNext()) {
        const file = preenchimentoFiles.next();
        result.preenchimentoIA = this._extractDataFromSheet(file.getId());
      }

    } catch (e) {
      console.error(`Erro no ValidationSheetParser para o CPF ${cpf}: ${e.message}`);
    }

    return result;
  },

  /**
   * Extrai todos os dados da primeira aba de uma planilha Google Sheets
   * @param {string} spreadsheetId 
   */
  _extractDataFromSheet: function(spreadsheetId) {
    return RetryMechanism.execute(() => {
      const ss = SpreadsheetApp.openById(spreadsheetId);
      const sheet = ss.getSheets()[0]; // Pega a primeira aba
      if (!sheet) return null;

      const data = sheet.getDataRange().getValues();
      if (data.length <= 1) return null; // Apenas cabeçalho ou vazio

      const headers = data[0];
      const rows = [];

      for (let i = 1; i < data.length; i++) {
        let rowObj = {};
        for (let j = 0; j < headers.length; j++) {
          rowObj[headers[j]] = data[i][j];
        }
        rows.push(rowObj);
      }

      return rows;
    });
  }
};
