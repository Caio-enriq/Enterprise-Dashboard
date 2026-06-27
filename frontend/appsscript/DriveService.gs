// ── DriveService.gs ────────────────────────────────────────────────
// Integração com Google Drive para gestão de arquivos e pastas com RetryMechanism

const DriveService = {
  
  /**
   * Obtém uma pasta pelo ID com retry
   */
  getFolderById: function(folderId) {
    return RetryMechanism.execute(() => {
      const folder = DriveApp.getFolderById(folderId);
      if (!folder) throw new Error('Pasta não encontrada');
      return folder;
    });
  },

  /**
   * Lista arquivos de uma pasta com retry e paginação simples
   */
  listFilesInFolder: function(folderId) {
    return RetryMechanism.execute(() => {
      const folder = DriveApp.getFolderById(folderId);
      const files = folder.getFiles();
      const fileData = [];
      
      while (files.hasNext()) {
        const file = files.next();
        fileData.push({
          id: file.getId(),
          name: file.getName(),
          mimeType: file.getMimeType(),
          size: file.getSize(),
          createdTime: file.getDateCreated().toISOString(),
          modifiedTime: file.getLastUpdated().toISOString(),
          url: file.getUrl()
        });
      }
      return fileData;
    });
  },

  /**
   * Extrai o conteúdo de texto de um PDF para ser lido pela IA (Gap 3.3)
   * Se o PDF for muito grande, o Apps Script tenta extrair o texto embutido.
   * Obs: Isso não faz OCR avançado de imagem. 
   */
  loadFileContent: function(fileId) {
    return RetryMechanism.execute(() => {
      const file = DriveApp.getFileById(fileId);
      if (!file) throw new Error('Arquivo não encontrado');
      
      if (file.getMimeType() !== MimeType.PDF && file.getMimeType() !== 'application/pdf') {
        // Se não for PDF, retorna apenas metadados ou string vazia
        return `[Conteúdo não suportado para extração direta: ${file.getMimeType()}]`;
      }

      // Tenta extrair o texto bruto do PDF (útil para PDFs nato-digitais)
      const blob = file.getBlob();
      try {
        // No GAS, PDFs podem não retornar texto perfeito via getDataAsString, mas funciona como base
        return blob.getDataAsString();
      } catch (e) {
        return "[Falha na extração de texto do PDF]";
      }
    });
  },

  /**
   * Busca pastas pelo nome (ex: para achar a pasta do Cliente)
   */
  findFolderByName: function(folderId, folderName) {
    return RetryMechanism.execute(() => {
      const folder = DriveApp.getFolderById(folderId);
      const folders = folder.searchFolders(`title = '${folderName}'`);
      
      if (folders.hasNext()) {
        return folders.next();
      }
      return null;
    });
  },

  /**
   * Verifica permissões básicas tentando abrir a pasta raiz
   */
  hasAccess: function(folderId = 'root') {
    try {
      if (folderId === 'root') {
        DriveApp.getRootFolder();
      } else {
        DriveApp.getFolderById(folderId);
      }
      return true;
    } catch (e) {
      return false;
    }
  }
};