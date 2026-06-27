/* ================================================================
   SOSdocs EnterpriseGov Document Intelligence Platform
   SPA Application Logic — app.js
   ================================================================ */

'use strict';

// ── State ──────────────────────────────────────────────────────────
const State = {
  currentPage: 'dashboard',
  sidebarCollapsed: false,
  theme: localStorage.getItem('sosdocs-theme') || 'light',
  dataSource: 'sheet',
  tablePages: {},
  currentDoc: null,
  currentCaixa: null,
  searchQuery: '',
  filters: {},
  chatMessages: [],
  logFilter: 'ALL'
};

// ── Router ─────────────────────────────────────────────────────────
const Router = {
  navigate(page, params = {}) {
    State.currentPage = page;
    Object.assign(State, params);

    // Hide all pages
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    document.querySelectorAll('.sidebar-nav-item').forEach(n => n.classList.remove('active'));

    // Show target page
    const pageEl = document.getElementById(`page-${page}`);
    if (pageEl) pageEl.classList.add('active');

    // Activate nav item
    const navEl = document.querySelector(`[data-page="${page}"]`);
    if (navEl) navEl.classList.add('active');

    // Init page content
    Pages.init(page, params);

    // Update header search placeholder
    const searchInput = document.getElementById('headerSearch');
    if (searchInput) searchInput.placeholder = `Buscar em ${this.pageLabel(page)}...`;
  },

  pageLabel(page) {
    const labels = {
      dashboard: 'Documentos', caixas: 'Caixas', documentos: 'Documentos',
      arquivos: 'Arquivos', analytics: 'Analytics', logs: 'Logs',
      search: 'tudo', ai: 'IA Assistant'
    };
    return labels[page] || 'tudo';
  }
};

// ── Theme ──────────────────────────────────────────────────────────
const Theme = {
  apply(theme) {
    State.theme = theme;
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('sosdocs-theme', theme);
    const btn = document.getElementById('themeToggle');
    if (btn) {
      btn.innerHTML = theme === 'dark'
        ? `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>`
        : `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>`;
    }
  },
  toggle() {
    this.apply(State.theme === 'dark' ? 'light' : 'dark');
    // Recreate charts after theme change
    setTimeout(() => Pages.init(State.currentPage), 100);
  }
};

// ── Sidebar ────────────────────────────────────────────────────────
const Sidebar = {
  toggle() {
    State.sidebarCollapsed = !State.sidebarCollapsed;
    const sidebar = document.getElementById('sidebar');
    const main = document.getElementById('mainContent');
    sidebar.classList.toggle('collapsed', State.sidebarCollapsed);
    main.classList.toggle('sidebar-collapsed', State.sidebarCollapsed);
  }
};

window.toggleDataSource = function(source) {
  if (State.dataSource === source) return;
  State.dataSource = source;
  const btnSheet = document.getElementById('btnSourceSheet');
  const btnAI = document.getElementById('btnSourceAI');
  
  if (btnSheet && btnAI) {
    btnSheet.classList.toggle('active', source === 'sheet');
    btnSheet.style.background = source === 'sheet' ? 'var(--primary-blue)' : 'transparent';
    btnSheet.style.color = source === 'sheet' ? 'white' : 'rgba(255,255,255,0.7)';

    btnAI.classList.toggle('active', source === 'ai');
    btnAI.style.background = source === 'ai' ? 'var(--brand-gold)' : 'transparent';
    btnAI.style.color = source === 'ai' ? 'white' : 'rgba(255,255,255,0.7)';
  }
  
  toast(`Alternado para dados: ${source === 'sheet' ? 'Planilha Original' : 'Enriquecimento IA'}`, 'info');
  window.loadDashboardData(source);
};

window.toggleDocSource = function(source) {
  if (State.dataSource === source) return;
  State.dataSource = source;
  
  const btnSheet = document.getElementById('btnSourceSheet');
  const btnAI = document.getElementById('btnSourceAI');
  
  if (btnSheet && btnAI) {
    btnSheet.className = `btn btn-sm ${source === 'sheet' ? 'btn-primary' : 'btn-secondary'}`;
    btnAI.className = `btn btn-sm ${source === 'ai' ? 'btn-primary' : 'btn-secondary'}`;
  }
  
  toast(`Alternado para: ${source === 'sheet' ? 'Planilha' : 'IA'}`, 'info');
  
  // Recarregar detalhes do documento com nova fonte
  if (State.currentDoc && State.currentDoc.id) {
    Pages.docDetail(State.currentDoc.id);
  }
};

// ── Formatters ─────────────────────────────────────────────────────
const Fmt = {
  num: n => new Intl.NumberFormat('pt-BR').format(n),
  pct: n => `${n.toFixed(1)}%`,
  statusBadge(status) {
    const map = {
      'Arquivado':       'badge-success',
      'Em Processamento':'badge-blue',
      'Pendente':        'badge-warning',
      'Com Erro':        'badge-error',
      'Cancelado':       'badge-neutral',
      'Ativo':           'badge-success',
      'Inativo':         'badge-neutral',
    };
    return `<span class="badge ${map[status] || 'badge-neutral'}">${status}</span>`;
  },
  levelBadge(level) {
    const map = {
      'INFO':     'badge-info',
      'WARNING':  'badge-warning',
      'ERROR':    'badge-error',
      'CRITICAL': 'badge-critical',
    };
    return `<span class="badge ${map[level] || 'badge-neutral'}">${level}</span>`;
  },
  etapaBadge(etapa) {
    return `<span class="badge badge-blue">${etapa}</span>`;
  }
};

// ── Toast ──────────────────────────────────────────────────────────
function toast(msg, type = 'info') {
  const icons = { success: '✓', error: '✕', info: 'ℹ' };
  const container = document.getElementById('toastContainer');
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `<span>${icons[type] || '·'}</span><span>${msg}</span>`;
  container.appendChild(el);
  setTimeout(() => el.remove(), 3500);
}

// ── Table Helper ───────────────────────────────────────────────────
function paginateTable(id, data, page = 1, perPage = 8) {
  State.tablePages[id] = page;
  const start = (page - 1) * perPage;
  const slice = data.slice(start, start + perPage);
  const total = data.length;
  const totalPages = Math.ceil(total / perPage);
  return { slice, total, page, totalPages, start };
}

function renderPagination(id, { total, page, totalPages, start, slice }) {
  const info = `Mostrando ${start + 1}–${start + slice.length} de ${Fmt.num(total)}`;
  let btns = '';
  for (let p = 1; p <= Math.min(totalPages, 5); p++) {
    btns += `<button class="page-btn ${p === page ? 'active' : ''}" onclick="changePage('${id}',${p})">${p}</button>`;
  }
  if (totalPages > 5) btns += `<span style="padding:0 4px;color:var(--text-tertiary)">…</span><button class="page-btn" onclick="changePage('${id}',${totalPages})">${totalPages}</button>`;
  return `
    <div class="pagination">
      <span class="pagination-info">${info}</span>
      <div class="pagination-controls">
        <button class="page-btn" onclick="changePage('${id}',${page - 1})" ${page <= 1 ? 'disabled' : ''}>
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="15 18 9 12 15 6"/></svg>
        </button>
        ${btns}
        <button class="page-btn" onclick="changePage('${id}',${page + 1})" ${page >= totalPages ? 'disabled' : ''}>
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 18 15 12 9 6"/></svg>
        </button>
      </div>
    </div>`;
}

function changePage(tableId, page) {
  if (page < 1) return;
  const handlers = {
    caixasTable: () => renderCaixasTable(page),
    docsTable: () => renderDocumentosTable(page),
    logsTable: () => renderLogsTable(page, State.logFilter),
    arquivosGrid: () => renderArquivosGrid(page),
  };
  if (handlers[tableId]) handlers[tableId]();
}

// ── Pages ──────────────────────────────────────────────────────────
const Pages = {
  init(page, params = {}) {
    switch (page) {
      case 'dashboard':  this.dashboard(); break;
      case 'caixas':     params.id ? this.caixaDetail(params.id) : this.caixas(); break;
      case 'documentos': params.id ? this.docDetail(params.id) : this.documentos(); break;
      case 'arquivos':   this.arquivos(); break;
      case 'analytics':  this.analytics(); break;
      case 'logs':       this.logs(); break;
      case 'search':     this.search(params.q || State.searchQuery); break;
      case 'ai':         this.ai(); break;
    }
  },

  // ── Dashboard ──────────────────────────────────────────────────
  dashboard() {
    this.renderKPIs();
    setTimeout(() => initDashboardCharts(), 50);
    this.renderRecentActivity();
  },

  renderKPIs() {
    const k = MOCK.kpis;
    const cards = [
      { label: 'Total de Caixas',         value: Fmt.num(k.totalCaixas),           icon: 'box',        color: '',        trend: '+12%', trendDir: 'up' },
      { label: 'Total de Documentos',      value: Fmt.num(k.totalDocumentos),        icon: 'file-text',  color: '',        trend: '+8%',  trendDir: 'up' },
      { label: 'Total de Arquivos',        value: Fmt.num(k.totalArquivos),          icon: 'folder',     color: '',        trend: '+15%', trendDir: 'up' },
      { label: 'Total de PDFs',            value: Fmt.num(k.totalPDFs),              icon: 'file',       color: '',        trend: '+10%', trendDir: 'up' },
      { label: 'Total de Páginas',         value: Fmt.num(k.totalPaginas),           icon: 'layers',     color: '',        trend: '+9%',  trendDir: 'up' },
      { label: 'Total de Clientes',        value: Fmt.num(k.totalClientes),          icon: 'users',      color: '',        trend: '+5%',  trendDir: 'up' },
      { label: 'Confiança Média IA',       value: Fmt.pct(k.confiancaMediaIA),       icon: 'cpu',        color: 'gold',    trend: '+2%',  trendDir: 'up' },
      { label: 'Docs Arquivados',          value: Fmt.num(k.documentosArquivados),   icon: 'archive',    color: 'success', trend: '+11%', trendDir: 'up' },
      { label: 'Docs Não Arquivados',      value: Fmt.num(k.documentosNaoArquivados),icon: 'clock',      color: 'warning', trend: '-3%',  trendDir: 'down' },
      { label: 'Execuções Hoje',           value: k.execucoesHoje,                   icon: 'activity',   color: '',        trend: '–',    trendDir: '' },
      { label: 'Erros Hoje',               value: k.errosHoje,                        icon: 'alert-triangle', color: 'error', trend: '-1', trendDir: 'down' },
      { label: 'Última Sincronização',     value: k.ultimaSincronizacao,              icon: 'refresh-cw', color: 'success', trend: 'OK',   trendDir: 'up' },
    ];

    const grid = document.getElementById('kpiGrid');
    if (!grid) return;
    grid.innerHTML = cards.map(c => `
      <div class="kpi-card ${c.color}" title="${c.label}">
        <div class="kpi-header">
          <div class="kpi-icon-wrap ${c.color}">${svgIcon(c.icon, 18)}</div>
          ${c.trendDir ? `<span class="kpi-trend ${c.trendDir}">${c.trendDir === 'up' ? '↑' : '↓'} ${c.trend}</span>` : ''}
        </div>
        <div class="kpi-value">${c.value}</div>
        <div class="kpi-label">${c.label}</div>
      </div>
    `).join('');
  },

  renderRecentActivity() {
    const el = document.getElementById('recentActivity');
    if (!el) return;
    el.innerHTML = MOCK.documentos.slice(0, 5).map(d => `
      <tr onclick="Router.navigate('documentos',{id:'${d.id}'})" style="cursor:pointer">
        <td><span class="table-code">${d.id}</span></td>
        <td>${d.cliente}</td>
        <td>${Fmt.statusBadge(d.status)}</td>
        <td>${d.depto}</td>
        <td>${Fmt.etapaBadge(d.etapa)}</td>
      </tr>
    `).join('');
  },

  // ── Caixas ────────────────────────────────────────────────────
  caixas() {
    renderCaixasTable(1);
  },

  caixaDetail(id) {
    const caixa = MOCK.caixas.find(c => c.id === id) || MOCK.caixas[0];
    State.currentCaixa = caixa;

    const header = document.getElementById('caixaDetailHeader');
    if (header) {
      header.innerHTML = `
        <div class="page-header">
          <div class="page-title-group">
            <div class="breadcrumb">
              <span onclick="Router.navigate('caixas')" style="cursor:pointer;color:var(--primary-blue)">Caixas</span>
              <span class="breadcrumb-sep">/</span>
              <span>${caixa.id}</span>
            </div>
            <h1 class="page-title">${caixa.id}</h1>
            <span class="page-subtitle">Caixa documental — ${caixa.docs} documentos</span>
          </div>
          <div class="page-actions">
            ${Fmt.statusBadge(caixa.status)}
            <button class="btn btn-secondary btn-sm" onclick="toast('Exportando...','info')">${svgIcon('download',14)} Exportar</button>
            <button class="btn btn-primary btn-sm" onclick="toast('Sincronizando...','info')">${svgIcon('refresh-cw',14)} Sincronizar</button>
          </div>
        </div>
        <div class="summary-row">
          <div class="summary-card">
            <div class="summary-card-icon" style="background:var(--primary-blue-light);color:var(--primary-blue)">${svgIcon('file-text',22)}</div>
            <div class="summary-card-data">
              <div class="summary-card-value">${caixa.docs}</div>
              <div class="summary-card-label">Documentos</div>
            </div>
          </div>
          <div class="summary-card">
            <div class="summary-card-icon" style="background:var(--error-light);color:var(--error)">${svgIcon('file',22)}</div>
            <div class="summary-card-data">
              <div class="summary-card-value">${caixa.pdfs}</div>
              <div class="summary-card-label">PDFs</div>
            </div>
          </div>
          <div class="summary-card">
            <div class="summary-card-icon" style="background:var(--warning-light);color:var(--warning)">${svgIcon('layers',22)}</div>
            <div class="summary-card-data">
              <div class="summary-card-value">${Fmt.num(caixa.paginas)}</div>
              <div class="summary-card-label">Páginas</div>
            </div>
          </div>
          <div class="summary-card">
            <div class="summary-card-icon" style="background:var(--success-light);color:var(--success)">${svgIcon('users',22)}</div>
            <div class="summary-card-data">
              <div class="summary-card-value">${caixa.clientes}</div>
              <div class="summary-card-label">Clientes</div>
            </div>
          </div>
        </div>`;
    }

    // Related docs
    const relDocs = document.getElementById('caixaRelDocs');
    if (relDocs) {
      relDocs.innerHTML = MOCK.documentos.slice(0, 5).map(d => `
        <tr onclick="Router.navigate('documentos',{id:'${d.id}'})" style="cursor:pointer">
          <td><span class="table-code">${d.id}</span></td>
          <td>${d.cliente}</td>
          <td>${Fmt.statusBadge(d.status)}</td>
          <td>${d.depto}</td>
        </tr>`).join('');
    }

    // Timeline
    const tlEl = document.getElementById('caixaTimeline');
    if (tlEl) {
      tlEl.innerHTML = renderTimeline([
        { stage: 'E1', status: 'Concluído', time: '10/03/2026 09:14', detail: 'Recebimento físico na unidade Brasília', color: 'success' },
        { stage: 'E2', status: 'Concluído', time: '12/03/2026 14:22', detail: 'Validação de integridade — OK', color: 'success' },
        { stage: 'E3', status: 'Concluído', time: '15/03/2026 10:08', detail: 'Digitalização concluída: 187 PDFs gerados', color: 'success' },
        { stage: 'E4', status: 'Concluído', time: '18/03/2026 16:45', detail: 'Indexação no Google Drive — OK', color: 'success' },
        { stage: 'E5', status: 'Em progresso', time: '20/03/2026 09:30', detail: 'Revisão em andamento (72% completo)', color: '' },
        { stage: 'E6', status: 'Pendente', time: '–', detail: 'Aguardando conclusão da revisão', color: 'pending' },
      ]);
    }
  },

  // ── Documentos ────────────────────────────────────────────────
  documentos() {
    renderDocumentosTable(1);
  },

  docDetail(id) {
    State.currentDoc = { id: id };
    
    // Usar mock diretamente para garantir funcionamento rápido
    const doc = MOCK.documentos.find(d => d.id === id) || MOCK.documentos[0];
    if (!doc) {
      toast('Nenhum documento encontrado', 'error');
      Router.navigate('documentos');
      return;
    }
    State.currentDoc = doc;
    renderDocDetailFromMock(doc);
  },

  renderDocDetail(data) {
    const doc = data.metadata || {};
    const sources = data.sources || {};
    const sourceData = State.dataSource === 'sheet' ? sources.sheet : sources.ia;
    const driveFiles = data.drive_files || [];
    const linkedPdfs = data.linked_pdfs || [];

    const el = document.getElementById('docDetailContent');
    if (!el) return;
    
    el.innerHTML = `
      <div class="page-header">
        <div class="page-title-group">
          <div class="breadcrumb">
            <span onclick="Router.navigate('documentos')" style="cursor:pointer;color:var(--primary-blue)">Documentos</span>
            <span class="breadcrumb-sep">/</span>
            <span>${data.sos_id}</span>
          </div>
          <h1 class="page-title">${data.sos_id}</h1>
          <span class="page-subtitle">${doc.descricao || 'Documento'} — ${doc.departamento || 'N/A'}</span>
        </div>
        <div class="page-actions">
          ${Fmt.statusBadge(doc.status || 'N/A')}
          ${Fmt.etapaBadge(doc.etapa || 'E6')}
          <div class="source-toggle">
            <button id="btnSourceSheet" class="btn btn-sm ${State.dataSource === 'sheet' ? 'btn-primary' : 'btn-secondary'}" onclick="toggleDocSource('sheet')">Planilha</button>
            <button id="btnSourceAI" class="btn btn-sm ${State.dataSource === 'ai' ? 'btn-primary' : 'btn-secondary'}" onclick="toggleDocSource('ia')">IA</button>
          </div>
          <button class="btn btn-secondary btn-sm">${svgIcon('download',14)} Exportar</button>
          <button class="btn btn-primary btn-sm">${svgIcon('refresh-cw',14)} Sincronizar</button>
        </div>
      </div>

      <div class="detail-tabs" id="docTabs">
        <button class="detail-tab active" onclick="switchTab('docTabs','docTabMeta',this)">Metadados</button>
        <button class="detail-tab" onclick="switchTab('docTabs','docTabFiles',this)">Arquivos</button>
        <button class="detail-tab" onclick="switchTab('docTabs','docTabTimeline',this)">Timeline</button>
        <button class="detail-tab" onclick="switchTab('docTabs','docTabAI',this)">Dados IA</button>
        <button class="detail-tab" onclick="switchTab('docTabs','docTabLinks',this)">Planilhas</button>
      </div>

      <div id="docTabMeta" class="tab-panel active">
        <div class="section-card">
          <div class="section-card-header">
            <span class="section-card-title">${svgIcon('info',16)} Identificação</span>
          </div>
          <div class="section-card-body">
            <div class="metadata-grid">
              ${meta('Identificador SOS', data.sos_id, true)}
              ${meta('Cliente', doc.cliente_id || doc.cliente, true)}
              ${meta('CPF', doc.cpf)}
              ${meta('Status', doc.status)}
              ${meta('Departamento', doc.departamento)}
              ${meta('Tipo de Objeto', doc.tipo)}
              ${meta('Etapa Documental', doc.etapa)}
              ${meta('Cidade', doc.cidade)}
              ${meta('Serviço', doc.servico)}
              ${meta('Fase Corrente', doc.fase_corrente)}
              ${meta('Destinação Final', doc.destinacao_final)}
              ${meta('Data Final', doc.data_final)}
              ${meta('Usuário', doc.usuario)}
              ${meta('Container EnterpriseGov', doc.container_enterprisegov)}
              ${meta('PDFs Baixados', doc.pdfs_baixados)}
              ${meta('Páginas Totais', doc.paginas_totais)}
            </div>
          </div>
        </div>
        
        ${State.dataSource === 'sheet' && sourceData && Object.keys(sourceData).length > 0 ? `
        <div class="section-card">
          <div class="section-card-header">
            <span class="section-card-title">${svgIcon('file-text',16)} Dados da Planilha Secundária</span>
          </div>
          <div class="section-card-body">
            <div class="metadata-grid">
              ${meta('Arquivo PDF', sourceData.arquivo_pdf)}
              ${meta('Modelo', sourceData.modelo)}
              ${meta('CPF', sourceData.cpf)}
              ${meta('Autor', sourceData.autor)}
              ${meta('Data Digitalização', sourceData.data_digitalizacao)}
              ${meta('Local Digitalização', sourceData.local_digitalizacao)}
              ${meta('Responsável Digitalização', sourceData.responsavel_digitalizacao)}
              ${meta('Data Produção', sourceData.data_producao)}
              ${meta('Local Produção', sourceData.local_producao)}
              ${meta('Observação', sourceData.observacao || 'Sem observações')}
            </div>
          </div>
        </div>
        ` : ''}
        
        ${State.dataSource === 'ai' && sourceData && Object.keys(sourceData).length > 0 ? `
        <div class="section-card">
          <div class="section-card-header">
            <span class="section-card-title">${svgIcon('cpu',16)} Dados de Validação IA</span>
            <span class="badge badge-gold">IA Read-Only</span>
          </div>
          <div class="section-card-body">
            <div class="metadata-grid">
              ${meta('Arquivo PDF', sourceData.arquivo_pdf)}
              ${meta('CPF', sourceData.cpf)}
              ${meta('Tipologia Alternativas', sourceData.tipologia_alternativas)}
              ${meta('Tipologia Decisão', sourceData.tipologia_decisao)}
              ${meta('Observação', sourceData.observacao || 'Sem observações')}
              ${meta('Observação Decisão', sourceData.observacao_decisao)}
              ${meta('Data IA', sourceData.data_ia)}
              ${meta('Data Tipo', sourceData.data_tipo)}
              ${meta('Data Origem', sourceData.data_origem)}
              ${meta('Data Final', sourceData.data_final)}
              ${meta('Autor Final', sourceData.autor_final)}
              ${meta('Motivo da Decisão', sourceData.motivo_decisao)}
              ${meta('Revisado Por', sourceData.revisado_por)}
              ${meta('Status da Revisão', sourceData.status_revisao)}
            </div>
          </div>
        </div>
        ` : ''}
      </div>

      <div id="docTabFiles" class="tab-panel">
        <div class="section-card">
          <div class="section-card-header">
            <span class="section-card-title">${svgIcon('folder',16)} Arquivos do Drive</span>
            ${doc.pasta_drive ? `<a href="${doc.pasta_drive}" target="_blank" class="btn btn-sm btn-secondary" style="margin-left:auto">Abrir Pasta no Drive</a>` : ''}
          </div>
          <div class="section-card-body">
            <div style="padding: var(--space-4); text-align: center;">
              <div style="font-size: 48px; margin-bottom: var(--space-3);">📁</div>
              <div style="font-size: 24px; font-weight: 600; margin-bottom: var(--space-2);">
                ${driveFiles.length} arquivos
              </div>
              <div style="color: var(--text-secondary); font-size: 14px;">
                Documentos disponíveis no Google Drive
              </div>
            </div>
          </div>
        </div>
      </div>

      <div id="docTabTimeline" class="tab-panel">
        <div class="section-card">
          <div class="section-card-header">
            <span class="section-card-title">${svgIcon('clock',16)} Timeline de Eventos E1–E6</span>
          </div>
          <div class="section-card-body">
            ${renderTimeline([
              { stage: 'E1', status: 'Concluído',   time: '10/03/2026 09:14', detail: 'Recebimento — unidade Brasília-DF', color: 'success' },
              { stage: 'E2', status: 'Concluído',   time: '12/03/2026 11:30', detail: 'Validação aprovada sem inconsistências', color: 'success' },
              { stage: 'E3', status: 'Concluído',   time: '15/03/2026 14:22', detail: 'Digitalização: 3 arquivos, 48 páginas', color: 'success' },
              { stage: 'E4', status: 'Concluído',   time: '18/03/2026 09:05', detail: 'Indexado no Google Drive — pasta criada', color: 'success' },
              { stage: 'E5', status: 'Concluído',   time: '20/03/2026 16:48', detail: 'Revisão aprovada — confiança IA: 97.2%', color: 'success' },
              { stage: 'E6', status: 'Arquivado',   time: '21/03/2026 08:00', detail: 'Documento arquivado com sucesso', color: 'success' },
            ])}
          </div>
        </div>
      </div>

      <div id="docTabAI" class="tab-panel">
        <div class="section-card">
          <div class="section-card-header">
            <span class="section-card-title">${svgIcon('cpu',16)} Dados de Inteligência Artificial</span>
            <span class="badge badge-gold">IA Read-Only</span>
          </div>
          <div class="section-card-body">
            <div class="metadata-grid">
              ${meta('Confiança Geral', '97.2%')}
              ${meta('Modelo Utilizado', 'Gemini 1.5 Pro')}
              ${meta('Status', 'Ativo')}
              ${meta('Última Análise', '21/03/2026 08:00')}
            </div>
          </div>
        </div>
      </div>

      <div id="docTabLinks" class="tab-panel">
        <div class="section-card">
          <div class="section-card-header">
            <span class="section-card-title">${svgIcon('link',16)} Planilhas Vinculadas</span>
          </div>
          <div class="section-card-body">
            ${doc.pasta_drive ? `
            <div class="link-item">
              <span class="link-label">Pasta Drive:</span>
              <a href="${doc.pasta_drive}" target="_blank" class="link-url">${doc.pasta_drive}</a>
            </div>
            ` : ''}
            ${doc.planilha_google_sheets ? `
            <div class="link-item">
              <span class="link-label">Planilha Secundária:</span>
              <a href="${doc.planilha_google_sheets}" target="_blank" class="link-url">${doc.planilha_google_sheets}</a>
            </div>
            ` : ''}
            ${!doc.pasta_drive && !doc.planilha_google_sheets ? `
            <div class="empty-state">
              <div class="empty-state-title">Nenhuma planilha vinculada</div>
              <div class="empty-state-desc">Planilhas aparecerão aqui após sincronização.</div>
            </div>
            ` : ''}
          </div>
        </div>
      </div>
    `;
  },

  renderDocDetailFromMock(doc) {
    // Fallback para renderização com dados mock
    const el = document.getElementById('docDetailContent');
    if (!el) return;
    
    el.innerHTML = `
      <div class="page-header">
        <div class="page-title-group">
          <div class="breadcrumb">
            <span onclick="Router.navigate('documentos')" style="cursor:pointer;color:var(--primary-blue)">Documentos</span>
            <span class="breadcrumb-sep">/</span>
            <span>${doc.id}</span>
          </div>
          <h1 class="page-title">${doc.id}</h1>
          <span class="page-subtitle">${doc.tipo} — ${doc.depto}</span>
        </div>
        <div class="page-actions">
          ${Fmt.statusBadge(doc.status)}
          ${Fmt.etapaBadge(doc.etapa)}
          <div class="source-toggle">
            <button id="btnSourceSheet" class="btn btn-sm ${State.dataSource === 'sheet' ? 'btn-primary' : 'btn-secondary'}" onclick="toggleDocSource('sheet')">Planilha</button>
            <button id="btnSourceAI" class="btn btn-sm ${State.dataSource === 'ai' ? 'btn-primary' : 'btn-secondary'}" onclick="toggleDocSource('ia')">IA</button>
          </div>
          <button class="btn btn-secondary btn-sm">${svgIcon('download',14)} Exportar</button>
          <button class="btn btn-primary btn-sm">${svgIcon('refresh-cw',14)} Sincronizar</button>
        </div>
      </div>

      <div class="detail-tabs" id="docTabs">
        <button class="detail-tab active" onclick="switchTab('docTabs','docTabMeta',this)">Metadados</button>
        <button class="detail-tab" onclick="switchTab('docTabs','docTabFiles',this)">Arquivos</button>
        <button class="detail-tab" onclick="switchTab('docTabs','docTabTimeline',this)">Timeline</button>
        <button class="detail-tab" onclick="switchTab('docTabs','docTabAI',this)">Dados IA</button>
        <button class="detail-tab" onclick="switchTab('docTabs','docTabLinks',this)">Planilhas</button>
      </div>

      <div id="docTabMeta" class="tab-panel active">
        <div class="section-card">
          <div class="section-card-header">
            <span class="section-card-title">${svgIcon('info',16)} Identificação</span>
          </div>
          <div class="section-card-body">
            <div class="metadata-grid">
              ${meta('Identificador SOS', doc.id, true)}
              ${meta('Cliente', doc.cliente, true)}
              ${meta('CPF', doc.cpf)}
              ${meta('Status', doc.status)}
              ${meta('Departamento', doc.depto)}
              ${meta('Tipo de Objeto', doc.tipo)}
              ${meta('Etapa Documental', doc.etapa)}
              ${meta('Cidade', doc.cidade)}
              ${meta('Serviço', 'Guarda Documental')}
              ${meta('Fase Corrente', 'Arquivo Permanente')}
              ${meta('Destinação Final', 'Eliminação em 2045')}
              ${meta('Data Final', '31/12/2045')}
              ${meta('Usuário', 'caio.santos@enterprisegov.gov.br')}
              ${meta('Container EnterpriseGov', 'CTR-2026-001')}
              ${meta('PDFs Baixados', '3')}
              ${meta('Páginas Totais', '48')}
            </div>
          </div>
        </div>
      </div>

      <div id="docTabFiles" class="tab-panel">
        <div class="section-card">
          <div class="section-card-header">
            <span class="section-card-title">${svgIcon('folder',16)} Arquivos do Drive</span>
            <a href="https://drive.google.com/drive/folders/1PB5-CJqkmCT7WGmKU-DdqBPCyAxv6Ji0" target="_blank" class="btn btn-sm btn-secondary" style="margin-left:auto">Abrir Pasta no Drive</a>
          </div>
          <div class="section-card-body">
            <div style="padding: var(--space-4); text-align: center;">
              <div style="font-size: 48px; margin-bottom: var(--space-3);">📁</div>
              <div style="font-size: 24px; font-weight: 600; margin-bottom: var(--space-2);">
                ${MOCK.arquivos.filter(a => a.doc === doc.id).length} arquivos
              </div>
              <div style="color: var(--text-secondary); font-size: 14px;">
                Documentos disponíveis no Google Drive
              </div>
            </div>
          </div>
        </div>
      </div>

      <div id="docTabTimeline" class="tab-panel">
        <div class="section-card">
          <div class="section-card-header">
            <span class="section-card-title">${svgIcon('clock',16)} Timeline de Eventos E1–E6</span>
          </div>
          <div class="section-card-body">
            ${renderTimeline([
              { stage: 'E1', status: 'Concluído',   time: '10/03/2026 09:14', detail: 'Recebimento — unidade Brasília-DF', color: 'success' },
              { stage: 'E2', status: 'Concluído',   time: '12/03/2026 11:30', detail: 'Validação aprovada sem inconsistências', color: 'success' },
              { stage: 'E3', status: 'Concluído',   time: '15/03/2026 14:22', detail: 'Digitalização: 3 arquivos, 48 páginas', color: 'success' },
              { stage: 'E4', status: 'Concluído',   time: '18/03/2026 09:05', detail: 'Indexado no Google Drive — pasta criada', color: 'success' },
              { stage: 'E5', status: 'Concluído',   time: '20/03/2026 16:48', detail: 'Revisão aprovada — confiança IA: 97.2%', color: 'success' },
              { stage: 'E6', status: 'Arquivado',   time: '21/03/2026 08:00', detail: 'Documento arquivado com sucesso', color: 'success' },
            ])}
          </div>
        </div>
      </div>

      <div id="docTabAI" class="tab-panel">
        <div class="section-card">
          <div class="section-card-header">
            <span class="section-card-title">${svgIcon('cpu',16)} Dados de Inteligência Artificial</span>
            <span class="badge badge-gold">IA Read-Only</span>
          </div>
          <div class="section-card-body">
            <div class="metadata-grid">
              ${meta('Confiança Geral', '97.2%')}
              ${meta('Modelo Utilizado', 'Gemini 1.5 Pro')}}
              ${meta('Padrão Detectado', 'Contrato Jurídico')}
              ${meta('Categoria IA', 'Documentos Legais')}
              ${meta('Data Análise', '15/03/2026 14:22')}
              ${meta('Última Atualização', '20/03/2026 16:48')}
            </div>
            <div class="divider"></div>
            <div style="background:var(--bg-primary);border-radius:var(--radius-md);padding:var(--space-4);font-family:var(--font-mono);font-size:12px;color:var(--text-secondary);line-height:1.8">
              <div style="color:var(--text-tertiary);font-size:11px;margin-bottom:8px;font-family:var(--font-primary)">Análise detalhada (IA)</div>
              Documento classificado como <strong>Contrato Jurídico</strong> com alta confiança (97.2%).<br>
              CPF identificado: <strong>${doc.cpf}</strong> — correspondência com 3 arquivos PDF.<br>
              Sem inconsistências detectadas nos metadados.<br>
              Fase corrente: Arquivo Permanente — destinação: Eliminação em 2045.
            </div>
          </div>
        </div>
      </div>

      <div id="docTabLinks" class="tab-panel">
        <div class="section-card">
          <div class="section-card-header">
            <span class="section-card-title">${svgIcon('link',16)} Planilha Secundária Vinculada</span>
          </div>
          <div class="section-card-body">
            <div class="metadata-grid">
              ${meta('Arquivo PDF', '123.456.789-00_001.pdf')}
              ${meta('Nome do Modelo', 'Modelo Contrato v2')}
              ${meta('CPF', doc.cpf)}
              ${meta('Autor', 'Ana Lima')}
              ${meta('Data Digitalização', '15/03/2026')}
              ${meta('Local Digitalização', 'Brasília-DF')}
              ${meta('Responsável', 'caio.santos@enterprisegov.gov.br')}
              ${meta('Data Produção', '15/03/2026')}
              ${meta('Local Produção', 'Brasília-DF')}
              ${meta('Observação', 'Sem observações')}
            </div>
          </div>
        </div>
      </div>
    `;
  },

  // ── Arquivos ──────────────────────────────────────────────────
  arquivos() {
    renderArquivosGrid(1);
  },

  // ── Analytics ─────────────────────────────────────────────────
  analytics() {
    setTimeout(() => initAnalyticsCharts(), 50);
  },

  // ── Logs ──────────────────────────────────────────────────────
  logs() {
    State.logFilter = 'ALL';
    renderLogsTable(1, 'ALL');
  },

  // ── Search ────────────────────────────────────────────────────
  search(q = '') {
    const el = document.getElementById('searchResults');
    const inputEl = document.getElementById('searchPageInput');
    if (inputEl) { inputEl.value = q; }
    if (!el) return;

    if (!q.trim()) {
      el.innerHTML = `<div class="empty-state"><div class="empty-state-icon">🔍</div><div class="empty-state-title">Digite algo para buscar</div><div class="empty-state-desc">Busque por SOS ID, CB, CPF, cliente, cidade, departamento e muito mais.</div></div>`;
      return;
    }

    const ql = q.toLowerCase();
    const matchDocs = MOCK.documentos.filter(d =>
      d.id.toLowerCase().includes(ql) || d.cliente.includes(ql) ||
      d.cpf.includes(ql) || d.depto.toLowerCase().includes(ql) ||
      d.cidade.toLowerCase().includes(ql) || d.status.toLowerCase().includes(ql)
    );
    const matchCaixas = MOCK.caixas.filter(c => c.id.toLowerCase().includes(ql));
    const matchArquivos = MOCK.arquivos.filter(a => a.nome.toLowerCase().includes(ql) || a.tipo.toLowerCase().includes(ql));

    function hl(text) {
      return String(text).replace(new RegExp(`(${q})`, 'gi'), '<mark class="search-highlight">$1</mark>');
    }

    let html = '';

    if (matchDocs.length) {
      html += `<div class="search-results-section">
        <div class="search-section-title">${svgIcon('file-text',14)} Documentos <span class="badge badge-blue">${matchDocs.length}</span></div>
        ${matchDocs.map(d => `
          <div class="search-result-card" onclick="Router.navigate('documentos',{id:'${d.id}'})">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:4px">
              <span class="table-code">${hl(d.id)}</span>
              ${Fmt.statusBadge(d.status)}
            </div>
            <div style="font-size:12px;color:var(--text-secondary)">${hl(d.depto)} · ${hl(d.cidade)} · CPF: ${hl(d.cpf)}</div>
          </div>`).join('')}
      </div>`;
    }

    if (matchCaixas.length) {
      html += `<div class="search-results-section">
        <div class="search-section-title">${svgIcon('box',14)} Caixas <span class="badge badge-blue">${matchCaixas.length}</span></div>
        ${matchCaixas.map(c => `
          <div class="search-result-card" onclick="Router.navigate('caixas',{id:'${c.id}'})">
            <div class="table-code">${hl(c.id)}</div>
            <div style="font-size:12px;color:var(--text-secondary)">${c.docs} documentos · ${c.pdfs} PDFs · ${Fmt.num(c.paginas)} páginas</div>
          </div>`).join('')}
      </div>`;
    }

    if (matchArquivos.length) {
      html += `<div class="search-results-section">
        <div class="search-section-title">${svgIcon('folder',14)} Arquivos <span class="badge badge-blue">${matchArquivos.length}</span></div>
        ${matchArquivos.map(a => `
          <div class="search-result-card">
            <div style="display:flex;align-items:center;gap:8px">
              <span>${a.tipo === 'PDF' ? '📄' : '🖼️'}</span>
              <span style="font-weight:500">${hl(a.nome)}</span>
              <span class="badge ${a.tipo === 'PDF' ? 'badge-error' : 'badge-info'}">${a.tipo}</span>
            </div>
            <div style="font-size:12px;color:var(--text-secondary)">${a.tamanho} · ${a.data}</div>
          </div>`).join('')}
      </div>`;
    }

    if (!matchDocs.length && !matchCaixas.length && !matchArquivos.length) {
      html = `<div class="empty-state"><div class="empty-state-icon">😶</div><div class="empty-state-title">Sem resultados para "${q}"</div><div class="empty-state-desc">Tente buscar por SOS ID, CB, CPF, nome, cidade ou departamento.</div></div>`;
    }

    el.innerHTML = html;
    document.getElementById('searchCountBadge').textContent =
      matchDocs.length + matchCaixas.length + matchArquivos.length + ' resultados';
  },

  // ── AI ────────────────────────────────────────────────────────
  ai() {
    if (State.chatMessages.length === 0) {
      addAIMessage('Olá! Sou o assistente de inteligência da SOSdocs. Posso ajudá-lo a analisar os dados documentais de forma consultiva. Pergunta-me sobre documentos, caixas, estatísticas ou inconsistências. Meu acesso é **somente leitura**.');
    }
  }
};

// ── Table Renderers ────────────────────────────────────────────────
function renderCaixasTable(page) {
  const query = (document.getElementById('caixasSearch')?.value || '').toLowerCase();
  const filtered = MOCK.caixas.filter(c =>
    !query || c.id.toLowerCase().includes(query)
  );
  const pg = paginateTable('caixasTable', filtered, page);

  const tbody = document.getElementById('caixasTbody');
  if (tbody) {
    tbody.innerHTML = pg.slice.map(c => `
      <tr onclick="Router.navigate('caixas',{id:'${c.id}'})" title="Ver detalhes da caixa">
        <td><span class="table-code">${c.id}</span></td>
        <td><strong>${c.docs}</strong></td>
        <td>${c.pdfs}</td>
        <td>${Fmt.num(c.paginas)}</td>
        <td>${c.clientes}</td>
        <td>${Fmt.statusBadge(c.status)}</td>
        <td>
          <button class="btn btn-ghost btn-sm" onclick="event.stopPropagation();Router.navigate('caixas',{id:'${c.id}'})">${svgIcon('eye',14)}</button>
        </td>
      </tr>`).join('');
  }

  const pgEl = document.getElementById('caixasPagination');
  if (pgEl) pgEl.innerHTML = renderPagination('caixasTable', pg);
}

function renderDocumentosTable(page) {
  const query = (document.getElementById('docsSearch')?.value || '').toLowerCase();
  const statusF = document.getElementById('docsStatusFilter')?.value || '';
  const deptF = document.getElementById('docsDeptFilter')?.value || '';
  const cityF = document.getElementById('docsCityFilter')?.value || '';

  // Populate filter dropdowns dynamically from data
  const deptSet = new Set();
  const citySet = new Set();
  MOCK.documentos.forEach(d => {
    if (d.depto) deptSet.add(d.depto);
    if (d.cidade) citySet.add(d.cidade);
  });
  const deptSel = document.getElementById('docsDeptFilter');
  const citySel = document.getElementById('docsCityFilter');
  if (deptSel && deptSel.options.length <= 1) {
    Array.from(deptSet).sort().forEach(d => {
      const opt = document.createElement('option');
      opt.value = d; opt.textContent = d;
      deptSel.appendChild(opt);
    });
  }
  if (citySel && citySel.options.length <= 1) {
    Array.from(citySet).sort().forEach(c => {
      const opt = document.createElement('option');
      opt.value = c; opt.textContent = c;
      citySel.appendChild(opt);
    });
  }

  let filtered = MOCK.documentos.filter(d => {
    const matchQ = !query || d.id.toLowerCase().includes(query) ||
      d.cliente.toLowerCase().includes(query) || d.cpf.toLowerCase().includes(query) ||
      d.depto.toLowerCase().includes(query) || d.cidade.toLowerCase().includes(query);
    const matchS = !statusF || d.status === statusF;
    const matchD = !deptF || d.depto === deptF;
    const matchC = !cityF || d.cidade === cityF;
    return matchQ && matchS && matchD && matchC;
  });
  const pg = paginateTable('docsTable', filtered, page);

  const tbody = document.getElementById('docsTbody');
  if (tbody) {
    tbody.innerHTML = pg.slice.map(d => `
      <tr>
        <td><span class="table-code">${d.id}</span></td>
        <td>${d.cliente}</td>
        <td>${Fmt.statusBadge(d.status)}</td>
        <td>${d.depto}</td>
        <td>${d.tipo}</td>
        <td>${Fmt.etapaBadge(d.etapa)}</td>
        <td></td>
      </tr>`).join('');
  }

  const pgEl = document.getElementById('docsPagination');
  if (pgEl) pgEl.innerHTML = renderPagination('docsTable', pg);
}

function renderLogsTable(page, level = 'ALL') {
  State.logFilter = level;
  const filtered = level === 'ALL' ? MOCK.logs : MOCK.logs.filter(l => l.level === level);
  const pg = paginateTable('logsTable', filtered, page);

  const tbody = document.getElementById('logsTbody');
  if (tbody) {
    tbody.innerHTML = pg.slice.map(l => `
      <tr class="log-row-${l.level.toLowerCase()}">
        <td><span style="font-family:var(--font-mono);font-size:11px;color:var(--text-tertiary)">${l.ts}</span></td>
        <td>${Fmt.levelBadge(l.level)}</td>
        <td><span class="badge badge-neutral">${l.cat}</span></td>
        <td style="font-size:13px">${l.msg}</td>
        <td style="font-size:12px;color:var(--text-tertiary)">${l.comp}</td>
        <td style="font-size:12px;color:var(--text-tertiary)">${l.usuario}</td>
      </tr>`).join('');
  }

  // Update filter buttons
  ['ALL','INFO','WARNING','ERROR','CRITICAL'].forEach(lv => {
    const btn = document.getElementById(`logFilter${lv}`);
    if (btn) {
      btn.className = `btn btn-sm ${State.logFilter === lv ? 'btn-primary' : 'btn-secondary'}`;
    }
  });

  const pgEl = document.getElementById('logsPagination');
  if (pgEl) pgEl.innerHTML = renderPagination('logsTable', pg);
}

function renderArquivosGrid(page) {
  const query = (document.getElementById('arquivosSearch')?.value || '').toLowerCase();
  const typeF = document.getElementById('arquivosTypeFilter')?.value || '';
  const docF = (document.getElementById('arquivosDocFilter')?.value || '').toLowerCase();
  let filtered = MOCK.arquivos.filter(a => {
    const matchQ = !query || a.nome.toLowerCase().includes(query);
    const matchT = !typeF || a.tipo === typeF;
    const matchD = !docF || (a.doc && a.doc.toLowerCase().includes(docF));
    return matchQ && matchT && matchD;
  });

  const perPage = 12;
  const start = (page - 1) * perPage;
  const slice = filtered.slice(start, start + perPage);
  const total = filtered.length;
  const totalPages = Math.ceil(total / perPage);

  const grid = document.getElementById('arquivosGrid');
  if (grid) {
    grid.innerHTML = slice.length
      ? slice.map(a => renderFileCard(a, true)).join('')
      : `<div class="empty-state" style="grid-column:1/-1"><div class="empty-state-icon">📁</div><div class="empty-state-title">Nenhum arquivo encontrado</div></div>`;
  }

  const pgEl = document.getElementById('arquivosPagination');
  if (pgEl) pgEl.innerHTML = renderPagination('arquivosGrid',
    { total, page, totalPages, start, slice });
}

// ── Helpers ───────────────────────────────────────────────────────
function renderFileCard(a, clickable = false) {
  const isPdf = a.tipo === 'PDF';
  const isImg = a.tipo === 'IMG' || (a.mimeType && (a.mimeType.includes('image') || a.mimeType.includes('jpeg') || a.mimeType.includes('png')));
  const icon = isPdf
    ? `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#ef4444" stroke-width="1.5"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>`
    : `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#0065ff" stroke-width="1.5"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>`;

  const thumbContent = (clickable && a.original && a.original.webViewLink && isImg)
    ? `<img src="/api/drive-file/${a.id}" alt="${a.nome}" class="file-thumb-img" loading="lazy" onerror="this.parentElement.innerHTML='${icon.replace(/'/g, "\\'")}'" />`
    : icon;

  return `
    <div class="file-card ${clickable ? 'clickable' : ''}" onclick="${clickable ? `openFileModal('${a.id}')` : ''}">
      <div class="file-thumb">${thumbContent}</div>
      <span class="file-type-badge file-type-${isPdf ? 'pdf' : 'img'}">${a.tipo}</span>
      <div class="file-info">
        <div class="file-name" title="${a.nome}">${a.nome}</div>
        <div class="file-meta">${a.tamanho || 'Drive'} · ${a.data || ''}</div>
        ${a.doc ? `<div class="file-doc-link" title="Documento: ${a.doc}">${a.doc}</div>` : ''}
      </div>
    </div>`;
}

function renderTimeline(events) {
  return `<div class="timeline">${events.map(e => `
    <div class="timeline-item">
      <div class="timeline-dot ${e.color}">${e.stage}</div>
      <div class="timeline-content">
        <div class="timeline-header">
          <span class="timeline-stage">${e.stage} — ${e.status}</span>
          <span class="timeline-time">${e.time}</span>
        </div>
        <div class="timeline-detail">${e.detail}</div>
      </div>
    </div>`).join('')}
  </div>`;
}

function meta(label, value, mono = false) {
  return `<div class="metadata-item">
    <div class="metadata-label">${label}</div>
    <div class="metadata-value ${mono ? 'mono' : ''}">${value || '—'}</div>
  </div>`;
}

function switchTab(tabGroupId, panelId, btn) {
  const group = document.getElementById(tabGroupId);
  if (!group) return;
  group.querySelectorAll('.detail-tab').forEach(t => t.classList.remove('active'));
  btn.classList.add('active');

  // Find all panels (siblings of tab group up one level)
  document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
  document.getElementById(panelId)?.classList.add('active');
}

// ── File Modal ────────────────────────────────────────────────────
function openFileModal(id) {
  const file = MOCK.arquivos.find(a => a.id === id);
  if (!file) return;
  document.getElementById('fileModalTitle').textContent = file.nome;
  
  const isPdf = file.tipo === 'PDF' || (file.mimeType && file.mimeType.includes('pdf'));
  const driveUrl = file.original?.webViewLink || `/api/drive-file/${file.id}`;
  const downloadUrl = `/api/drive-file/${file.id}?download=true`;
  
  let mediaHtml = '';
  if (isPdf) {
    mediaHtml = `
      <div class="file-viewer-container pdf-viewer">
        <iframe src="${driveUrl}" width="100%" height="500px" style="border:none;border-radius:var(--radius-md)" allow="autoplay" title="PDF Viewer"></iframe>
      </div>`;
  } else {
    mediaHtml = `
      <div class="file-viewer-container img-viewer" id="imgViewerContainer">
        <div class="img-viewer-toolbar">
          <button class="btn btn-ghost btn-sm" onclick="zoomImage(-10)" title="Zoom out">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="8" y1="11" x2="14" y2="11"/></svg>
          </button>
          <span id="imgZoomLevel" class="img-zoom-label">100%</span>
          <button class="btn btn-ghost btn-sm" onclick="zoomImage(10)" title="Zoom in">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="11" y1="8" x2="11" y2="14"/><line x1="8" y1="11" x2="14" y2="11"/></svg>
          </button>
          <button class="btn btn-ghost btn-sm" onclick="resetZoom()" title="Resetar zoom">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>
          </button>
          <a href="${driveUrl}" target="_blank" class="btn btn-ghost btn-sm" title="Abrir no Drive">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
          </a>
        </div>
        <div class="img-viewer-scroll">
          <img id="fileModalImage" src="${driveUrl}" alt="${file.nome}"
            style="max-width:100%;max-height:500px;border-radius:var(--radius-md);object-fit:contain;cursor:zoom-in;transition:transform 0.2s"
            onclick="toggleZoomFit(this)"
            onerror="this.parentElement.innerHTML='<div class=\\'empty-state\\'><div class=\\'empty-state-icon\\'>🖼️</div><div class=\\'empty-state-title\\'>Imagem não disponível</div><div class=\\'empty-state-desc\\'>O arquivo pode estar inacessível ou em formato não suportado.</div></div>'" />
        </div>
      </div>`;
  }
  
  document.getElementById('fileModalBody').innerHTML = `
    <div style="text-align:center;padding:10px 0;background:var(--bg-primary);border-radius:var(--radius-md)">
      ${mediaHtml}
    </div>
    <div style="margin-top:16px">
      <div class="metadata-grid" style="grid-template-columns:repeat(2,1fr)">
        ${meta('Nome', file.nome)}
        ${meta('Tipo', file.tipo)}
        ${meta('Tamanho', file.tamanho || 'Drive')}
        ${meta('Data', file.data || '–')}
        ${meta('Documento', file.doc, true)}
        ${meta('MIME Type', file.mimeType || file.original?.mimeType || '–')}
      </div>
    </div>`;

  const footer = document.querySelector('#fileModal .modal-footer');
  if (footer) {
     footer.innerHTML = `
      <button class="btn btn-secondary" onclick="closeModal('fileModal')">Fechar</button>
      <a href="${driveUrl}" target="_blank" class="btn btn-secondary" style="text-decoration:none">
        <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
        Abrir no Drive
      </a>
      <a href="${downloadUrl}" target="_blank" class="btn btn-primary" style="text-decoration:none" onclick="toast('Download iniciado','success')">
        <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
        Download
      </a>`;
  }

  openModal('fileModal');
}

// Image zoom state
let _imgZoom = 100;
function zoomImage(delta) {
  _imgZoom = Math.max(25, Math.min(300, _imgZoom + delta));
  applyZoom();
}
function resetZoom() {
  _imgZoom = 100;
  applyZoom();
}
function applyZoom() {
  const img = document.getElementById('fileModalImage');
  const label = document.getElementById('imgZoomLevel');
  if (img) img.style.transform = `scale(${_imgZoom / 100})`;
  if (label) label.textContent = `${_imgZoom}%`;
}
function toggleZoomFit(img) {
  if (_imgZoom !== 100) {
    _imgZoom = 100;
  } else {
    _imgZoom = 150;
  }
  applyZoom();
}

function openModal(id) {
  document.getElementById(id)?.classList.add('open');
}
function closeModal(id) {
  document.getElementById(id)?.classList.remove('open');
}

// ── AI Chat ────────────────────────────────────────────────────────
const AI_RESPONSES = {
  default: [
    `Com base nos dados disponíveis, identifico **${Fmt.num(MOCK.kpis.totalDocumentos)} documentos** distribuídos em **${Fmt.num(MOCK.kpis.totalCaixas)} caixas** e **${Fmt.num(MOCK.kpis.totalClientes)} clientes**. A confiança média da IA é de **${Fmt.pct(MOCK.kpis.confiancaMediaIA)}**.`,
    `Analisando os dados: o departamento **Jurídico** possui o maior volume (1.823 documentos), seguido de **Financeiro** (1.540). A maioria dos documentos (80.6%) está no estágio E6 — Arquivo.`,
    `Identifico **${MOCK.kpis.documentosNaoArquivados} documentos não arquivados**, sendo ${MOCK.kpis.errosHoje} com erro hoje. Recomendo verificar os logs do componente DriveService para os arquivos com falha de indexação.`,
    `Os documentos estão concentrados principalmente em **Brasília** (35.8%) e **São Paulo** (23.5%). O crescimento ano a ano mostra tendência de alta, com pico projetado para 2025.`,
  ]
};
let aiRespIndex = 0;

function addAIMessage(text) {
  State.chatMessages.push({ role: 'ai', text });
  renderChat();
}

function sendAIMessage() {
  const ta = document.getElementById('aiInput');
  const msg = ta?.value.trim();
  if (!msg) return;
  ta.value = '';
  State.chatMessages.push({ role: 'user', text: msg });
  renderChat();
  
  toast('Analisando pergunta...', 'info');
  fetch(`/api/ai/query?question=${encodeURIComponent(msg)}`, { 
    method: 'GET'
  })
    .then(res => res.json())
    .then(res => {
       if (res.error) {
          addAIMessage('Erro: ' + res.message);
       } else {
          addAIMessage(res.answer);
       }
    })
    .catch(err => addAIMessage('Falha na comunicação: ' + err.message));
}

function sendSuggestion(text) {
  const ta = document.getElementById('aiInput');
  if (ta) ta.value = text;
  sendAIMessage();
}

function renderChat() {
  const el = document.getElementById('chatMessages');
  if (!el) return;
  el.innerHTML = State.chatMessages.map(m => `
    <div class="chat-message ${m.role}">
      <div class="chat-avatar ${m.role === 'ai' ? 'ai-msg' : 'user-msg'}">${m.role === 'ai' ? '🤖' : 'U'}</div>
      <div class="chat-bubble">${m.text.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')}</div>
    </div>`).join('');
  el.scrollTop = el.scrollHeight;
}

// ── SVG Icons ─────────────────────────────────────────────────────
function svgIcon(name, size = 18) {
  const icons = {
    'home':          '<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
    'box':           '<path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/>',
    'file-text':     '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/>',
    'folder':        '<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>',
    'file':          '<path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><polyline points="13 2 13 9 20 9"/>',
    'layers':        '<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>',
    'users':         '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    'cpu':           '<rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/><line x1="9" y1="1" x2="9" y2="4"/><line x1="15" y1="1" x2="15" y2="4"/><line x1="9" y1="20" x2="9" y2="23"/><line x1="15" y1="20" x2="15" y2="23"/><line x1="20" y1="9" x2="23" y2="9"/><line x1="20" y1="14" x2="23" y2="14"/><line x1="1" y1="9" x2="4" y2="9"/><line x1="1" y1="14" x2="4" y2="14"/>',
    'archive':       '<polyline points="21 8 21 21 3 21 3 8"/><rect x="1" y="3" width="22" height="5"/><line x1="10" y1="12" x2="14" y2="12"/>',
    'clock':         '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
    'alert-triangle':'<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
    'activity':      '<polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>',
    'refresh-cw':    '<polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>',
    'bar-chart-2':   '<line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>',
    'pie-chart':     '<path d="M21.21 15.89A10 10 0 1 1 8 2.83"/><path d="M22 12A10 10 0 0 0 12 2v10z"/>',
    'search':        '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
    'terminal':      '<polyline points="4 17 10 11 4 5"/><line x1="12" y1="19" x2="20" y2="19"/>',
    'sun':           '<circle cx="12" cy="12" r="4"/><line x1="12" y1="2" x2="12" y2="6"/><line x1="12" y1="18" x2="12" y2="22"/><line x1="4.93" y1="4.93" x2="7.76" y2="7.76"/><line x1="16.24" y1="16.24" x2="19.07" y2="19.07"/><line x1="2" y1="12" x2="6" y2="12"/><line x1="18" y1="12" x2="22" y2="12"/><line x1="4.93" y1="19.07" x2="7.76" y2="16.24"/><line x1="16.24" y1="7.76" x2="19.07" y2="4.93"/>',
    'moon':          '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
    'menu':          '<line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/>',
    'chevron-left':  '<polyline points="15 18 9 12 15 6"/>',
    'chevron-right': '<polyline points="9 18 15 12 9 6"/>',
    'eye':           '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>',
    'download':      '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
    'info':          '<circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>',
    'link':          '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
    'x':             '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
    'send':          '<line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/>',
    'zap':           '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>',
    'settings':      '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
  };
  const path = icons[name] || icons['file'];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`;
}

// ── Init ───────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  // Apply saved theme
  Theme.apply(State.theme);

  // Nav clicks
  document.querySelectorAll('[data-page]').forEach(el => {
    el.addEventListener('click', () => {
      Router.navigate(el.dataset.page);
    });
  });

  // Header search
  const headerSearch = document.getElementById('headerSearch');
  if (headerSearch) {
    let debounce;
    headerSearch.addEventListener('input', e => {
      clearTimeout(debounce);
      debounce = setTimeout(() => {
        if (e.target.value.trim().length > 1) {
          State.searchQuery = e.target.value.trim();
          Router.navigate('search', { q: State.searchQuery });
        }
      }, 350);
    });
    headerSearch.addEventListener('keydown', e => {
      if (e.key === 'Enter' && e.target.value.trim()) {
        State.searchQuery = e.target.value.trim();
        Router.navigate('search', { q: State.searchQuery });
      }
    });
  }

  // AI input enter
  document.getElementById('aiInput')?.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendAIMessage(); }
  });

  // Modal overlay close
  document.querySelectorAll('.modal-overlay').forEach(el => {
    el.addEventListener('click', e => {
      if (e.target === el) el.classList.remove('open');
    });
  });

  // Garantir que a estrutura inicial exista sempre para evitar travamento da UI
  const emptyMock = {
    kpis: { totalCaixas:0, totalDocumentos:0, totalArquivos:0, totalPDFs:0, totalPaginas:0, totalClientes:0, confiancaMediaIA:0, documentosArquivados:0, documentosNaoArquivados:0, execucoesHoje:0, errosHoje:0, ultimaSincronizacao:'-' },
    documentos: [], caixas: [], arquivos: [], logs: [],
    documentosPorDepartamento: { labels: [], data: [] },
    documentosPorCidade: { labels: [], data: [] },
    documentosPorStatus: { labels: [], data: [] },
    documentosPorAno: { labels: [], data: [] },
    documentosPorEtapa: { labels: [], data: [] },
    clientesVolume: { labels: [], data: [] }
  };

  // Data Load Function
  window.loadDashboardData = function(source = 'sheet') {
    toast(source === 'sheet' ? 'Carregando dados da Planilha...' : 'Aplicando validação da IA...', 'info');
    fetch(`/api/dashboard?source=${source}`)
      .then(res => {
        if (!res.ok) throw new Error('Falha na resposta do servidor');
        return res.json();
      })
      .then(data => {
        if (data && data.arquivos) {
          data.arquivos = data.arquivos.map(a => ({
            id: a.id,
            nome: a.name,
            tipo: (a.mimeType && a.mimeType.includes('pdf')) ? 'PDF' : 'IMG',
            tamanho: a.size ? `${(a.size / 1024).toFixed(0)} KB` : 'Drive',
            data: data.kpis ? data.kpis.ultimaSincronizacao : '-',
            doc: a.docId,
            mimeType: a.mimeType,
            original: a
          }));
        }
        window.MOCK = data || emptyMock; 
        
        const syncEl = document.getElementById('lastSyncTime');
        if (syncEl && window.MOCK.kpis) syncEl.textContent = window.MOCK.kpis.ultimaSincronizacao || 'Atualizado';
        
        Pages.init(State.currentPage);
        
        if (data && data.kpis && data.kpis.totalDocumentos > 0) {
          toast('Dados carregados com sucesso', 'success');
        } else {
          toast('Dashboard vazio. Clique em Sincronizar.', 'warning');
        }
      })
      .catch(err => {
        console.error(err);
        window.MOCK = emptyMock;
        toast('Erro ao conectar com servidor: ' + err.message, 'error');
        Pages.init(State.currentPage);
      });
  };

  // Initial Load
  window.loadDashboardData(State.dataSource);
});

// ── Start Sync ───────────────────────────────────────────────────────
window.startSync = function() {
  toast('Sincronização iniciada. Isso pode levar alguns instantes...', 'info');
  fetch('/api/sync', { method: 'POST' })
    .then(res => res.json())
    .then(res => {
      if (res.status === 'success') {
        toast('Sincronização concluída com sucesso!', 'success');
        setTimeout(() => location.reload(), 1500);
      } else {
        toast('Erro na sincronização: ' + res.message, 'error');
      }
    })
    .catch(err => {
      toast('Falha ao acionar sincronização: ' + err.message, 'error');
    });
};
