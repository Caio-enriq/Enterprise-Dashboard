/* ================================================================
   SOSdocs EnterpriseGov Document Intelligence Platform
   Mock Data & Charts — charts.js
   ================================================================ */

// ── Mock Data (Fallback / Initial State) ──────────────────────────────────────────────────────
window.MOCK = {
  kpis: {
    totalCaixas: 0,
    totalDocumentos: 0,
    totalArquivos: 0,
    totalPDFs: 0,
    totalPaginas: 0,
    totalClientes: 0,
    confiancaMediaIA: 0,
    documentosArquivados: 0,
    documentosNaoArquivados: 0,
    execucoesHoje: 0,
    errosHoje: 0,
    ultimaSincronizacao: '-'
  },

  documentosPorDepartamento: {
    labels: ['Jurídico', 'Financeiro', 'RH', 'Operações', 'TI', 'Compliance', 'Comercial'],
    data:   [1823, 1540, 1204, 986, 742, 638, 501]
  },

  documentosPorCidade: {
    labels: ['Brasília', 'São Paulo', 'Rio de Janeiro', 'Belo Horizonte', 'Curitiba', 'Outras'],
    data:   [3200, 2100, 1450, 980, 640, 564]
  },

  documentosPorStatus: {
    labels: ['Arquivado', 'Em Processamento', 'Pendente', 'Com Erro', 'Cancelado'],
    data:   [7201, 824, 621, 188, 100]
  },

  documentosPorAno: {
    labels: ['2020', '2021', '2022', '2023', '2024', '2025', '2026'],
    data:   [420, 780, 1100, 1560, 1980, 2240, 854]
  },

  documentosPorEtapa: {
    labels: ['E1 - Recebimento', 'E2 - Validação', 'E3 - Digitalização', 'E4 - Indexação', 'E5 - Revisão', 'E6 - Arquivo'],
    data:   [312, 248, 897, 1204, 645, 5628]
  },

  clientesVolume: {
    labels: ['CLI-0001247', 'CLI-0004823', 'CLI-0002190', 'CLI-0008741', 'CLI-0003356', 'CLI-0005902'],
    data:   [248, 193, 157, 134, 122, 108]
  },

  caixasVolume: {
    labels: ['CB00020G20025962SOS', 'CB00019G20045821SOS', 'CB00021G20011234SOS', 'CB00018G20067890SOS', 'CB00022G20098765SOS'],
    data:   [87, 72, 65, 58, 51]
  },

  caixas: [
    { id: 'CB00020G20025962SOS', docs: 42, pdfs: 187, paginas: 2840, clientes: 12, status: 'Ativo' },
    { id: 'CB00019G20045821SOS', docs: 37, pdfs: 152, paginas: 2310, clientes: 9,  status: 'Ativo' },
    { id: 'CB00021G20011234SOS', docs: 31, pdfs: 124, paginas: 1890, clientes: 8,  status: 'Ativo' },
    { id: 'CB00018G20067890SOS', docs: 28, pdfs: 98,  paginas: 1540, clientes: 6,  status: 'Ativo' },
    { id: 'CB00022G20098765SOS', docs: 24, pdfs: 87,  paginas: 1280, clientes: 5,  status: 'Ativo' },
    { id: 'CB00017G20034567SOS', docs: 19, pdfs: 64,  paginas: 980,  clientes: 4,  status: 'Ativo' },
    { id: 'CB00023G20056789SOS', docs: 16, pdfs: 52,  paginas: 820,  clientes: 3,  status: 'Inativo' },
    { id: 'CB00016G20078901SOS', docs: 14, pdfs: 48,  paginas: 740,  clientes: 4,  status: 'Ativo' },
    { id: 'CB00024G20090123SOS', docs: 11, pdfs: 38,  paginas: 620,  clientes: 3,  status: 'Ativo' },
    { id: 'CB00015G20012345SOS', docs: 9,  pdfs: 31,  paginas: 480,  clientes: 2,  status: 'Inativo' },
  ],

  documentos: [
    { id: 'DC00020G20128677SOS', cliente: '0102147-8', status: 'Arquivado',       depto: 'Jurídico',   tipo: 'Contrato',   etapa: 'E6', cpf: '123.456.789-00', cidade: 'Brasília' },
    { id: 'DC00019G20198234SOS', cliente: '0205831-2', status: 'Em Processamento', depto: 'Financeiro', tipo: 'Nota Fiscal', etapa: 'E4', cpf: '234.567.890-11', cidade: 'São Paulo' },
    { id: 'DC00021G20087432SOS', cliente: '0304562-5', status: 'Pendente',         depto: 'RH',         tipo: 'Prontuário',  etapa: 'E2', cpf: '345.678.901-22', cidade: 'Belo Horizonte' },
    { id: 'DC00018G20345678SOS', cliente: '0401234-9', status: 'Arquivado',        depto: 'Operações',  tipo: 'Relatório',   etapa: 'E6', cpf: '456.789.012-33', cidade: 'Curitiba' },
    { id: 'DC00022G20456789SOS', cliente: '0502345-1', status: 'Com Erro',         depto: 'TI',         tipo: 'Manual',      etapa: 'E3', cpf: '567.890.123-44', cidade: 'Rio de Janeiro' },
    { id: 'DC00017G20567890SOS', cliente: '0603456-3', status: 'Arquivado',        depto: 'Compliance', tipo: 'Auditoria',   etapa: 'E6', cpf: '678.901.234-55', cidade: 'Brasília' },
    { id: 'DC00023G20678901SOS', cliente: '0704567-7', status: 'Em Processamento', depto: 'Comercial',  tipo: 'Proposta',    etapa: 'E4', cpf: '789.012.345-66', cidade: 'São Paulo' },
    { id: 'DC00016G20789012SOS', cliente: '0805678-0', status: 'Arquivado',        depto: 'Jurídico',   tipo: 'Procuração',  etapa: 'E6', cpf: '890.123.456-77', cidade: 'Brasília' },
    { id: 'DC00024G20890123SOS', cliente: '0906789-4', status: 'Pendente',         depto: 'Financeiro', tipo: 'Balanço',     etapa: 'E2', cpf: '901.234.567-88', cidade: 'Rio de Janeiro' },
    { id: 'DC00015G20901234SOS', cliente: '1007890-6', status: 'Cancelado',        depto: 'RH',         tipo: 'Declaração',  etapa: 'E1', cpf: '012.345.678-99', cidade: 'Belo Horizonte' },
  ],

  logs: [
    { id: 'LOG-001', ts: '21/06/2026 23:14:02', level: 'INFO',     cat: 'Sync',    msg: 'Sincronização incremental concluída com sucesso', comp: 'SyncService', usuario: 'sistema' },
    { id: 'LOG-002', ts: '21/06/2026 23:10:14', level: 'WARNING',  cat: 'Cache',   msg: 'Cache L1 próximo do limite (89% utilizado)', comp: 'CacheService', usuario: 'sistema' },
    { id: 'LOG-003', ts: '21/06/2026 22:58:47', level: 'ERROR',    cat: 'Drive',   msg: 'Falha ao indexar pasta do documento DC00022G20456789SOS', comp: 'DriveService', usuario: 'sistema' },
    { id: 'LOG-004', ts: '21/06/2026 22:45:33', level: 'INFO',     cat: 'Auth',    msg: 'Usuário caio.santos@enterprisegov.gov.br autenticado', comp: 'AuthService', usuario: 'caio.santos' },
    { id: 'LOG-005', ts: '21/06/2026 22:30:21', level: 'INFO',     cat: 'Sync',    msg: '48 documentos processados no lote #127', comp: 'SyncService', usuario: 'sistema' },
    { id: 'LOG-006', ts: '21/06/2026 22:15:09', level: 'CRITICAL', cat: 'API',     msg: 'Quota da API Google Sheets excedida — aguardando reset', comp: 'SheetsService', usuario: 'sistema' },
    { id: 'LOG-007', ts: '21/06/2026 22:00:55', level: 'INFO',     cat: 'AI',      msg: 'Consulta IA processada: 94.3ms tempo de resposta', comp: 'AIService', usuario: 'ana.lima' },
    { id: 'LOG-008', ts: '21/06/2026 21:45:41', level: 'WARNING',  cat: 'Sync',    msg: 'Checkpoint recuperado após interrupção na linha 4821', comp: 'SyncService', usuario: 'sistema' },
    { id: 'LOG-009', ts: '21/06/2026 21:30:28', level: 'INFO',     cat: 'Dashboard', msg: 'Cache do dashboard atualizado com 12 KPIs', comp: 'DashboardController', usuario: 'sistema' },
    { id: 'LOG-010', ts: '21/06/2026 21:15:14', level: 'ERROR',    cat: 'Drive',   msg: 'Thumbnail não disponível para arquivo ID: 1xRz9q4W8', comp: 'DriveService', usuario: 'sistema' },
    { id: 'LOG-011', ts: '21/06/2026 21:00:01', level: 'INFO',     cat: 'Sync',    msg: 'Sincronização agendada iniciada (lote 100 linhas)', comp: 'SyncService', usuario: 'sistema' },
    { id: 'LOG-012', ts: '21/06/2026 20:45:48', level: 'INFO',     cat: 'Search',  msg: 'Busca global: "DC00020" — 1 resultado em 42ms', comp: 'SearchController', usuario: 'marcos.silva' },
  ],

  arquivos: [
    { id: 'ARQ-001', nome: '123.456.789-00_001.pdf', tipo: 'PDF', tamanho: '2.4 MB', doc: 'DC00020G20128677SOS', data: '15/03/2026' },
    { id: 'ARQ-002', nome: '123.456.789-00_002.jpg', tipo: 'IMG', tamanho: '840 KB', doc: 'DC00020G20128677SOS', data: '15/03/2026' },
    { id: 'ARQ-003', nome: '123.456.789-00_003.jpg', tipo: 'IMG', tamanho: '920 KB', doc: 'DC00020G20128677SOS', data: '15/03/2026' },
    { id: 'ARQ-004', nome: '234.567.890-11_001.pdf', tipo: 'PDF', tamanho: '1.8 MB', doc: 'DC00019G20198234SOS', data: '20/03/2026' },
    { id: 'ARQ-005', nome: '234.567.890-11_002.png', tipo: 'IMG', tamanho: '640 KB', doc: 'DC00019G20198234SOS', data: '20/03/2026' },
    { id: 'ARQ-006', nome: '345.678.901-22_001.pdf', tipo: 'PDF', tamanho: '3.1 MB', doc: 'DC00021G20087432SOS', data: '22/03/2026' },
    { id: 'ARQ-007', nome: '456.789.012-33_001.pdf', tipo: 'PDF', tamanho: '4.2 MB', doc: 'DC00018G20345678SOS', data: '18/03/2026' },
    { id: 'ARQ-008', nome: '567.890.123-44_001.jpg', tipo: 'IMG', tamanho: '1.1 MB', doc: 'DC00022G20456789SOS', data: '25/03/2026' },
    { id: 'ARQ-009', nome: '678.901.234-55_001.pdf', tipo: 'PDF', tamanho: '2.7 MB', doc: 'DC00017G20567890SOS', data: '12/03/2026' },
    { id: 'ARQ-010', nome: '789.012.345-66_001.pdf', tipo: 'PDF', tamanho: '1.5 MB', doc: 'DC00023G20678901SOS', data: '28/03/2026' },
    { id: 'ARQ-011', nome: '890.123.456-77_001.jpg', tipo: 'IMG', tamanho: '780 KB', doc: 'DC00016G20789012SOS', data: '10/03/2026' },
    { id: 'ARQ-012', nome: '890.123.456-77_002.pdf', tipo: 'PDF', tamanho: '2.2 MB', doc: 'DC00016G20789012SOS', data: '10/03/2026' },
  ]
};

// ── SOSdocs Chart Palette ──────────────────────────────────────────
const COLORS = {
  primary:  ['#0065ff','#9ac2ff','#dea511','#22c55e','#06b6d4','#f59e0b','#ef4444'],
  blue:     ['#0065ff','#2680ff','#4d9bff','#73b5ff','#9ac2ff','#b8d5ff','#d6e8ff'],
  gradient: (ctx, color1, color2) => {
    const g = ctx.createLinearGradient(0, 0, 0, ctx.canvas.height);
    g.addColorStop(0, color1);
    g.addColorStop(1, color2);
    return g;
  }
};

const CHART_DEFAULTS = {
  responsive: true,
  maintainAspectRatio: false,
  animation: {
    duration: 1200,
    easing: 'easeOutQuart',
  },
  plugins: {
    legend: {
      labels: {
        font: { family: 'Inter', size: 12 },
        color: '#64748b',
        boxWidth: 10,
        boxHeight: 10,
        borderRadius: 3
      }
    },
    tooltip: {
      backgroundColor: 'rgba(26, 34, 52, 0.85)',
      titleColor: '#f1f5f9',
      bodyColor: '#94a3b8',
      borderColor: 'rgba(255, 255, 255, 0.1)',
      borderWidth: 1,
      padding: 10,
      titleFont: { family: 'Inter', weight: '600', size: 12 },
      bodyFont: { family: 'Inter', size: 12 }
    }
  },
  scales: {
    x: {
      grid: { color: 'rgba(255,255,255,0.05)', drawBorder: false },
      ticks: { font: { family: 'Inter', size: 11 }, color: '#94a3b8' }
    },
    y: {
      grid: { color: 'rgba(255,255,255,0.05)', drawBorder: false },
      ticks: { font: { family: 'Inter', size: 11 }, color: '#94a3b8' }
    }
  }
};

// ── Chart Instances ────────────────────────────────────────────────
let charts = {};

function destroyChart(id) {
  if (charts[id]) { charts[id].destroy(); delete charts[id]; }
}

function initDashboardCharts() {
  // Bar – Documentos por Departamento
  destroyChart('deptBar');
  const deptCtx = document.getElementById('chartDept')?.getContext('2d');
  if (deptCtx) {
    charts.deptBar = new Chart(deptCtx, {
      type: 'bar',
      data: {
        labels: MOCK.documentosPorDepartamento.labels,
        datasets: [{
          label: 'Documentos',
          data: MOCK.documentosPorDepartamento.data,
          backgroundColor: MOCK.documentosPorDepartamento.data.map((_, i) =>
            i === 0 ? '#0065ff' : `rgba(0,101,255,${0.85 - i * 0.1})`
          ),
          borderRadius: 6,
          borderSkipped: false,
        }]
      },
      options: {
        ...CHART_DEFAULTS,
        plugins: { ...CHART_DEFAULTS.plugins, legend: { display: false } },
        scales: {
          x: { ...CHART_DEFAULTS.scales.x, grid: { display: false } },
          y: { ...CHART_DEFAULTS.scales.y }
        }
      }
    });
  }

  // Doughnut – Documentos por Status
  destroyChart('statusDonut');
  const statusCtx = document.getElementById('chartStatus')?.getContext('2d');
  if (statusCtx) {
    charts.statusDonut = new Chart(statusCtx, {
      type: 'doughnut',
      data: {
        labels: MOCK.documentosPorStatus.labels,
        datasets: [{
          data: MOCK.documentosPorStatus.data,
          backgroundColor: ['#22c55e','#0065ff','#f59e0b','#ef4444','#94a3b8'],
          borderWidth: 2,
          borderColor: getComputedStyle(document.body).getPropertyValue('--bg-card') || '#ffffff',
          hoverOffset: 6
        }]
      },
      options: {
        ...CHART_DEFAULTS,
        cutout: '68%',
        scales: {},
        plugins: {
          ...CHART_DEFAULTS.plugins,
          legend: {
            position: 'right',
            labels: { font: { family: 'Inter', size: 11 }, color: '#64748b', boxWidth: 10, padding: 12 }
          }
        }
      }
    });
  }

  // Pie – Documentos por Cidade
  destroyChart('cidadePie');
  const cidadeCtx = document.getElementById('chartCidade')?.getContext('2d');
  if (cidadeCtx) {
    charts.cidadePie = new Chart(cidadeCtx, {
      type: 'pie',
      data: {
        labels: MOCK.documentosPorCidade.labels,
        datasets: [{
          data: MOCK.documentosPorCidade.data,
          backgroundColor: COLORS.primary,
          borderWidth: 2,
          borderColor: '#ffffff',
          hoverOffset: 6
        }]
      },
      options: {
        ...CHART_DEFAULTS,
        scales: {},
        plugins: {
          ...CHART_DEFAULTS.plugins,
          legend: {
            position: 'right',
            labels: { font: { family: 'Inter', size: 11 }, color: '#64748b', boxWidth: 10, padding: 10 }
          }
        }
      }
    });
  }

  // Line – Documentos por Ano
  destroyChart('anoLine');
  const anoCtx = document.getElementById('chartAno')?.getContext('2d');
  if (anoCtx) {
    const grad = anoCtx.createLinearGradient(0, 0, 0, 240);
    grad.addColorStop(0, 'rgba(0,101,255,0.2)');
    grad.addColorStop(1, 'rgba(0,101,255,0)');
    charts.anoLine = new Chart(anoCtx, {
      type: 'line',
      data: {
        labels: MOCK.documentosPorAno.labels,
        datasets: [{
          label: 'Documentos',
          data: MOCK.documentosPorAno.data,
          borderColor: '#0065ff',
          backgroundColor: grad,
          fill: true,
          tension: 0.4,
          pointBackgroundColor: '#0065ff',
          pointRadius: 4,
          pointHoverRadius: 7
        }]
      },
      options: {
        ...CHART_DEFAULTS,
        plugins: { ...CHART_DEFAULTS.plugins, legend: { display: false } }
      }
    });
  }
}

function initAnalyticsCharts() {
  // Bar – por Etapa
  destroyChart('etapaBar');
  const etapaCtx = document.getElementById('chartEtapa')?.getContext('2d');
  if (etapaCtx) {
    charts.etapaBar = new Chart(etapaCtx, {
      type: 'bar',
      data: {
        labels: MOCK.documentosPorEtapa.labels,
        datasets: [{
          label: 'Documentos',
          data: MOCK.documentosPorEtapa.data,
          backgroundColor: COLORS.blue,
          borderRadius: 6,
          borderSkipped: false,
        }]
      },
      options: {
        ...CHART_DEFAULTS,
        plugins: { ...CHART_DEFAULTS.plugins, legend: { display: false } },
        scales: {
          x: { ...CHART_DEFAULTS.scales.x, grid: { display: false } },
          y: { ...CHART_DEFAULTS.scales.y }
        }
      }
    });
  }

  // Horizontal Bar – Clientes com maior volume
  destroyChart('clientesBar');
  const clientesCtx = document.getElementById('chartClientes')?.getContext('2d');
  if (clientesCtx) {
    charts.clientesBar = new Chart(clientesCtx, {
      type: 'bar',
      data: {
        labels: MOCK.clientesVolume.labels,
        datasets: [{
          label: 'Documentos',
          data: MOCK.clientesVolume.data,
          backgroundColor: '#dea511',
          borderRadius: 4,
          borderSkipped: false,
        }]
      },
      options: {
        ...CHART_DEFAULTS,
        indexAxis: 'y',
        plugins: { ...CHART_DEFAULTS.plugins, legend: { display: false } },
        scales: {
          x: { ...CHART_DEFAULTS.scales.x },
          y: { ...CHART_DEFAULTS.scales.y, grid: { display: false } }
        }
      }
    });
  }

  // Doughnut – Status (analytics)
  destroyChart('statusDonut2');
  const status2Ctx = document.getElementById('chartStatus2')?.getContext('2d');
  if (status2Ctx) {
    charts.statusDonut2 = new Chart(status2Ctx, {
      type: 'doughnut',
      data: {
        labels: MOCK.documentosPorStatus.labels,
        datasets: [{
          data: MOCK.documentosPorStatus.data,
          backgroundColor: ['#22c55e','#0065ff','#f59e0b','#ef4444','#94a3b8'],
          borderWidth: 2,
          borderColor: '#ffffff',
          hoverOffset: 6
        }]
      },
      options: {
        ...CHART_DEFAULTS,
        cutout: '65%',
        scales: {},
        plugins: {
          ...CHART_DEFAULTS.plugins,
          legend: {
            position: 'bottom',
            labels: { font: { family: 'Inter', size: 11 }, color: '#64748b', boxWidth: 10, padding: 12 }
          }
        }
      }
    });
  }

  // Bar – Caixas com maior volume
  destroyChart('caixasVolBar');
  const caixasCtx = document.getElementById('chartCaixasVol')?.getContext('2d');
  if (caixasCtx) {
    charts.caixasVolBar = new Chart(caixasCtx, {
      type: 'bar',
      data: {
        labels: MOCK.caixasVolume.labels.map(l => l.substring(0, 16) + '…'),
        datasets: [{
          label: 'Documentos',
          data: MOCK.caixasVolume.data,
          backgroundColor: '#9ac2ff',
          borderRadius: 4,
          borderSkipped: false,
        }]
      },
      options: {
        ...CHART_DEFAULTS,
        plugins: { ...CHART_DEFAULTS.plugins, legend: { display: false } },
        scales: {
          x: { ...CHART_DEFAULTS.scales.x, grid: { display: false },
            ticks: { font: { family: 'Inter', size: 10 }, color: '#94a3b8' }
          },
          y: { ...CHART_DEFAULTS.scales.y }
        }
      }
    });
  }

  // Line – tendência anual (analytics copy)
  destroyChart('anoLine2');
  const ano2Ctx = document.getElementById('chartAno2')?.getContext('2d');
  if (ano2Ctx) {
    const g = ano2Ctx.createLinearGradient(0, 0, 0, 260);
    g.addColorStop(0, 'rgba(222,165,17,0.25)');
    g.addColorStop(1, 'rgba(222,165,17,0)');
    charts.anoLine2 = new Chart(ano2Ctx, {
      type: 'line',
      data: {
        labels: MOCK.documentosPorAno.labels,
        datasets: [{
          label: 'Documentos',
          data: MOCK.documentosPorAno.data,
          borderColor: '#dea511',
          backgroundColor: g,
          fill: true,
          tension: 0.4,
          pointBackgroundColor: '#dea511',
          pointRadius: 4,
          pointHoverRadius: 7
        }]
      },
      options: {
        ...CHART_DEFAULTS,
        plugins: { ...CHART_DEFAULTS.plugins, legend: { display: false } }
      }
    });
  }
}
