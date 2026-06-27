#!/usr/bin/env python3
# ── main.py ────────────────────────────────────────────────────────
# EnterpriseGov Document Intelligence Platform - Processador Principal
# Lê planilha principal via Google Sheets API, baixa fotos do Drive,
# processa planilhas secundárias e armazena tudo localmente.
#
# Autenticação: OAuth2 Desktop (sua conta Google)
# - Primeira execução: abre navegador para login
# - Demais execuções: usa token cacheado automaticamente
# ────────────────────────────────────────────────────────────────────

import os
import re
import json
import pickle
import sys
import requests
from pathlib import Path
from datetime import datetime

import pandas as pd
from google.oauth2.credentials import Credentials
from google_auth_oauthlib.flow import InstalledAppFlow
from google.auth.transport.requests import Request
from googleapiclient.discovery import build
from googleapiclient.http import MediaIoBaseDownload

# Adicionar diretório services ao path
sys.path.insert(0, str(Path(__file__).parent / "services"))

from cache_service import get_cache
from resource_linking_service import get_resource_linking_service

# ── Configurações ──────────────────────────────────────────────────
BASE_DIR = Path(__file__).parent
CREDENTIALS_PATH = BASE_DIR / "credentials" / "Credentials.json"
TOKEN_PATH = BASE_DIR / "credentials" / "token.pickle"
OUTPUT_DIR = BASE_DIR / "output"
DOCS_DIR = OUTPUT_DIR / "documentos"
METADATA_DIR = OUTPUT_DIR / "metadados"
CACHE_DIR = OUTPUT_DIR / "cache"

SCOPES = [
    "https://www.googleapis.com/auth/spreadsheets.readonly",
    "https://www.googleapis.com/auth/drive.readonly",
]

# Lendo .env manualmente
ENV = {}
if (BASE_DIR / ".env").exists():
    with open(BASE_DIR / ".env") as f:
        for line in f:
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                key, val = line.split("=", 1)
                ENV[key.strip().strip('"').strip("'")] = val.strip().strip('"').strip("'")

MAIN_SHEET_ID = ENV.get("MAIN_SHEET_ID", "")


# ── Autenticação OAuth2 ────────────────────────────────────────────

def authenticate():
    """
    Autentica com Google via OAuth2 Desktop.
    - Se existe token.pickle e é válido: usa automaticamente
    - Se não existe ou expirou: abre navegador para login
    """
    creds = None

    # Tentar carregar token salvo
    if TOKEN_PATH.exists():
        try:
            with open(TOKEN_PATH, "rb") as token:
                creds = pickle.load(token)
            print("[AUTH] Token cacheado carregado")
        except Exception:
            creds = None

    # Verificar se o token é válido
    if creds and creds.valid:
        print("[AUTH] Token válido, prosseguindo...")
    elif creds and creds.expired and creds.refresh_token:
        print("[AUTH] Token expirado, renovando...")
        try:
            creds.refresh(Request())
            with open(TOKEN_PATH, "wb") as token:
                pickle.dump(creds, token)
            print("[AUTH] Token renovado com sucesso!")
        except Exception as e:
            print(f"[AUTH] Erro ao renovar token: {e}")
            # Token pode ter sido revogado - deletar e refazer login
            if TOKEN_PATH.exists():
                TOKEN_PATH.unlink()
            creds = None
    else:
        creds = None

    # Se não tem credenciais válidas, fazer login
    if not creds or not creds.valid:
        if not CREDENTIALS_PATH.exists():
            print(f"[ERRO] Credenciais não encontradas: {CREDENTIALS_PATH}")
            return None, None

        print("[AUTH] Primeira execução - abrindo navegador...")
        print("[AUTH] Faça login com sua conta Google")

        flow = InstalledAppFlow.from_client_secrets_file(
            str(CREDENTIALS_PATH), SCOPES
        )
        creds = flow.run_local_server(port=0, prompt="consent", access_type="offline")

        with open(TOKEN_PATH, "wb") as token:
            pickle.dump(creds, token)
        print("[AUTH] Token salvo! Próximas execuções serão automáticas.")

    # Criar serviços
    sheets_service = build("sheets", "v4", credentials=creds)
    drive_service = build("drive", "v3", credentials=creds)

    return sheets_service, drive_service


# ── Utilitários ────────────────────────────────────────────────────

def extract_id_from_url(url):
    """Extrai ID de um link do Google Drive ou Google Sheets."""
    if not url or not isinstance(url, str):
        return None

    url = url.strip()

    # Google Drive folder: https://drive.google.com/drive/folders/XXXXX
    m = re.search(r'drive\.google\.com/drive/(?:u/\d+/)?folders/([a-zA-Z0-9_-]+)', url)
    if m:
        return m.group(1)

    # Google Drive file: https://drive.google.com/file/d/XXXXX
    m = re.search(r'drive\.google\.com/file/d/([a-zA-Z0-9_-]+)', url)
    if m:
        return m.group(1)

    # Google Sheets: https://docs.google.com/spreadsheets/d/XXXXX
    m = re.search(r'spreadsheets/d/([a-zA-Z0-9_-]+)', url)
    if m:
        return m.group(1)

    # Google Drive open: https://drive.google.com/open?id=XXXXX
    m = re.search(r'drive\.google\.com/open\?id=([a-zA-Z0-9_-]+)', url)
    if m:
        return m.group(1)

    # Se não parece URL, pode ser um ID direto
    if re.match(r'^[a-zA-Z0-9_-]{10,}$', url):
        return url

    return None


# ── Google Sheets API ──────────────────────────────────────────────

def read_main_spreadsheet(sheets_service):
    """Lê a planilha principal e retorna como DataFrame."""
    print(f"[SHEETS] Lendo planilha principal: {MAIN_SHEET_ID}")

    spreadsheet = sheets_service.spreadsheets().get(
        spreadsheetId=MAIN_SHEET_ID
    ).execute()

    sheets = spreadsheet.get("sheets", [])
    if not sheets:
        print("[SHEETS] Nenhuma aba encontrada!")
        return None, {}

    all_data = {}
    for sheet_info in sheets:
        sheet_name = sheet_info["properties"]["title"]
        print(f"[SHEETS] Processando aba: {sheet_name}")

        result = sheets_service.spreadsheets().values().get(
            spreadsheetId=MAIN_SHEET_ID,
            range=f"'{sheet_name}'"
        ).execute()

        values = result.get("values", [])
        if len(values) < 2:
            print(f"[SHEETS] Aba '{sheet_name}' vazia ou só tem cabeçalho")
            continue

        headers = values[0]
        rows = values[1:]
        df = pd.DataFrame(rows, columns=headers)
        all_data[sheet_name] = df
        print(f"[SHEETS] Aba '{sheet_name}': {len(df)} linhas, {len(headers)} colunas")

    main_sheet_name = sheets[0]["properties"]["title"]
    return all_data.get(main_sheet_name), all_data


def read_secondary_spreadsheet(sheets_service, spreadsheet_url):
    """Lê uma planilha secundária a partir de sua URL."""
    spreadsheet_id = extract_id_from_url(spreadsheet_url)
    if not spreadsheet_id:
        print(f"[SHEETS] Não foi possível extrair ID da URL: {spreadsheet_url}")
        return None

    try:
        spreadsheet = sheets_service.spreadsheets().get(
            spreadsheetId=spreadsheet_id
        ).execute()

        sheets = spreadsheet.get("sheets", [])
        if not sheets:
            return None

        sheet_name = sheets[0]["properties"]["title"]
        result = sheets_service.spreadsheets().values().get(
            spreadsheetId=spreadsheet_id,
            range=f"'{sheet_name}'"
        ).execute()

        values = result.get("values", [])
        if len(values) < 2:
            return None

        headers = values[0]
        rows = values[1:]
        return pd.DataFrame(rows, columns=headers)

    except Exception as e:
        print(f"[SHEETS] Erro ao ler planilha secundária: {e}")
        return None


# ── Google Drive API ───────────────────────────────────────────────

def list_files_in_folder(drive_service, folder_id):
    """Lista todos os arquivos em uma pasta do Drive."""
    files = []
    page_token = None

    while True:
        query = f"'{folder_id}' in parents and trashed = false"
        result = drive_service.files().list(
            q=query,
            fields="nextPageToken, files(id, name, mimeType, size, createdTime, modifiedTime, webViewLink, webContentLink)",
            pageToken=page_token,
            pageSize=100
        ).execute()

        files.extend(result.get("files", []))
        page_token = result.get("nextPageToken")

        if not page_token:
            break

    return files


def download_file(drive_service, file_id, destination_path):
    """Baixa um arquivo do Google Drive via API."""
    try:
        request = drive_service.files().get_media(fileId=file_id)

        with open(destination_path, "wb") as f:
            downloader = MediaIoBaseDownload(f, request)
            done = False
            while not done:
                status, done = downloader.next_chunk()
                if status:
                    print(f"    Download: {int(status.progress() * 100)}%")

        return True
    except Exception as e:
        print(f"    Erro no download: {e}")
        return False


def download_file_via_url(url, destination_path):
    """Baixa um arquivo via URL direta."""
    try:
        response = requests.get(url, stream=True, timeout=60)
        response.raise_for_status()

        with open(destination_path, "wb") as f:
            for chunk in response.iter_content(chunk_size=8192):
                f.write(chunk)

        return True
    except Exception as e:
        print(f"    Erro no download via URL: {e}")
        return False


# ── Processamento Principal ────────────────────────────────────────

def process_documents(main_df, sheets_service, drive_service):
    """Processa cada documento da planilha principal."""
    cache = get_cache()
    resource_linking = get_resource_linking_service()
    
    # Inicializar resource linking com os serviços
    resource_linking.sheets_service = sheets_service
    resource_linking.drive_service = drive_service
    
    documents = []

    if main_df is None or main_df.empty:
        print("[PROC] Nenhum documento para processar")
        return documents

    available_cols = list(main_df.columns)
    print(f"[PROC] Colunas disponíveis: {available_cols}")

    # Mapear colunas automaticamente
    col_map = {}
    for col in available_cols:
        col_lower = col.lower().strip()
        if "identificador" in col_lower and "sos" in col_lower:
            col_map["id_sos"] = col
        elif "pasta" in col_lower and "drive" in col_lower:
            col_map["pasta_drive"] = col
        elif "planilha" in col_lower and "google" in col_lower:
            col_map["planilha_sec"] = col
        elif col_lower == "cpf":
            col_map["cpf"] = col
        elif "localiza" in col_lower:
            col_map["localizacao"] = col
        elif "status" in col_lower:
            col_map["status"] = col
        elif "departamento" in col_lower:
            col_map["departamento"] = col
        elif "descri" in col_lower:
            col_map["descricao"] = col
        elif "paginas" in col_lower or "páginas" in col_lower:
            col_map["paginas"] = col
        elif "etapa" in col_lower:
            col_map["etapa"] = col
        elif "cidade" in col_lower:
            col_map["cidade"] = col
        elif "identificador" in col_lower and "cliente" in col_lower:
            col_map["identificador_cliente"] = col
        elif "unidade" in col_lower:
            col_map["unidade"] = col
        elif "classific" in col_lower:
            col_map["classificacao"] = col
        elif "fase" in col_lower and "corrente" in col_lower:
            col_map["fase_corrente"] = col
        elif "destin" in col_lower:
            col_map["destinacao_final"] = col
        elif "data" in col_lower and "final" in col_lower:
            col_map["data_final"] = col
        elif "servico" in col_lower:
            col_map["servico"] = col
        elif "usuario" in col_lower:
            col_map["usuario"] = col
        elif "local" in col_lower and "digital" in col_lower:
            col_map["local_digitalizacao"] = col
        elif "local" in col_lower and "produ" in col_lower:
            col_map["local_producao"] = col

    print(f"[PROC] Colunas mapeadas: {col_map}")

    total = len(main_df)
    for idx, row in main_df.iterrows():
        doc_id = row.get(col_map.get("id_sos", ""), f"DOC_{idx:04d}")
        print(f"\n[PROC] Documento {idx + 1}/{total}: {doc_id}")

        doc_data = {
            "indice": idx + 1,
            "identificador_sos": str(doc_id).strip(),
            "localizacao": str(row.get(col_map.get("localizacao", ""), "")).strip(),
            "cpf": str(row.get(col_map.get("cpf", ""), "")).strip(),
            "status": str(row.get(col_map.get("status", ""), "")).strip(),
            "departamento": str(row.get(col_map.get("departamento", ""), "")).strip(),
            "descricao": str(row.get(col_map.get("descricao", ""), "")).strip(),
            "paginas": 0,
            "etapa": str(row.get(col_map.get("etapa", ""), "")).strip(),
            "cidade": str(row.get(col_map.get("cidade", ""), "")).strip(),
            "identificador_cliente": str(row.get(col_map.get("identificador_cliente", ""), "")).strip(),
            "unidade": str(row.get(col_map.get("unidade", ""), "")).strip(),
            "classificacao": str(row.get(col_map.get("classificacao", ""), "")).strip(),
            "fase_corrente": str(row.get(col_map.get("fase_corrente", ""), "")).strip(),
            "destinacao_final": str(row.get(col_map.get("destinacao_final", ""), "")).strip(),
            "data_final": str(row.get(col_map.get("data_final", ""), "")).strip(),
            "servico": str(row.get(col_map.get("servico", ""), "")).strip(),
            "usuario": str(row.get(col_map.get("usuario", ""), "")).strip(),
            "local_digitalizacao": str(row.get(col_map.get("local_digitalizacao", ""), "")).strip(),
            "local_producao": str(row.get(col_map.get("local_producao", ""), "")).strip(),
            "pasta_drive": None,
            "planilha_google_sheets": None,
            "arquivos_drive": [],
            "planilha_secundaria_dados": None,
            "pdfs_baixados": 0,
            "paginas_totais": 0,
            "planilhas_geradas": 0,
            "data_processamento": datetime.now().isoformat(),
        }

        # Extrair valor numérico de páginas
        try:
            paginas_raw = row.get(col_map.get("paginas", ""), 0)
            if pd.notna(paginas_raw):
                doc_data["paginas"] = int(float(paginas_raw))
                doc_data["paginas_totais"] = int(float(paginas_raw))
        except (ValueError, TypeError):
            pass

        # Pasta Drive (Coluna AD)
        pasta_drive_raw = str(row.get(col_map.get("pasta_drive", ""), "")).strip()
        if pasta_drive_raw and pasta_drive_raw != "nan":
            doc_data["pasta_drive"] = pasta_drive_raw
            folder_id = extract_id_from_url(pasta_drive_raw)

            if folder_id:
                print(f"  [DRIVE] Pasta: {folder_id}")
                try:
                    files = list_files_in_folder(drive_service, folder_id)
                    print(f"  [DRIVE] {len(files)} arquivos")
                    doc_data["arquivos_drive"] = files
                    doc_data["pdfs_baixados"] = len([f for f in files if "pdf" in f.get("mimeType", "").lower()])
                except Exception as e:
                    print(f"  [DRIVE] Erro: {e}")

        # Planilha Secundária (Coluna AE)
        planilha_sec_raw = str(row.get(col_map.get("planilha_sec", ""), "")).strip()
        if planilha_sec_raw and planilha_sec_raw != "nan":
            doc_data["planilha_google_sheets"] = planilha_sec_raw
            doc_data["planilhas_geradas"] = 1
            try:
                df_sec = read_secondary_spreadsheet(sheets_service, planilha_sec_raw)
                if df_sec is not None:
                    doc_data["planilha_secundaria_dados"] = df_sec.to_dict(orient="records")
                    print(f"  [SEC] {len(df_sec)} linhas")
            except Exception as e:
                print(f"  [SEC] Erro: {e}")

        # Usar Resource Linking Service para processar recursos
        try:
            linked_resources = resource_linking.link_resources_for_document(doc_data["identificador_sos"], doc_data)
            print(f"  [LINK] Recursos linkados: {len(linked_resources.get('drive_files', []))} arquivos")
        except Exception as e:
            print(f"  [LINK] Erro no resource linking: {e}")

        documents.append(doc_data)

    # Salvar no cache
    cache.set("documents", documents, ttl=3600)
    print(f"[CACHE] Documentos salvos no cache")
    
    return documents


def download_images(documents, drive_service):
    """Baixa todas as imagens dos documentos processados."""
    print(f"\n[DOWNLOAD] Preparando download...")

    DOCS_DIR.mkdir(parents=True, exist_ok=True)

    total_downloaded = 0
    total_errors = 0

    for doc in documents:
        doc_id = doc["identificador_sos"]
        folder_id = doc.get("pasta_drive_id")

        if not folder_id:
            continue

        doc_folder = DOCS_DIR / doc_id
        doc_folder.mkdir(parents=True, exist_ok=True)

        files = doc.get("arquivos_drive", [])
        if not files:
            continue

        print(f"\n[DOWNLOAD] {doc_id}: {len(files)} arquivos")

        for file_info in files:
            file_id = file_info.get("id")
            file_name = file_info.get("name", "unknown")
            mime_type = file_info.get("mimeType", "")

            is_image = mime_type.startswith("image/")
            is_pdf = mime_type == "application/pdf"

            if not is_image and not is_pdf:
                continue

            safe_name = re.sub(r'[<>:"/\\|?*]', '_', file_name)
            dest_path = doc_folder / safe_name

            if dest_path.exists():
                print(f"  Já existe: {safe_name}")
                continue

            # Download via API (mais confiável com OAuth)
            print(f"  Baixando: {safe_name}")
            if download_file(drive_service, file_id, dest_path):
                total_downloaded += 1
                print(f"    OK: {dest_path.stat().st_size} bytes")
            else:
                total_errors += 1

    print(f"\n[DOWNLOAD] Resumo: {total_downloaded} baixados, {total_errors} erros")
    return total_downloaded, total_errors


# ── Armazenamento Local ────────────────────────────────────────────

def save_metadata(documents):
    """Salva metadados dos documentos em JSON."""
    METADATA_DIR.mkdir(parents=True, exist_ok=True)

    all_metadata_path = METADATA_DIR / "documentos.json"
    with open(all_metadata_path, "w", encoding="utf-8") as f:
        json.dump(documents, f, ensure_ascii=False, indent=2, default=str)
    print(f"[META] Metadados: {all_metadata_path}")

    index = []
    for doc in documents:
        index.append({
            "identificador_sos": doc["identificador_sos"],
            "localizacao": doc["localizacao"],
            "cpf": doc["cpf"],
            "arquivos_count": len(doc.get("arquivos_drive", [])),
            "tem_planilha_secundaria": doc.get("planilha_secundaria_dados") is not None,
        })

    index_path = METADATA_DIR / "indice.json"
    with open(index_path, "w", encoding="utf-8") as f:
        json.dump(index, f, ensure_ascii=False, indent=2)
    print(f"[META] Índice: {index_path}")

    for doc in documents:
        if doc.get("planilha_secundaria_dados"):
            sec_path = METADATA_DIR / f"secundaria_{doc['identificador_sos']}.json"
            with open(sec_path, "w", encoding="utf-8") as f:
                json.dump(doc["planilha_secundaria_dados"], f, ensure_ascii=False, indent=2)


def generate_report(documents):
    """Gera relatório resumido do processamento."""
    report = {
        "data_processamento": datetime.now().isoformat(),
        "total_documentos": len(documents),
        "documentos_com_drive": sum(1 for d in documents if d.get("pasta_drive_id")),
        "documentos_com_planilha_sec": sum(1 for d in documents if d.get("planilha_secundaria_dados")),
        "total_arquivos_drive": sum(len(d.get("arquivos_drive", [])) for d in documents),
    }

    report_path = METADATA_DIR / "relatorio.json"
    with open(report_path, "w", encoding="utf-8") as f:
        json.dump(report, f, ensure_ascii=False, indent=2)

    print(f"\n{'='*60}")
    print(f"RELATÓRIO")
    print(f"{'='*60}")
    print(f"Documentos: {report['total_documentos']}")
    print(f"Com Drive: {report['documentos_com_drive']}")
    print(f"Com planilha secundária: {report['documentos_com_planilha_sec']}")
    print(f"Arquivos Drive: {report['total_arquivos_drive']}")
    print(f"{'='*60}")

    return report


# ── Main ───────────────────────────────────────────────────────────

def main():
    print("=" * 60)
    print("EnterpriseGov Document Intelligence Platform")
    print("=" * 60)

    if not MAIN_SHEET_ID:
        print("[ERRO] MAIN_SHEET_ID não definido no .env")
        return

    # Criar diretórios
    for d in [OUTPUT_DIR, DOCS_DIR, METADATA_DIR, CACHE_DIR]:
        d.mkdir(parents=True, exist_ok=True)

    # Autenticar
    print()
    sheets_service, drive_service = authenticate()
    if not sheets_service:
        print("[ERRO] Falha na autenticação")
        return

    # Ler planilha principal
    print()
    main_df, all_sheets = read_main_spreadsheet(sheets_service)
    if main_df is None:
        print("[ERRO] Não foi possível ler a planilha principal")
        return

    print(f"\n[RESUMO] {len(main_df)} documentos na planilha principal")

    # Processar documentos
    documents = process_documents(main_df, sheets_service, drive_service)

    # Baixar imagens
    downloaded, errors = download_images(documents, drive_service)

    # Salvar metadados
    print()
    save_metadata(documents)

    # Gerar relatório
    generate_report(documents)

    print(f"\n[DONE] Arquivos em: {OUTPUT_DIR}")


if __name__ == "__main__":
    main()
