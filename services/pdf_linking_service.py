#!/usr/bin/env python3
# ── pdf_linking_service.py ────────────────────────────────────────────────
# EnterpriseGov Document Intelligence Platform - PDF Linking Service
# Linka PDFs usando CPF como identificador
# ────────────────────────────────────────────────────────────────────────

import re
import logging
from typing import Dict, List, Optional, Any
from datetime import datetime

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


class PDFLinkingService:
    """Serviço para linking de PDFs por CPF"""
    
    def __init__(self, drive_service=None):
        """Inicializa o PDF Linking Service"""
        self.drive_service = drive_service
    
    def link_pdfs_to_document(self, cpf: str, sos_id: str, folder_id: str = None) -> List[Dict[str, Any]]:
        """
        Linka PDFs a um documento usando CPF
        
        Args:
            cpf: CPF do documento
            sos_id: Identificador SOS
            folder_id: ID da pasta Drive (opcional, para busca limitada)
            
        Returns:
            Lista de PDFs linkados
        """
        logger.info(f"[PDF_LINKING] Linking PDFs for CPF {cpf} to {sos_id}")
        
        try:
            if not cpf:
                logger.warning(f"[PDF_LINKING] No CPF provided for {sos_id}")
                return []
            
            # Normalizar CPF
            normalized_cpf = self.normalize_cpf(cpf)
            
            # Buscar PDFs no Drive
            if self.drive_service:
                if folder_id:
                    # Buscar apenas na pasta específica
                    files = self.drive_service.list_files(folder_id)
                else:
                    # Buscar em todo o Drive (pode ser lento)
                    files = self.drive_service.search_files(f'name contains "{normalized_cpf}" and mimeType = "application/pdf"')
            else:
                logger.warning("[PDF_LINKING] Drive service not available")
                return []
            
            # Filtrar PDFs que correspondem ao CPF
            linked_pdfs = []
            for file in files:
                if self.check_pdf_match(file.get('name', ''), normalized_cpf):
                    linked_pdf = {
                        'file_id': file.get('id', ''),
                        'file_name': file.get('name', ''),
                        'mime_type': file.get('mimeType', ''),
                        'size': file.get('size', 0),
                        'url': file.get('webViewLink', ''),
                        'download_url': file.get('webContentLink', ''),
                        'sos_id': sos_id,
                        'cpf': cpf,
                        'linked_at': datetime.now().isoformat()
                    }
                    linked_pdfs.append(linked_pdf)
            
            logger.info(f"[PDF_LINKING] Found {len(linked_pdfs)} PDFs for CPF {cpf}")
            
            return linked_pdfs
            
        except Exception as e:
            logger.error(f"[PDF_LINKING] Error linking PDFs for {sos_id}: {e}")
            return []
    
    def normalize_cpf(self, cpf: str) -> str:
        """
        Normaliza CPF removendo pontuação e formatação
        
        Args:
            cpf: CPF com ou sem formatação
            
        Returns:
            CPF normalizado (apenas números)
        """
        if not cpf:
            return ''
        
        # Remove todos os caracteres não numéricos
        normalized = re.sub(r'[^0-9]', '', cpf)
        
        return normalized
    
    def check_pdf_match(self, filename: str, cpf: str) -> bool:
        """
        Verifica se nome do arquivo PDF corresponde ao CPF
        
        Args:
            filename: Nome do arquivo
            cpf: CPF normalizado (apenas números)
            
        Returns:
            True se corresponde, False caso contrário
        """
        if not filename or not cpf:
            return False
        
        # Normalizar nome do arquivo
        normalized_filename = re.sub(r'[^0-9]', '', filename.lower())
        
        # Verificar se CPF está no nome
        # Pode ser match exato ou parcial (ex: CPF dentro de nome mais longo)
        if cpf in normalized_filename:
            return True
        
        return False
    
    def find_pdfs_by_cpf(self, cpf: str, folder_id: str = None) -> List[Dict[str, Any]]:
        """
        Busca PDFs no Drive por CPF
        
        Args:
            cpf: CPF para busca
            folder_id: ID da pasta (opcional)
            
        Returns:
            Lista de arquivos PDF encontrados
        """
        try:
            if not self.drive_service:
                return []
            
            normalized_cpf = self.normalize_cpf(cpf)
            
            if folder_id:
                files = self.drive_service.list_files(folder_id)
            else:
                files = self.drive_service.search_files(
                    f'name contains "{normalized_cpf}" and mimeType = "application/pdf"'
                )
            
            # Filtrar por correspondência de CPF
            matching_files = []
            for file in files:
                if self.check_pdf_match(file.get('name', ''), normalized_cpf):
                    matching_files.append(file)
            
            return matching_files
            
        except Exception as e:
            logger.error(f"[PDF_LINKING] Error finding PDFs by CPF: {e}")
            return []
