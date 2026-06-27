#!/usr/bin/env python3
# ── resource_linking_service.py ───────────────────────────────────────────
# EnterpriseGov Document Intelligence Platform - Resource Linking Service
# Processa colunas AD (Pasta Drive) e AE (Planilha Google Sheets)
# Linka automaticamente recursos aos documentos
# ────────────────────────────────────────────────────────────────────────

import re
import logging
from datetime import datetime
from typing import Dict, List, Optional, Any
from pathlib import Path

from cache_service import get_cache

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


class ResourceLinkingService:
    """Serviço para linking automático de recursos (colunas AD/AE)"""
    
    def __init__(self, sheets_service=None, drive_service=None):
        """Inicializa o Resource Linking Service"""
        self.cache = get_cache()
        self.sheets_service = sheets_service
        self.drive_service = drive_service
    
    def link_resources_for_document(self, sos_id: str, document_data: Dict[str, Any]) -> Dict[str, Any]:
        """
        Linka todos os recursos para um documento específico
        
        Args:
            sos_id: Identificador SOS do documento
            document_data: Dados do documento da planilha principal
            
        Returns:
            Dicionário com todos os recursos linkados
        """
        logger.info(f"[RESOURCE_LINKING] Linking resources for {sos_id}")
        
        linked_resources = {
            'sos_id': sos_id,
            'drive_folder': None,
            'drive_files': [],
            'secondary_spreadsheet': None,
            'secondary_data': [],
            'ia_validation': None,
            'linked_pdfs': [],
            'linked_at': datetime.now().isoformat()
        }
        
        try:
            # Extrair e linkar pasta Drive (Coluna AD)
            drive_url = document_data.get('pasta_drive') or document_data.get('Pasta Drive')
            if drive_url:
                linked_resources['drive_folder'] = self._link_drive_folder(drive_url, sos_id)
                if linked_resources['drive_folder'] and self.drive_service:
                    linked_resources['drive_files'] = self._link_drive_files(
                        linked_resources['drive_folder']['folder_id'], 
                        sos_id
                    )
            
            # Extrair e linkar planilha secundária (Coluna AE)
            sheet_url = document_data.get('planilha_google_sheets') or document_data.get('Planilha Google Sheets')
            if sheet_url:
                linked_resources['secondary_spreadsheet'] = self._link_secondary_spreadsheet(sheet_url, sos_id)
            
            # Cache dos recursos linkados
            cache_key = f"linked_resources:{sos_id}"
            self.cache.set(cache_key, linked_resources, ttl=1800)  # 30 minutos
            
            logger.info(f"[RESOURCE_LINKING] Successfully linked resources for {sos_id}")
            
        except Exception as e:
            logger.error(f"[RESOURCE_LINKING] Error linking resources for {sos_id}: {e}")
        
        return linked_resources
    
    def _link_drive_folder(self, drive_url: str, sos_id: str) -> Optional[Dict[str, Any]]:
        """Linka pasta Drive ao documento"""
        try:
            folder_id = self._extract_folder_id(drive_url)
            if not folder_id:
                logger.warning(f"[RESOURCE_LINKING] Could not extract folder ID from URL for {sos_id}")
                return None
            
            return {
                'folder_id': folder_id,
                'folder_url': drive_url,
                'sos_id': sos_id,
                'linked_at': datetime.now().isoformat()
            }
            
        except Exception as e:
            logger.error(f"[RESOURCE_LINKING] Failed to link Drive folder for {sos_id}: {e}")
            return None
    
    def _link_drive_files(self, folder_id: str, sos_id: str) -> List[Dict[str, Any]]:
        """Linka arquivos da pasta Drive ao documento"""
        try:
            if not self.drive_service:
                return []
            
            files = self.drive_service.list_files(folder_id)
            
            linked_files = []
            for file in files:
                linked_file = {
                    'file_id': file.get('id', ''),
                    'file_name': file.get('name', ''),
                    'mime_type': file.get('mimeType', ''),
                    'size': file.get('size', 0),
                    'url': file.get('webViewLink', ''),
                    'thumbnail_url': file.get('thumbnailLink', ''),
                    'sos_id': sos_id,
                    'linked_at': datetime.now().isoformat()
                }
                linked_files.append(linked_file)
            
            return linked_files
            
        except Exception as e:
            logger.error(f"[RESOURCE_LINKING] Failed to link Drive files for {sos_id}: {e}")
            return []
    
    def _link_secondary_spreadsheet(self, sheet_url: str, sos_id: str) -> Optional[Dict[str, Any]]:
        """Linka planilha secundária ao documento"""
        try:
            spreadsheet_id = self._extract_spreadsheet_id(sheet_url)
            if not spreadsheet_id:
                logger.warning(f"[RESOURCE_LINKING] Could not extract spreadsheet ID from URL for {sos_id}")
                return None
            
            return {
                'spreadsheet_id': spreadsheet_id,
                'url': sheet_url,
                'sos_id': sos_id,
                'linked_at': datetime.now().isoformat()
            }
            
        except Exception as e:
            logger.error(f"[RESOURCE_LINKING] Failed to link secondary spreadsheet for {sos_id}: {e}")
            return None
    
    def _extract_folder_id(self, url: str) -> Optional[str]:
        """Extrai ID da pasta de URL do Google Drive"""
        patterns = [
            r'/folders/([a-zA-Z0-9-_]+)',
            r'id=([a-zA-Z0-9-_]+)',
            r'/d/([a-zA-Z0-9-_]+)'
        ]
        
        for pattern in patterns:
            match = re.search(pattern, url)
            if match:
                return match.group(1)
        
        return None
    
    def _extract_spreadsheet_id(self, url: str) -> Optional[str]:
        """Extrai ID da planilha de URL do Google Sheets"""
        match = re.search(r'/d/([a-zA-Z0-9-_]+)', url)
        if match:
            return match.group(1)
        
        return None


# Singleton instance
_resource_linking_instance: Optional[ResourceLinkingService] = None

def get_resource_linking_service() -> ResourceLinkingService:
    """Retorna instância singleton do ResourceLinkingService"""
    global _resource_linking_instance
    if _resource_linking_instance is None:
        _resource_linking_instance = ResourceLinkingService()
    return _resource_linking_instance
