#!/usr/bin/env python3
# ── secondary_sheet_parser.py ───────────────────────────────────────────
# EnterpriseGov Document Intelligence Platform - Secondary Sheet Parser
# Processa planilhas secundárias da coluna AE
# ────────────────────────────────────────────────────────────────────────

import logging
from typing import Dict, List, Optional, Any
from datetime import datetime

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


class SecondarySheetParser:
    """Parser para planilhas secundárias (coluna AE)"""
    
    def __init__(self, sheets_service=None):
        """Inicializa o Secondary Sheet Parser"""
        self.sheets_service = sheets_service
    
    def parse_secondary_sheet(self, spreadsheet_id: str, sos_id: str) -> List[Dict[str, Any]]:
        """
        Parse planilha secundária completa
        
        Args:
            spreadsheet_id: ID da planilha Google Sheets
            sos_id: Identificador SOS do documento
            
        Returns:
            Lista de dados extraídos da planilha
        """
        logger.info(f"[SECONDARY_PARSER] Parsing secondary sheet {spreadsheet_id} for {sos_id}")
        
        try:
            if not self.sheets_service:
                logger.warning("[SECONDARY_PARSER] Sheets service not available")
                return []
            
            # Ler dados da planilha
            data = self.sheets_service.read_spreadsheet(spreadsheet_id)
            
            if not data:
                logger.warning(f"[SECONDARY_PARSER] No data found in sheet {spreadsheet_id}")
                return []
            
            # Assumir que primeira linha é header
            if len(data) < 2:
                logger.warning(f"[SECONDARY_PARSER] Sheet has no data rows")
                return []
            
            headers = data[0]
            rows = data[1:]
            
            # Mapear colunas esperadas
            column_map = self._build_column_map(headers)
            
            # Extrair dados de cada linha
            parsed_data = []
            for row in rows:
                row_data = self._extract_row_data(row, column_map)
                row_data['sos_id'] = sos_id
                row_data['spreadsheet_id'] = spreadsheet_id
                row_data['parsed_at'] = datetime.now().isoformat()
                parsed_data.append(row_data)
            
            logger.info(f"[SECONDARY_PARSER] Parsed {len(parsed_data)} rows from secondary sheet")
            
            return parsed_data
            
        except Exception as e:
            logger.error(f"[SECONDARY_PARSER] Error parsing secondary sheet: {e}")
            return []
    
    def parse_ia_validation_sheet(self, spreadsheet_id: str, sos_id: str) -> Optional[Dict[str, Any]]:
        """
        Parse planilha de validação IA (validacao_IA)
        
        Args:
            spreadsheet_id: ID da planilha
            sos_id: Identificador SOS
            
        Returns:
            Dados de validação IA ou None
        """
        logger.info(f"[SECONDARY_PARSER] Parsing IA validation sheet {spreadsheet_id} for {sos_id}")
        
        try:
            if not self.sheets_service:
                return None
            
            data = self.sheets_service.read_spreadsheet(spreadsheet_id)
            
            if not data or len(data) < 2:
                return None
            
            headers = data[0]
            rows = data[1:]
            
            # Mapear colunas de validação IA
            column_map = self._build_ia_validation_column_map(headers)
            
            # Extrair dados (assumir primeira linha de dados)
            if rows:
                row_data = self._extract_row_data(rows[0], column_map)
                row_data['sos_id'] = sos_id
                row_data['spreadsheet_id'] = spreadsheet_id
                row_data['parsed_at'] = datetime.now().isoformat()
                
                # Validar campos vazios
                if not row_data.get('observacao'):
                    row_data['observacao'] = 'Sem observações'
                
                logger.info(f"[SECONDARY_PARSER] Parsed IA validation data for {sos_id}")
                return row_data
            
            return None
            
        except Exception as e:
            logger.error(f"[SECONDARY_PARSER] Error parsing IA validation sheet: {e}")
            return None
    
    def _build_column_map(self, headers: List[str]) -> Dict[str, int]:
        """
        Constrói mapa de colunas para planilha secundária
        
        Args:
            headers: Lista de headers da planilha
            
        Returns:
            Dicionário mapeando nome da coluna para índice
        """
        # Colunas esperadas (variações possíveis)
        expected_columns = {
            'arquivo_pdf': ['Arquivo PDF', 'Arquivo', 'PDF', 'File'],
            'modelo': ['Nome do Modelo', 'Modelo', 'Model'],
            'cpf': ['CPF'],
            'autor': ['Autor', 'Author'],
            'data_digitalizacao': ['Data Digitalização', 'Data Digitação', 'Digitization Date'],
            'local_digitalizacao': ['Local Digitalização', 'Local Digitação', 'Digitization Location'],
            'responsavel_digitalizacao': ['Responsável Digitalização', 'Responsável Digitação'],
            'data_producao': ['Data Produção', 'Production Date'],
            'local_producao': ['Local Produção', 'Production Location'],
            'observacao': ['Observação', 'Observação', 'Observations', 'Notes']
        }
        
        column_map = {}
        for key, variations in expected_columns.items():
            for i, header in enumerate(headers):
                if any(v.lower() in header.lower() for v in variations):
                    column_map[key] = i
                    break
        
        return column_map
    
    def _build_ia_validation_column_map(self, headers: List[str]) -> Dict[str, int]:
        """
        Constrói mapa de colunas para validação IA
        
        Args:
            headers: Lista de headers
            
        Returns:
            Dicionário mapeando nome da coluna para índice
        """
        expected_columns = {
            'arquivo_pdf': ['Arquivo PDF', 'Arquivo', 'PDF'],
            'cpf': ['CPF'],
            'tipologia_alternativas': ['Tipologia Alternativas', 'Tipologia Alternativa', 'Alternatives'],
            'tipologia_decisao': ['Tipologia Decisão', 'Tipologia Decisão', 'Decision'],
            'observacao': ['Observação', 'Observação', 'Observation'],
            'observacao_decisao': ['Observação Decisão', 'Observação da Decisão', 'Decision Observation'],
            'data_ia': ['Data IA', 'Data da IA', 'AI Date'],
            'data_tipo': ['Data Tipo', 'Type Date'],
            'data_origem': ['Data Origem', 'Origin Date'],
            'data_final': ['Data Final', 'Final Date'],
            'autor_final': ['Autor Final', 'Final Author'],
            'motivo_decisao': ['Motivo da Decisão', 'Motivo Decisão', 'Decision Reason'],
            'revisado_por': ['Revisado Por', 'Revisado por', 'Reviewed By'],
            'status_revisao': ['Status da Revisão', 'Status Revisão', 'Review Status']
        }
        
        column_map = {}
        for key, variations in expected_columns.items():
            for i, header in enumerate(headers):
                if any(v.lower() in header.lower() for v in variations):
                    column_map[key] = i
                    break
        
        return column_map
    
    def _extract_row_data(self, row: List[Any], column_map: Dict[str, int]) -> Dict[str, Any]:
        """
        Extrai dados de uma linha usando mapa de colunas
        
        Args:
            row: Linha de dados
            column_map: Mapa de colunas
            
        Returns:
            Dicionário com dados extraídos
        """
        row_data = {}
        
        for key, index in column_map.items():
            if index < len(row):
                value = row[index]
                # Converter para string se não for
                if value is not None:
                    row_data[key] = str(value).strip()
                else:
                    row_data[key] = ''
        
        return row_data
    
    def validate_observation(self, obs: Any) -> str:
        """
        Valida campo de observação
        
        Args:
            obs: Valor da observação
            
        Returns:
            Observação validada (ou "Sem observações" se vazio)
        """
        if not obs or str(obs).strip() == '':
            return 'Sem observações'
        return str(obs).strip()
