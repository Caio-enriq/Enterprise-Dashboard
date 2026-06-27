#!/usr/bin/env python3
# ── cache_service.py ────────────────────────────────────────────────────
# EnterpriseGov Document Intelligence Platform - Cache Service
# Gerenciamento de cache multi-nível (L1: memória, L2: JSON, L3: Sheets)
# ────────────────────────────────────────────────────────────────────────

import json
import os
import time
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any, Dict, Optional

class CacheService:
    """Gerenciador de cache multi-nível para dados do EnterpriseGov"""
    
    def __init__(self, cache_dir: Path = None):
        """
        Inicializa o Cache Service
        
        Args:
            cache_dir: Diretório para armazenamento de cache (L2)
        """
        if cache_dir is None:
            cache_dir = Path(__file__).parent.parent / "output" / "cache"
        
        self.cache_dir = Path(cache_dir)
        self.cache_dir.mkdir(parents=True, exist_ok=True)
        
        # L1: Cache em memória
        self.memory_cache: Dict[str, tuple[Any, float]] = {}
        
        # Configurações
        self.default_ttl = int(os.getenv("CACHE_TTL", "3600"))  # 1 hora padrão
        self.l1_max_size = 1000  # Máximo de itens em memória
        
    def get(self, key: str) -> Optional[Any]:
        """
        Obtém valor do cache (L1 → L2 → None)
        
        Args:
            key: Chave do cache
            
        Returns:
            Valor em cache ou None se não encontrado/expirado
        """
        # Tenta L1 (memória)
        if key in self.memory_cache:
            value, expiry = self.memory_cache[key]
            if time.time() < expiry:
                return value
            else:
                # Expirado, remove da memória
                del self.memory_cache[key]
        
        # Tenta L2 (arquivo JSON)
        cache_file = self.cache_dir / f"{key}.json"
        if cache_file.exists():
            try:
                with open(cache_file, 'r', encoding='utf-8') as f:
                    data = json.load(f)
                
                # Verifica expiração
                expiry = data.get('expiry', 0)
                if time.time() < expiry:
                    # Carrega na memória (L1)
                    self.memory_cache[key] = (data['value'], expiry)
                    return data['value']
                else:
                    # Expirado, remove arquivo
                    cache_file.unlink()
            except Exception as e:
                print(f"[CACHE] Erro ao ler cache L2: {e}")
        
        return None
    
    def set(self, key: str, value: Any, ttl: Optional[int] = None) -> None:
        """
        Define valor no cache (L1 e L2)
        
        Args:
            key: Chave do cache
            value: Valor a ser armazenado
            ttl: Time to live em segundos (usa padrão se não especificado)
        """
        if ttl is None:
            ttl = self.default_ttl
        
        expiry = time.time() + ttl
        
        # L1: Memória
        self._set_memory(key, value, expiry)
        
        # L2: Arquivo JSON
        self._set_file(key, value, expiry)
    
    def _set_memory(self, key: str, value: Any, expiry: float) -> None:
        """Define valor no cache L1 (memória)"""
        # Remove itens antigos se exceder tamanho máximo
        if len(self.memory_cache) >= self.l1_max_size:
            # Remove o item mais antigo (FIFO simples)
            oldest_key = next(iter(self.memory_cache))
            del self.memory_cache[oldest_key]
        
        self.memory_cache[key] = (value, expiry)
    
    def _set_file(self, key: str, value: Any, expiry: float) -> None:
        """Define valor no cache L2 (arquivo JSON)"""
        cache_file = self.cache_dir / f"{key}.json"
        
        data = {
            'value': value,
            'expiry': expiry,
            'cached_at': datetime.now().isoformat()
        }
        
        try:
            with open(cache_file, 'w', encoding='utf-8') as f:
                json.dump(data, f, ensure_ascii=False, indent=2)
        except Exception as e:
            print(f"[CACHE] Erro ao escrever cache L2: {e}")
    
    def invalidate(self, pattern: str = None) -> None:
        """
        Invalida cache
        
        Args:
            pattern: Padrão para invalidação (se None, limpa tudo)
        """
        if pattern is None:
            # Limpa tudo
            self.memory_cache.clear()
            for file in self.cache_dir.glob("*.json"):
                file.unlink()
        else:
            # Invalida por padrão
            # L1
            keys_to_remove = [k for k in self.memory_cache.keys() if pattern in k]
            for key in keys_to_remove:
                del self.memory_cache[key]
            
            # L2
            for file in self.cache_dir.glob("*.json"):
                if pattern in file.stem:
                    file.unlink()
    
    def clear(self) -> None:
        """Limpa todo o cache"""
        self.invalidate()
    
    def warmup(self, keys: list) -> None:
        """
        Carrega dados em cache antecipadamente
        
        Args:
            keys: Lista de chaves para carregar
        """
        for key in keys:
            self.get(key)  # Carrega do L2 para L1
    
    def get_stats(self) -> Dict[str, Any]:
        """
        Retorna estatísticas do cache
        
        Returns:
            Dicionário com estatísticas
        """
        l1_size = len(self.memory_cache)
        l2_files = len(list(self.cache_dir.glob("*.json")))
        l2_size_bytes = sum(f.stat().st_size for f in self.cache_dir.glob("*.json"))
        
        return {
            'l1_size': l1_size,
            'l1_max_size': self.l1_max_size,
            'l2_files': l2_files,
            'l2_size_bytes': l2_size_bytes,
            'l2_size_mb': l2_size_bytes / (1024 * 1024),
            'default_ttl': self.default_ttl
        }
    
    def cleanup_expired(self) -> int:
        """
        Remove arquivos de cache expirados
        
        Returns:
            Número de arquivos removidos
        """
        removed = 0
        current_time = time.time()
        
        for file in self.cache_dir.glob("*.json"):
            try:
                with open(file, 'r', encoding='utf-8') as f:
                    data = json.load(f)
                
                expiry = data.get('expiry', 0)
                if current_time >= expiry:
                    file.unlink()
                    removed += 1
            except Exception:
                # Arquivo corrompido, remove
                file.unlink()
                removed += 1
        
        return removed


# Singleton instance
_cache_instance: Optional[CacheService] = None

def get_cache() -> CacheService:
    """Retorna instância singleton do CacheService"""
    global _cache_instance
    if _cache_instance is None:
        _cache_instance = CacheService()
    return _cache_instance
