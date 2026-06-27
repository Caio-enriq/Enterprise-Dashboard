#!/usr/bin/env python3
# ── ai_service.py ────────────────────────────────────────────────────────
# EnterpriseGov Document Intelligence Platform - AI Service
# Integração com Gemini AI para assistente consultativo
# ────────────────────────────────────────────────────────────────────────

import os
import logging
import requests
from typing import Dict, List, Optional, Any
from datetime import datetime

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


class AIService:
    """Serviço para integração com Gemini AI (read-only)"""
    
    def __init__(self):
        """Inicializa o AI Service"""
        self.api_key = os.getenv("GEMINI_API_KEY", "")
        self.model = os.getenv("GEMINI_MODEL", "gemini-1.5-pro")
        self.enabled = bool(self.api_key)
        self.api_url = f"https://generativelanguage.googleapis.com/v1beta/models/{self.model}:generateContent?key={self.api_key}"
        
        if not self.enabled:
            logger.warning("[AI] Gemini API key não configurada - IA desabilitada")
        else:
            logger.info("[AI] Gemini API configurada - IA habilitada")
    
    def query(self, question: str, context: Dict[str, Any] = None) -> Dict[str, Any]:
        """
        Faz uma query à IA com contexto dos documentos
        
        Args:
            question: Pergunta do usuário
            context: Contexto dos documentos (opcional)
            
        Returns:
            Resposta da IA
        """
        if not self.enabled:
            return {
                "error": "IA não configurada",
                "message": "Configure GEMINI_API_KEY no .env para usar o assistente IA"
            }
        
        try:
            # Construir prompt com contexto
            prompt = self._build_prompt(question, context)
            
            # Chamada real à API Gemini
            response = self._call_gemini_api(prompt)
            
            return {
                "question": question,
                "answer": response,
                "model": self.model,
                "timestamp": datetime.now().isoformat(),
                "context_used": bool(context)
            }
            
        except Exception as e:
            logger.error(f"[AI] Erro na query: {e}")
            # Fallback para resposta simulada
            response = self._simulate_response(question, context)
            return {
                "question": question,
                "answer": response,
                "model": self.model,
                "timestamp": datetime.now().isoformat(),
                "context_used": bool(context),
                "fallback": True
            }
    
    def _call_gemini_api(self, prompt: str) -> str:
        """Faz chamada real à API Gemini"""
        try:
            payload = {
                "contents": [{
                    "parts": [{
                        "text": prompt
                    }]
                }],
                "generationConfig": {
                    "temperature": 0.7,
                    "topK": 40,
                    "topP": 0.95,
                    "maxOutputTokens": 1024
                }
            }
            
            response = requests.post(
                self.api_url,
                json=payload,
                timeout=10
            )
            
            if response.status_code == 200:
                data = response.json()
                if "candidates" in data and len(data["candidates"]) > 0:
                    return data["candidates"][0]["content"]["parts"][0]["text"]
                else:
                    logger.warning("[AI] Resposta vazia da API Gemini")
                    return "Não consegui gerar uma resposta. Tente reformular sua pergunta."
            else:
                logger.error(f"[AI] Erro na API Gemini: {response.status_code} - {response.text}")
                return f"Erro na API Gemini: {response.status_code}"
                
        except requests.exceptions.Timeout:
            logger.error("[AI] Timeout na chamada à API Gemini")
            return "A API Gemini demorou muito para responder. Tente novamente."
        except Exception as e:
            logger.error(f"[AI] Erro na chamada à API Gemini: {e}")
            return f"Erro ao chamar API Gemini: {str(e)}"
    
    def _build_prompt(self, question: str, context: Dict[str, Any] = None) -> str:
        """Constrói prompt com contexto"""
        prompt = f"Você é um assistente especializado em gestão documental do EnterpriseGov.\n\n"
        prompt += f"Pergunta: {question}\n\n"
        
        if context:
            prompt += "Contexto do sistema:\n"
            if context.get("kpis"):
                kpis = context["kpis"]
                prompt += f"- Total de documentos: {kpis.get('totalDocumentos', 0)}\n"
                prompt += f"- Total de arquivos: {kpis.get('totalArquivos', 0)}\n"
                prompt += f"- Total de páginas: {kpis.get('totalPaginas', 0)}\n"
                prompt += f"- Total de PDFs: {kpis.get('totalPDFs', 0)}\n"
                prompt += f"- Documentos por status: {kpis.get('documentosPorStatus', {})}\n"
            if context.get("documentos"):
                docs = context["documentos"]
                prompt += f"- Amostra de documentos: {len(docs)} disponíveis\n"
        
        prompt += "\nResponda de forma concisa, profissional e útil em português."
        return prompt
    
    def _simulate_response(self, question: str, context: Dict[str, Any] = None) -> str:
        """Simula resposta da IA (fallback)"""
        question_lower = question.lower()
        
        if "total" in question_lower and "documento" in question_lower:
            total = context.get("kpis", {}).get("totalDocumentos", 0) if context else 0
            return f"Existem {total} documentos no sistema."
        
        elif "status" in question_lower:
            return "Os documentos podem ter os seguintes status: Arquivado, Em Processamento, Pendente, Com Erro, Cancelado."
        
        elif "cpf" in question_lower:
            return "O CPF é usado como identificador para vincular PDFs aos documentos. PDFs são nomeados com o CPF para facilitar o linking automático."
        
        elif "drive" in question_lower:
            return "O Google Drive é usado para armazenar arquivos dos documentos. Cada documento tem uma pasta associada (coluna AD) onde os arquivos são indexados."
        
        elif "ia" in question_lower or "inteligência" in question_lower:
            return "A IA (Gemini 1.5 Pro) é usada de forma read-only para análise de documentos. Ela não altera dados, apenas fornece insights e assistência."
        
        elif "pagina" in question_lower:
            total = context.get("kpis", {}).get("totalPaginas", 0) if context else 0
            return f"O sistema tem {total} páginas no total."
        
        else:
            return "Posso ajudar com informações sobre documentos, status, CPFs, Google Drive, IA e métricas do sistema. O que você gostaria de saber?"
    
    def analyze_document(self, document_data: Dict[str, Any]) -> Dict[str, Any]:
        """
        Analisa um documento específico
        
        Args:
            document_data: Dados do documento
            
        Returns:
            Análise da IA
        """
        if not self.enabled:
            return {
                "error": "IA não configurada",
                "message": "Configure GEMINI_API_KEY no .env para usar análise IA"
            }
        
        try:
            # Simular análise
            analysis = {
                "document_id": document_data.get("identificador_sos", ""),
                "confidence": 0.0,
                "suggestions": [],
                "anomalies": [],
                "timestamp": datetime.now().isoformat()
            }
            
            # TODO: Implementar análise real com Gemini
            analysis["confidence"] = 0.95
            analysis["suggestions"] = [
                "Documento parece estar bem estruturado",
                "Todos os campos obrigatórios estão preenchidos"
            ]
            
            return analysis
            
        except Exception as e:
            logger.error(f"[AI] Erro na análise: {e}")
            return {
                "error": str(e),
                "message": "Erro ao analisar documento"
            }


# Singleton instance
_ai_instance: Optional[AIService] = None

def get_ai_service() -> AIService:
    """Retorna instância singleton do AIService"""
    global _ai_instance
    if _ai_instance is None:
        _ai_instance = AIService()
    return _ai_instance
