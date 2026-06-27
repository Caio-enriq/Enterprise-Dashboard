/**
 * SyncService.js
 * Motor de sincronização incremental para o SOSdocs Dashboard.
 *
 * Estratégia:
 *  - Persistência de checkpoint e cache via arquivo enterprisegov_cache.json no Google Drive
 *  - As planilhas (Página1, Base_Aprendizado_IA, Logs_Execucao) são SOMENTE LEITURA
 *  - Processamento em lotes paralelos (Promise.all) com orçamento de tempo por chamada
 *  - Retorna { status: 'partial' } quando o tempo acabou, { status: 'success' } ao terminar
 */

const { google } = require('googleapis');

// ── Constantes ──────────────────────────────────────────────────────────────
const CACHE_FILE_NAME = 'enterprisegov_cache.json';
const BATCH_SIZE = 4;           // documentos processados em paralelo por lote
const TIME_BUDGET_MS = 8000;    // 8 segundos de orçamento por chamada (Vercel max ~10s)

// ── Extrai o ID de uma URL do Google (Drive ou Sheets) ──────────────────────
function extractIdFromUrl(url) {
  if (!url || typeof url !== 'string') return null;
  // Tenta extrair /d/<id>/ (Sheets) ou /folders/<id> (Drive)
  let match = url.match(/\/(?:d|folders|file\/d)\/([a-zA-Z0-9_-]{25,})/);
  if (match) return match[1];
  // Fallback: qualquer sequência de 25+ chars (ID solto)
  match = url.match(/([a-zA-Z0-9_-]{25,})/);
  return match ? match[1] : null;
}

// ── Funções de Cache no Google Drive ────────────────────────────────────────

/**
 * Lê o arquivo enterprisegov_cache.json do Google Drive.
 * O arquivo é procurado na pasta definida por CACHE_FOLDER_ID (env var).
 * Retorna null se não existir.
 */
async function readCacheFromDrive(drive) {
  try {
    const folderId = process.env.CACHE_FOLDER_ID;
    if (!folderId) {
      console.warn('⚠️ CACHE_FOLDER_ID não definido. Usando cache vazio.');
      return null;
    }

    const res = await drive.files.list({
      q: `name='${CACHE_FILE_NAME}' and '${folderId}' in parents and trashed=false`,
      fields: 'files(id)',
      pageSize: 1,
    });

    const files = res.data.files;
    if (!files || files.length === 0) return null;

    const fileId = files[0].id;
    const contentRes = await drive.files.get(
      { fileId, alt: 'media' },
      { responseType: 'text' }
    );

    return JSON.parse(contentRes.data);
  } catch (err) {
    console.error('❌ Erro ao ler cache do Drive:', err.message);
    return null;
  }
}

/**
 * Salva (cria ou atualiza) o enterprisegov_cache.json no Google Drive.
 * NÃO altera nenhuma planilha Google Sheets.
 */
async function saveCacheToDrive(drive, cacheData) {
  try {
    const folderId = process.env.CACHE_FOLDER_ID;
    if (!folderId) {
      console.warn('⚠️ CACHE_FOLDER_ID não definido. Cache não salvo.');
      return null;
    }

    const content = JSON.stringify(cacheData, null, 2);
    const media = { mimeType: 'application/json', body: content };

    // Verifica se o arquivo já existe
    const res = await drive.files.list({
      q: `name='${CACHE_FILE_NAME}' and '${folderId}' in parents and trashed=false`,
      fields: 'files(id)',
      pageSize: 1,
    });

    const files = res.data.files;
    let fileId;

    if (files && files.length > 0) {
      // Atualiza o arquivo existente
      fileId = files[0].id;
      await drive.files.update({ fileId, media });
    } else {
      // Cria um novo arquivo
      const createRes = await drive.files.create({
        requestBody: { name: CACHE_FILE_NAME, parents: [folderId] },
        media,
        fields: 'id',
      });
      fileId = createRes.data.id;
    }

    console.log(`✅ Cache salvo no Drive (fileId: ${fileId})`);
    return fileId;
  } catch (err) {
    console.error('❌ Erro ao salvar cache no Drive:', err.message);
    return null;
  }
}

// ── Busca arquivos e planilha de validação na pasta do Drive do doc ──────────

async function fetchDriveFolder(drive, sheets, folderId) {
  const result = { validacaoIA: null, arquivos: [] };
  if (!folderId) return result;

  try {
    // Busca planilha de validação (validacao_IA) e outros arquivos em paralelo
    const [valRes, arqRes] = await Promise.all([
      drive.files.list({
        q: `'${folderId}' in parents and name contains 'validacao_IA' and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed=false`,
        fields: 'files(id, name)',
        pageSize: 1,
      }),
      drive.files.list({
        q: `'${folderId}' in parents and mimeType != 'application/vnd.google-apps.spreadsheet' and trashed=false`,
        fields: 'files(id, name, mimeType, webViewLink, iconLink, thumbnailLink)',
        pageSize: 100,
      }),
    ]);

    // Planilha de validação (somente leitura)
    if (valRes.data.files && valRes.data.files.length > 0) {
      result.validacaoIA = await extractSheetData(sheets, valRes.data.files[0].id);
    }

    // Arquivos (PDFs, imagens)
    if (arqRes.data.files) {
      result.arquivos = arqRes.data.files;
    }
  } catch (e) {
    console.error(`⚠️ Erro na pasta Drive ${folderId}: ${e.message}`);
  }

  return result;
}

/**
 * Lê dados da primeira aba de uma planilha.
 * SOMENTE LEITURA — não escreve nada.
 */
async function extractSheetData(sheets, spreadsheetId) {
  try {
    const ss = await sheets.spreadsheets.get({ spreadsheetId });
    const sheetName = ss.data.sheets[0].properties.title;
    const response = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range: `${sheetName}!A:Z`,
    });
    const data = response.data.values;
    if (!data || data.length <= 1) return null;

    const headers = data[0];
    return data.slice(1).map(row => {
      const obj = {};
      headers.forEach((h, j) => { obj[h] = row[j] || ''; });
      return obj;
    });
  } catch (err) {
    console.warn(`⚠️ Erro ao ler planilha ${spreadsheetId}: ${err.message}`);
    return null;
  }
}

/**
 * Lê um arquivo CSV diretamente do Google Drive e converte para JSON.
 * Ideal para quando a coluna AE aponta para um .csv ao invés de Planilha nativa.
 */
async function extractCsvFromDrive(drive, fileId) {
  try {
    const response = await drive.files.get(
      { fileId: fileId, alt: 'media' },
      { responseType: 'text' }
    );
    const csvText = response.data;
    if (!csvText) return null;

    const lines = csvText.split(/\r?\n/).filter(line => line.trim() !== '');
    if (lines.length <= 1) return null;

    const splitCsv = (str) => {
      const result = [];
      let inQuotes = false;
      let curr = '';
      for (let i = 0; i < str.length; i++) {
        const char = str[i];
        if (char === '"') {
          inQuotes = !inQuotes;
        } else if (char === ',' && !inQuotes) {
          result.push(curr.trim());
          curr = '';
        } else {
          curr += char;
        }
      }
      result.push(curr.trim());
      return result;
    };

    const headers = splitCsv(lines[0]);
    return lines.slice(1).map(line => {
      const obj = {};
      const values = splitCsv(line);
      headers.forEach((h, j) => { obj[h] = values[j] || ''; });
      return obj;
    });
  } catch (err) {
    console.warn(`⚠️ Erro ao ler CSV ${fileId}: ${err.message}`);
    return null;
  }
}

// ── Processa um único documento (linha da planilha) ─────────────────────────

async function processDocument(drive, sheets, headers, row, rowIndex) {
  const rowData = {};
  headers.forEach((h, j) => { rowData[h] = row[j] || ''; });

  const linkDrive = rowData['Pasta Drive'] || row[29] || '';
  const folderId = extractIdFromUrl(linkDrive);

  const linkSheets = rowData['Planilha Google Sheets'] || row[30] || '';
  const registroSheetId = extractIdFromUrl(linkSheets);

  const docId = rowData['Identificador SOS'] || rowData['SOS'] || `SOS-${1000 + rowIndex}`;
  const cpf = rowData['CPF'] || rowData['Documento'] || '';

  // Busca paralela: pasta do Drive + planilha secundária
  let registroPromise = Promise.resolve(null);
  if (registroSheetId) {
    if (linkSheets.includes('drive.google.com')) {
      registroPromise = extractCsvFromDrive(drive, registroSheetId);
    } else {
      registroPromise = extractSheetData(sheets, registroSheetId);
    }
  }

  const [folderData, registroData] = await Promise.all([
    folderId ? fetchDriveFolder(drive, sheets, folderId) : Promise.resolve({ validacaoIA: null, arquivos: [] }),
    registroPromise,
  ]);

  // Extrai ano da data final para agrupamento
  let ano = 'Desconhecido';
  const dataFinal = rowData['Data Final'] || '';
  if (dataFinal) {
    const match = dataFinal.match(/\b(20\d{2}|19\d{2})\b/);
    if (match) ano = match[1];
  }

  return {
    id: docId,
    localizacao: rowData['Localização'] || rowData['Localizacao'] || rowData['Caixa'] || rowData['CB'] || '',
    cliente: rowData['Identificador Cliente'] || rowData['Cliente'] || rowData['Nome do Cliente'] || 'Desconhecido',
    cpf,
    depto: rowData['Departamento'] || 'Não Informado',
    tipo: rowData['Tipo de Objeto'] || rowData['Tipo_Documento'] || 'Outros',
    status: rowData['Status'] || 'Pendente',
    cidade: rowData['Cidade'] || rowData['Local'] || 'Desconhecida',
    etapa: rowData['Etapa Documental'] || rowData['Etapa'] || 'E1',
    paginas: parseInt(rowData['Páginas Totais']) || parseInt(rowData['Paginas']) || 0,
    arquivosCount: parseInt(rowData['Arquivos']) || 0,
    pdfsBaixados: parseInt(rowData['PDFs Baixados']) || 0,
    unidade: rowData['Unidade'] || '',
    servico: rowData['Serviço'] || rowData['Servico'] || '',
    descricao: rowData['Descrição'] || rowData['Descricao'] || '',
    classificacao: rowData['Classificação'] || rowData['Classificacao'] || '',
    faseCorrente: rowData['Fase Corrente'] || '',
    destinoFinal: rowData['Destinação Final'] || rowData['Destino Final'] || '',
    dataFinal,
    ano,
    usuario: rowData['Usuário'] || rowData['Usuario'] || '',
    container: rowData['Container EnterpriseGov'] || '',
    pastaDrive: linkDrive,
    planilhaSheets: linkSheets,
    dadosSecundarios: {
      validacaoIA: folderData.validacaoIA,
      registroArquivos: registroData,
      arquivosDrive: folderData.arquivos.map(arq => ({ ...arq, docId })),
    },
  };
}

// ── Agregações e KPIs ────────────────────────────────────────────────────────

function buildAggregations(processedDocs) {
  const todosArquivos = processedDocs.flatMap(doc =>
    doc.dadosSecundarios?.arquivosDrive || []
  );

  const totalPDFs = todosArquivos.filter(a => a.mimeType?.includes('pdf')).length;
  const totalImagens = todosArquivos.filter(a =>
    a.mimeType?.includes('image') || a.mimeType?.includes('jpeg') || a.mimeType?.includes('png')
  ).length;
  const totalPaginas = totalImagens + totalPDFs * 2;

  // Confiança média IA
  let somaConf = 0, countConf = 0;
  processedDocs.forEach(doc => {
    doc.dadosSecundarios?.validacaoIA?.forEach(row => {
      const cpfC = parseFloat(row['CPF Confiança']);
      const tipC = parseFloat(row['Tipologia Confiança']);
      if (!isNaN(cpfC)) { somaConf += cpfC; countConf++; }
      if (!isNaN(tipC)) { somaConf += tipC; countConf++; }
    });
  });
  const confiancaMediaIA = countConf > 0 ? Math.round((somaConf / countConf) * 10) / 10 : 0;

  // Caixas agrupadas por CB
  const caixaMap = new Map();
  processedDocs.forEach(doc => {
    const cb = doc.localizacao || 'SEM_CAIXA';
    if (!caixaMap.has(cb)) {
      caixaMap.set(cb, { id: cb, docs: 0, pdfs: 0, paginas: 0, clientes: new Set(), documentos: [] });
    }
    const c = caixaMap.get(cb);
    c.docs++;
    c.pdfs += doc.pdfsBaixados || 0;
    c.paginas += doc.paginas || 0;
    if (doc.cliente) c.clientes.add(doc.cliente);
    c.documentos.push(doc.id);
  });
  const caixas = Array.from(caixaMap.values()).map(c => ({
    id: c.id, docs: c.docs, pdfs: c.pdfs,
    paginas: c.paginas, clientes: c.clientes.size,
    status: 'Ativo', documentos: c.documentos,
  }));

  // Distribuições para gráficos
  const buildDist = (key, fallback = 'Não Informado') => {
    const map = new Map();
    processedDocs.forEach(doc => {
      const v = doc[key] || fallback;
      map.set(v, (map.get(v) || 0) + 1);
    });
    return { labels: [...map.keys()], data: [...map.values()] };
  };

  const clienteMap = new Map();
  processedDocs.forEach(doc => {
    if (doc.cliente) clienteMap.set(doc.cliente, (clienteMap.get(doc.cliente) || 0) + 1);
  });
  const clientesVol = [...clienteMap.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);

  // Formatar data BR
  const now = new Date();
  const pad = n => String(n).padStart(2, '0');
  const ultimaSincronizacao = `${pad(now.getDate())}/${pad(now.getMonth()+1)}/${now.getFullYear()} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;

  const kpis = {
    totalCaixas: caixas.length,
    totalDocumentos: processedDocs.length,
    totalArquivos: todosArquivos.length,
    totalPDFs,
    totalPaginas,
    totalClientes: new Set(processedDocs.map(d => d.cliente).filter(Boolean)).size,
    confiancaMediaIA,
    documentosArquivados: processedDocs.filter(d => (d.status || '').toLowerCase().includes('arquivado')).length,
    documentosNaoArquivados: processedDocs.filter(d => !(d.status || '').toLowerCase().includes('arquivado')).length,
    execucoesHoje: 1,
    errosHoje: 0,
    ultimaSincronizacao,
  };

  return {
    kpis,
    caixas,
    arquivos: todosArquivos,
    documentosPorDepartamento: buildDist('depto'),
    documentosPorCidade: buildDist('cidade', 'Desconhecida'),
    documentosPorStatus: buildDist('status', 'Não Definido'),
    documentosPorEtapa: buildDist('etapa', 'Não Definido'),
    documentosPorAno: buildDist('ano'),
    clientesVolume: { labels: clientesVol.map(c => c[0]), data: clientesVol.map(c => c[1]) },
    caixasVolume: {
      labels: caixas.slice(0, 5).map(c => c.id.substring(0, 20)),
      data: caixas.slice(0, 5).map(c => c.docs),
    },
  };
}

// ── Função principal exportada ───────────────────────────────────────────────

/**
 * syncData — Executa um lote de sincronização incremental.
 *
 * - Lê o checkpoint do Drive cache
 * - Processa até TIME_BUDGET_MS de documentos em lotes paralelos
 * - Salva o progresso no Drive cache ao final
 * - Retorna { status: 'partial', progresso, total } ou { status: 'success', ...dados }
 *
 * @param {object} authClient - Cliente de autenticação Google
 * @param {string} sheetId    - ID da planilha principal
 */
async function syncData(authClient, sheetId) {
  const startTime = Date.now();

  const sheets = google.sheets({ version: 'v4', auth: authClient });
  const drive = google.drive({ version: 'v3', auth: authClient });

  console.log('🔄 SyncService: Iniciando lote de sincronização...');

  // 1. Lê a planilha principal (somente leitura)
  const ss = await sheets.spreadsheets.get({ spreadsheetId: sheetId });
  const mainSheetName = ss.data.sheets[0].properties.title;

  const response = await sheets.spreadsheets.values.get({
    spreadsheetId: sheetId,
    range: `${mainSheetName}!A:AZ`,
  });

  const data = response.data.values;
  if (!data || data.length <= 1) {
    return { success: false, message: 'Planilha vazia ou sem dados além do cabeçalho.' };
  }

  const headers = data[0];
  const dataRows = data.slice(1); // linhas sem cabeçalho
  const total = dataRows.length;

  // 2. Lê checkpoint e dados processados do Drive cache
  let cache = await readCacheFromDrive(drive);
  let lastProcessedIndex = cache?.checkpoint?.lastIndex ?? -1;
  let processedDocs = cache?.processedDocs ?? [];

  console.log(`📍 Checkpoint: linha ${lastProcessedIndex + 1} de ${total}. Docs em cache: ${processedDocs.length}`);

  // Se já terminou tudo, recalcula agregações e retorna sucesso
  if (lastProcessedIndex >= total - 1) {
    console.log('✅ Sincronização já completa. Retornando dados do cache.');
    const aggregations = buildAggregations(processedDocs);
    return { success: true, status: 'success', documentos: processedDocs, ...aggregations };
  }

  // 3. Processa lotes dentro do orçamento de tempo
  let currentIndex = lastProcessedIndex + 1;

  while (currentIndex < total) {
    const elapsed = Date.now() - startTime;
    if (elapsed >= TIME_BUDGET_MS) {
      console.log(`⏱️ Orçamento de tempo esgotado (${elapsed}ms). Salvando progresso...`);
      break;
    }

    // Monta o lote
    const batchEnd = Math.min(currentIndex + BATCH_SIZE, total);
    const batchRows = dataRows.slice(currentIndex, batchEnd);

    // Processa o lote em paralelo
    const batchResults = await Promise.all(
      batchRows.map((row, i) => processDocument(drive, sheets, headers, row, currentIndex + i))
    );

    processedDocs.push(...batchResults);
    currentIndex = batchEnd;

    console.log(`  → Processados até linha ${currentIndex} / ${total}`);
  }

  // 4. Salva progresso no Drive (arquivo JSON — NÃO altera planilhas)
  await saveCacheToDrive(drive, {
    checkpoint: { lastIndex: currentIndex - 1, timestamp: new Date().toISOString() },
    processedDocs,
  });

  // 5. Retorna resultado
  if (currentIndex >= total) {
    // Sincronização completa nesta chamada
    console.log('✅ Sincronização completa!');
    const aggregations = buildAggregations(processedDocs);
    return {
      success: true,
      status: 'success',
      documentos: processedDocs,
      ...aggregations,
    };
  } else {
    // Ainda há mais para processar
    return {
      success: true,
      status: 'partial',
      progresso: currentIndex,
      total,
      docsProcessados: processedDocs.length,
    };
  }
}

/**
 * resetSync — Zera o checkpoint no Drive para forçar re-sincronização completa.
 */
async function resetSync(authClient) {
  const drive = google.drive({ version: 'v3', auth: authClient });
  await saveCacheToDrive(drive, {
    checkpoint: { lastIndex: -1, timestamp: new Date().toISOString() },
    processedDocs: [],
  });
  console.log('🔁 Checkpoint resetado.');
  return { success: true, message: 'Checkpoint resetado. Próxima sync será completa.' };
}

/**
 * getDashboardFromCache — Lê os dados do cache do Drive para o endpoint /api/dashboard.
 */
async function getDashboardFromCache(authClient) {
  const drive = google.drive({ version: 'v3', auth: authClient });
  const cache = await readCacheFromDrive(drive);

  if (!cache || !cache.processedDocs || cache.processedDocs.length === 0) {
    return null; // Sem cache disponível ainda
  }

  const agg = buildAggregations(cache.processedDocs);
  return {
    ...agg,
    documentos: cache.processedDocs,
    checkpoint: cache.checkpoint,
  };
}

module.exports = { syncData, resetSync, getDashboardFromCache };
