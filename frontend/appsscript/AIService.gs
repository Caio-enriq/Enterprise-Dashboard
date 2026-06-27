// ── AIService.gs ────────────────────────────────────────────────
// Integração com Gemini 1.5 Pro para processamento de IA (Read-Only)

const AIService = {
  // O ideal é colocar a chave em PropertiesService para segurança:
  // PropertiesService.getScriptProperties().setProperty('GEMINI_API_KEY', 'sua_chave');
  getApiKey: function() {
    const props = PropertiesService.getScriptProperties();
    return props.getProperty('GEMINI_API_KEY') || 'YOUR_API_KEY';
  },

  getApiUrl: function() {
    return 'https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-pro:generateContent';
  },

  /**
   * Envia um prompt para o Gemini 1.5 Pro com regras estritas de Read-Only.
   * Utiliza RetryMechanism e Cache avançado.
   */
  generateContent: function(promptText, contextData = null) {
    if (!promptText) throw new Error('Prompt obrigatório');

    // Construir a chave de cache usando um hash ou string segura
    // Evitamos prompts inteiros como chave se forem muito grandes
    const cacheKey = 'ai_' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, promptText)).substring(0, 15);
    
    // Verificar cache (L1 + L2)
    const cached = getCache(cacheKey);
    if (cached) return cached;

    const apiKey = this.getApiKey();
    const apiUrl = this.getApiUrl() + '?key=' + apiKey; // A API REST do Gemini aceita key via querystring

    // Configurar system_instruction para impor segurança (Read-only)
    const systemInstruction = "Você é um assistente especializado no projeto SERPRO Document Intelligence. " + 
      "Sua atuação é ESTREITAMENTE LIMITADA A LEITURA (Read-Only). " +
      "Você não tem permissão para sugerir, escrever ou alterar dados em planilhas ou documentos do usuário em nenhuma circunstância. " +
      "Baseie-se apenas nas informações fornecidas. Retorne as respostas em JSON estruturado sempre que possível.";

    let finalPrompt = promptText;
    if (contextData) {
      finalPrompt += "\n\nContexto Adicional:\n" + JSON.stringify(contextData);
    }

    const payload = {
      system_instruction: {
        parts: [{ text: systemInstruction }]
      },
      contents: [{
        parts: [{ text: finalPrompt }]
      }],
      generationConfig: {
        temperature: 0.1 // Respostas mais determinísticas
      }
    };

    const options = {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify(payload),
      muteHttpExceptions: true // Para lidar com o erro no código e dar retry
    };

    const result = RetryMechanism.execute(() => {
      const response = UrlFetchApp.fetch(apiUrl, options);
      const code = response.getResponseCode();
      const text = response.getContentText();

      if (code !== 200) {
        throw new Error(`Gemini API Error (${code}): ${text}`);
      }

      const json = JSON.parse(text);
      if (!json.candidates || json.candidates.length === 0) {
        throw new Error('Sem candidatos na resposta da IA');
      }

      return json.candidates[0].content.parts[0].text;
    });

    // Salvar em cache persistente por 30 dias (se a resposta for estática)
    setCache(cacheKey, result, 2592000); 

    return result;
  }
};

// ============================================================================
// Endpoint para requisições de IA via `google.script.run` (Controller wrapper)
// ============================================================================

function processAIRequest(promptText, contextData) {
  try {
    const response = AIService.generateContent(promptText, contextData);
    return {
      status: 'success',
      data: response
    };
  } catch (error) {
    return {
      status: 'error',
      message: error.message
    };
  }
}