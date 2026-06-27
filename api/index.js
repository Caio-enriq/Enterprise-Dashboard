require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { google } = require('googleapis');
const { syncData, resetSync, getDashboardFromCache } = require('../src/SyncService');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// ── Autenticação Google (Service Account) ───────────────────────────────────
let authClient;

async function authenticateGoogle() {
  try {
    const authOptions = {
      // Scopos mínimos necessários:
      //   spreadsheets.readonly — leitura das planilhas, sem escrita
      //   drive.file            — criar/editar apenas arquivos criados pelo próprio app (cache JSON)
      scopes: [
        'https://www.googleapis.com/auth/spreadsheets.readonly',
        'https://www.googleapis.com/auth/drive.file',
        'https://www.googleapis.com/auth/drive.readonly',
      ],
    };

    if (process.env.GOOGLE_CREDENTIALS_JSON) {
      authOptions.credentials = JSON.parse(process.env.GOOGLE_CREDENTIALS_JSON);
    } else if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
      authOptions.keyFile = process.env.GOOGLE_APPLICATION_CREDENTIALS;
    } else {
      throw new Error('Nenhuma credencial do Google configurada.');
    }

    const auth = new google.auth.GoogleAuth(authOptions);
    authClient = await auth.getClient();
    console.log('✅ Autenticado no Google com sucesso.');
  } catch (error) {
    console.error('❌ Erro na autenticação com Google:', error.message);
  }
}

authenticateGoogle();

// ── Helpers ─────────────────────────────────────────────────────────────────

function emptyDashboard() {
  const now = new Date();
  const pad = n => String(n).padStart(2, '0');
  const ts = `${pad(now.getDate())}/${pad(now.getMonth()+1)}/${now.getFullYear()} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
  return {
    kpis: {
      totalCaixas: 0, totalDocumentos: 0, totalArquivos: 0,
      totalPDFs: 0, totalPaginas: 0, totalClientes: 0,
      confiancaMediaIA: 0, documentosArquivados: 0,
      documentosNaoArquivados: 0, execucoesHoje: 0, errosHoje: 0,
      ultimaSincronizacao: ts,
    },
    documentos: [], caixas: [], arquivos: [], logs: [],
    documentosPorDepartamento: { labels: [], data: [] },
    documentosPorCidade: { labels: [], data: [] },
    documentosPorStatus: { labels: [], data: [] },
    documentosPorAno: { labels: [], data: [] },
    documentosPorEtapa: { labels: [], data: [] },
    clientesVolume: { labels: [], data: [] },
    caixasVolume: { labels: [], data: [] },
  };
}

// ── API Routes ───────────────────────────────────────────────────────────────

/**
 * GET /api/dashboard
 * Lê os dados do cache (enterprisegov_cache.json no Drive).
 * Se não houver cache, retorna zeros e orienta o usuário a sincronizar.
 */
app.get('/api/dashboard', async (req, res) => {
  try {
    if (!authClient) {
      return res.status(503).json({ status: 'error', message: 'Serviço de autenticação não inicializado.' });
    }

    const cached = await getDashboardFromCache(authClient);

    if (!cached) {
      // Sem cache ainda — retorna template vazio e informa o usuário
      return res.json({
        ...emptyDashboard(),
        _meta: { cacheStatus: 'empty', message: 'Nenhum dado sincronizado ainda. Clique em Sincronizar.' },
      });
    }

    res.json({
      ...cached,
      _meta: { cacheStatus: 'ok', checkpoint: cached.checkpoint },
    });
  } catch (error) {
    console.error('❌ /api/dashboard:', error.message);
    res.status(500).json({ status: 'error', message: error.message });
  }
});

/**
 * ALL /api/sync (GET and POST)
 * Executa um lote incremental de sincronização.
 * Retorna { status: 'partial', progresso, total } ou { status: 'success', ...dados }
 * Permitimos GET para que os Cron Jobs do Vercel possam acionar este endpoint.
 */
app.all('/api/sync', async (req, res) => {
  try {
    if (!authClient) {
      return res.status(503).json({ status: 'error', message: 'Autenticação não disponível.' });
    }

    const sheetId = process.env.MAIN_SHEET_ID;
    if (!sheetId) {
      return res.status(400).json({ status: 'error', message: 'MAIN_SHEET_ID não configurado.' });
    }

    console.log('🔄 POST /api/sync: iniciando lote...');
    const result = await syncData(authClient, sheetId);
    res.json(result);
  } catch (error) {
    console.error('❌ /api/sync:', error.message);
    res.status(500).json({ status: 'error', message: error.message });
  }
});

/**
 * POST /api/sync/reset
 * Zera o checkpoint para forçar uma nova sincronização completa do zero.
 */
app.post('/api/sync/reset', async (req, res) => {
  try {
    if (!authClient) {
      return res.status(503).json({ status: 'error', message: 'Autenticação não disponível.' });
    }
    const result = await resetSync(authClient);
    res.json(result);
  } catch (error) {
    console.error('❌ /api/sync/reset:', error.message);
    res.status(500).json({ status: 'error', message: error.message });
  }
});

/**
 * GET /api/drive-file/:id
 * Proxy para visualização de arquivos do Drive sem expor credenciais.
 * Usa drive.readonly para arquivos existentes dos usuários (não cria/edita nada).
 */
app.get('/api/drive-file/:id', async (req, res) => {
  try {
    if (!authClient) throw new Error('Cliente de autenticação não inicializado.');

    // Para visualizar arquivos dos usuários, precisamos de um auth adicional com drive.readonly
    // A autenticação atual (drive.file) não cobre arquivos de terceiros.
    // Por isso, criamos um auth separado apenas para leitura de arquivos.
    const readAuth = new google.auth.GoogleAuth({
      scopes: ['https://www.googleapis.com/auth/drive.readonly'],
      ...(process.env.GOOGLE_CREDENTIALS_JSON
        ? { credentials: JSON.parse(process.env.GOOGLE_CREDENTIALS_JSON) }
        : { keyFile: process.env.GOOGLE_APPLICATION_CREDENTIALS }),
    });
    const readClient = await readAuth.getClient();
    const drive = google.drive({ version: 'v3', auth: readClient });

    const fileId = req.params.id;
    const meta = await drive.files.get({ fileId, fields: 'mimeType, name' });

    if (meta.data.mimeType) {
      res.setHeader('Content-Type', meta.data.mimeType);
      if (req.query.download === 'true') {
        res.setHeader('Content-Disposition', `attachment; filename="${meta.data.name}"`);
      }
    }

    const response = await drive.files.get(
      { fileId, alt: 'media' },
      { responseType: 'stream' }
    );

    response.data
      .on('error', err => {
        console.error('Erro no stream:', err);
        if (!res.headersSent) res.status(500).send('Erro no stream');
      })
      .pipe(res);
  } catch (error) {
    console.error('❌ /api/drive-file:', error.message);
    if (!res.headersSent) res.status(500).send('Erro ao buscar arquivo');
  }
});

/**
 * POST /api/chat
 * IA consultiva (somente leitura).
 */
app.post('/api/chat', async (req, res) => {
  try {
    const { message } = req.body;
    res.json({ status: 'success', data: `Resposta do assistente IA para: "${message}"` });
  } catch (error) {
    res.status(500).json({ status: 'error', message: error.message });
  }
});

/**
 * GET /api/health
 */
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    authReady: !!authClient,
    cacheFolderConfigured: !!process.env.CACHE_FOLDER_ID,
  });
});

// Fallback 404 para /api/*
app.use('/api', (req, res) => {
  res.status(404).json({ error: 'API route not found' });
});

// Servidor local (não executa no Vercel)
if (process.env.NODE_ENV !== 'production') {
  app.listen(PORT, () => {
    console.log(`\n🚀 SOSdocs rodando em: http://localhost:${PORT}\n`);
  });
}

module.exports = app;
