// ── Utils.gs ────────────────────────────────────────────────────────
// Utilitários transversais (Retry, Compressão, Chunking)

/**
 * Mecanismo de tentativa com recuo exponencial e jitter
 */
class RetryMechanism {
  /**
   * Executa uma função com retry automático
   * @param {Function} fn Função a ser executada
   * @param {number} maxRetries Máximo de tentativas
   * @param {number} baseDelayMs Tempo base de espera em ms
   * @return {any} Retorno da função
   */
  static execute(fn, maxRetries = 4, baseDelayMs = 1000) {
    let attempt = 0;
    while (attempt <= maxRetries) {
      try {
        return fn();
      } catch (error) {
        attempt++;
        if (attempt > maxRetries) {
          throw error; // Falhou após todas as tentativas
        }
        
        // Verifica se é um erro contornável (ex: 429 Too Many Requests, timeout)
        const isRateLimit = error.message.includes('429') || error.message.includes('limit') || error.message.includes('quota');
        
        if (!isRateLimit && attempt === maxRetries) {
          // Se não for rate limit e for o penúltimo retry, vamos tentar mesmo assim
        }
        
        // Exponential backoff com jitter: baseDelay * 2^attempt + random(0~500ms)
        const delay = baseDelayMs * Math.pow(2, attempt) + Math.floor(Math.random() * 500);
        Utilities.sleep(delay);
      }
    }
  }
}

/**
 * Sistema de Cache Avançado com compressão Zip e Chunking
 * O PropertiesService tem um limite de ~9KB por chave.
 * Esta classe comprime os dados e os divide em pedaços (chunks) menores que 9KB.
 */
class ZipChunkCache {
  constructor(propertiesService = PropertiesService.getScriptProperties()) {
    this.props = propertiesService;
    this.CHUNK_SIZE = 8500; // Margem segura abaixo de 9KB (9216 bytes)
  }

  /**
   * Comprime uma string para Base64 usando Utilities nativo
   */
  _compress(str) {
    const blob = Utilities.newBlob(str, 'text/plain', 'data.txt');
    const zip = Utilities.zip([blob], 'data.zip');
    return Utilities.base64Encode(zip.getBytes());
  }

  /**
   * Descomprime Base64 para string
   */
  _decompress(b64) {
    try {
      const decoded = Utilities.base64Decode(b64);
      const blob = Utilities.newBlob(decoded, 'application/zip', 'data.zip');
      const unzipped = Utilities.unzip(blob);
      return unzipped[0].getDataAsString();
    } catch(e) {
      return null;
    }
  }

  /**
   * Salva dados no PropertiesService com suporte a grandes volumes
   */
  set(key, value) {
    const strValue = typeof value === 'string' ? value : JSON.stringify(value);
    
    // Comprimir dados
    const compressed = this._compress(strValue);
    
    // Calcular chunks necessários
    const totalChunks = Math.ceil(compressed.length / this.CHUNK_SIZE);
    
    // Limpar chunks antigos se existirem
    this.remove(key);
    
    const updates = {};
    updates[`${key}_meta`] = JSON.stringify({ chunks: totalChunks, ts: Date.now() });
    
    for (let i = 0; i < totalChunks; i++) {
      const chunkData = compressed.substring(i * this.CHUNK_SIZE, (i + 1) * this.CHUNK_SIZE);
      updates[`${key}_chunk_${i}`] = chunkData;
    }
    
    // Salvar no PropertiesService (setProperties aceita batch, mais eficiente)
    this.props.setProperties(updates);
  }

  /**
   * Recupera dados salvos
   */
  get(key, parseJson = true) {
    const metaStr = this.props.getProperty(`${key}_meta`);
    if (!metaStr) return null;
    
    let meta;
    try { meta = JSON.parse(metaStr); } catch(e) { return null; }
    
    let compressed = '';
    for (let i = 0; i < meta.chunks; i++) {
      const chunk = this.props.getProperty(`${key}_chunk_${i}`);
      if (!chunk) return null; // Corrompido
      compressed += chunk;
    }
    
    const decompressed = this._decompress(compressed);
    if (!decompressed) return null;
    
    if (parseJson) {
      try { return JSON.parse(decompressed); } catch(e) { return decompressed; }
    }
    
    return decompressed;
  }

  /**
   * Remove a chave e todos os seus chunks
   */
  remove(key) {
    const metaStr = this.props.getProperty(`${key}_meta`);
    if (!metaStr) return; // Não existe
    
    let meta;
    try { meta = JSON.parse(metaStr); } catch(e) { return; }
    
    const toDelete = [`${key}_meta`];
    for (let i = 0; i < meta.chunks; i++) {
      toDelete.push(`${key}_chunk_${i}`);
    }
    
    // O deleteProperty do PropertiesService não tem versão batch nativa documentada,
    // usamos um array de Properties para deletar tudo
    // ou apagamos um por um.
    const allProps = this.props.getProperties();
    const newProps = {};
    Object.keys(allProps).forEach(k => {
      if (!toDelete.includes(k)) {
        newProps[k] = allProps[k];
      }
    });
    
    // setProperties com deleteAllOthers = true apaga e substitui.
    // MAS é perigoso se outros processos estiverem escrevendo.
    // Melhor deletar um por um.
    toDelete.forEach(k => this.props.deleteProperty(k));
  }
}
