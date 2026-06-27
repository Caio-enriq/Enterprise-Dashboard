// ── CacheService.gs ────────────────────────────────────────────────
// Camada de cache avançada com L1 (ScriptCache) e L2 (Properties via ZipChunkCache)

const CacheModule = {
  getScriptCache: function() {
    return CacheService.getScriptCache();
  },

  /**
   * Obtém dados do cache
   * @param {string} key Chave do cache
   */
  getCache: function(key) {
    // 1. Tentar Cache nativo (rápido, mas pode evictar e tem limite de 100KB)
    const scriptCache = CacheService.getScriptCache();
    const l1 = scriptCache.get(key);
    if (l1) {
      try { return JSON.parse(l1); } catch(e) { return l1; }
    }

    // 2. Tentar ZipChunkCache (L2 persistente)
    const zipCache = new ZipChunkCache();
    const l2 = zipCache.get(key);
    if (l2) {
      // Repopular L1
      const strValue = typeof l2 === 'string' ? l2 : JSON.stringify(l2);
      if (strValue.length < 100000) { // Limite do ScriptCache nativo é ~100KB
        scriptCache.put(key, strValue, 21600); // 6 horas (máximo)
      }
      return l2;
    }

    return null;
  },

  /**
   * Salva dados no cache
   * @param {string} key Chave
   * @param {any} value Valor a ser salvo
   * @param {number} ttlSeconds Tempo de vida em L1 (padrão 6 horas)
   */
  setCache: function(key, value, ttlSeconds = 21600) {
    const strValue = typeof value === 'string' ? value : JSON.stringify(value);
    
    // 1. Salvar no ScriptCache nativo se couber (limite de 100KB)
    if (strValue.length < 100000) {
      CacheService.getScriptCache().put(key, strValue, ttlSeconds);
    }
    
    // 2. Salvar no ZipChunkCache (L2 persistente no PropertiesService)
    const zipCache = new ZipChunkCache();
    zipCache.set(key, value);
  },

  /**
   * Limpa uma chave do cache (L1 e L2)
   */
  clearCache: function(key) {
    CacheService.getScriptCache().remove(key);
    const zipCache = new ZipChunkCache();
    zipCache.remove(key);
  }
};

// ============================================================================
// Wrappers Globais para manter compatibilidade com o resto do sistema
// ============================================================================

function getCache(key) {
  return CacheModule.getCache(key);
}

function setCache(key, value, ttlSeconds) {
  return CacheModule.setCache(key, value, ttlSeconds);
}

function clearCache(key) {
  return CacheModule.clearCache(key);
}