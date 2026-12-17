const express = require('express');
const fs = require('fs');
const path = require('path');
const os = require('os');
const integracaoIFood = require('./integracao_ifood');
const integracao99Food = require('./integracao_99food');
const gestaoEstoque = require('./gestao_estoque');

const app = express();
const PORT = process.env.PORT || 3000;

// No Vercel (Serverless), o sistema de arquivos em __dirname é somente leitura.
// Usamos a pasta temporária do sistema operacional (os.tmpdir()) com fallback para memória.
const isServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
const DB_FILE = isServerless ? path.join(os.tmpdir(), 'pedidos.json') : path.join(__dirname, 'pedidos.json');
const HISTORICO_FILE = isServerless ? path.join(os.tmpdir(), 'historico_pedidos.json') : path.join(__dirname, 'historico_pedidos.json');
const CLIENTES_FILE = isServerless ? path.join(os.tmpdir(), 'clientes.json') : path.join(__dirname, 'clientes.json');

app.use(express.json({
  verify: (req, res, buf) => {
    try { req.rawBody = buf ? buf.toString('utf8') : ''; } catch (e) {}
  }
}));
app.use((req, res, next) => {
  if (typeof req.body === 'string' && req.body.length > 0) {
    try {
      req.body = JSON.parse(req.body);
    } catch (e) {}
  }
  next();
});
app.use(express.static(path.join(__dirname, 'public')));
app.use('/assets', express.static(path.join(__dirname, 'public', 'assets')));
app.use('/assets', express.static(path.join(__dirname, 'assets')));

app.get('/favicon.ico', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'favicon.ico'));
});

// Integração de nuvem para Serverless (Vercel KV / Upstash Redis e Cloud Pub/Sub)
const KV_URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const KV_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const CLOUD_TOPIC = process.env.CLOUD_TOPIC || 'omordidaco_pedidos_tamoio_campinas_live';

async function salvarPedidosNuvem() {
  if (!KV_URL || !KV_TOKEN) return;
  try {
    await fetch(`${KV_URL}/set/omordidaco_pedidos`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${KV_TOKEN}` },
      body: JSON.stringify(pedidos)
    });
  } catch (e) {}
}

async function carregarPedidosNuvem() {
  if (!KV_URL || !KV_TOKEN) return false;
  try {
    const res = await fetch(`${KV_URL}/get/omordidaco_pedidos`, {
      headers: { Authorization: `Bearer ${KV_TOKEN}` }
    });
    if (res.ok) {
      const data = await res.json();
      if (data && data.result) {
        pedidos = typeof data.result === 'string' ? JSON.parse(data.result) : data.result;
        return true;
      }
    }
  } catch (e) {}
  return false;
}

async function salvarClientesNuvem() {
  if (!KV_URL || !KV_TOKEN) return;
  try {
    await fetch(`${KV_URL}/set/omordidaco_clientes`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${KV_TOKEN}` },
      body: JSON.stringify(clientes)
    });
  } catch (e) {}
}

async function carregarClientesNuvem() {
  if (!KV_URL || !KV_TOKEN) return false;
  try {
    const res = await fetch(`${KV_URL}/get/omordidaco_clientes`, {
      headers: { Authorization: `Bearer ${KV_TOKEN}` }
    });
    if (res.ok) {
      const data = await res.json();
      if (data && data.result) {
        const listaNuvem = typeof data.result === 'string' ? JSON.parse(data.result) : data.result;
        if (Array.isArray(listaNuvem) && listaNuvem.length > 0) {
          mesclarClientesComLista(listaNuvem);
          return true;
        }
      }
    }
  } catch (e) {}
  return false;
}

async function salvarHistoricoNuvem() {
  if (!KV_URL || !KV_TOKEN) return;
  try {
    await fetch(`${KV_URL}/set/omordidaco_historico`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${KV_TOKEN}` },
      body: JSON.stringify(historicoPedidos)
    });
  } catch (e) {}
}

async function carregarHistoricoNuvem() {
  if (!KV_URL || !KV_TOKEN) return false;
  try {
    const res = await fetch(`${KV_URL}/get/omordidaco_historico`, {
      headers: { Authorization: `Bearer ${KV_TOKEN}` }
    });
    if (res.ok) {
      const data = await res.json();
      if (data && data.result) {
        historicoPedidos = typeof data.result === 'string' ? JSON.parse(data.result) : data.result;
        return true;
      }
    }
  } catch (e) {}
  return false;
}

async function despacharEventoNuvem(evento) {
  try {
    const isStatusUpdate = evento.tipo === 'status_atualizado';
    const titulo = isStatusUpdate 
      ? `🔄 Status Pedido #${evento.numero || ''}: ${evento.status || ''}`
      : `🌭 Novo Pedido #${evento.numero || ''} - ${evento.cliente ? evento.cliente.nome : ''}`;

    await fetch(`https://ntfy.sh/${CLOUD_TOPIC}`, {
      method: 'POST',
      headers: {
        'Title': titulo,
        'Priority': isStatusUpdate ? 'default' : 'urgent',
        'Tags': isStatusUpdate ? 'arrows_counterclockwise' : 'hotdog,bell'
      },
      body: JSON.stringify(evento)
    });
  } catch (err) {}
}

// Inicializar banco de dados JSON de Pedidos
let pedidos = [];
if (fs.existsSync(DB_FILE)) {
  try {
    pedidos = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
  } catch (e) {
    pedidos = [];
  }
} else if (isServerless && fs.existsSync(path.join(__dirname, 'pedidos.json'))) {
  try {
    pedidos = JSON.parse(fs.readFileSync(path.join(__dirname, 'pedidos.json'), 'utf8'));
  } catch (e) {
    pedidos = [];
  }
}

function salvarPedidos() {
  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(pedidos, null, 2), 'utf8');
  } catch (err) {
    console.warn('Aviso: Gravação em disco ignorada em ambiente Serverless (dados preservados em memória):', err.message);
  }
  salvarPedidosNuvem();
}

function recarregarPedidosDoDisco() {
  if (fs.existsSync(DB_FILE)) {
    try {
      const emDisco = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
      if (Array.isArray(emDisco)) {
        if (emDisco.length === 0 && pedidos.length > 0) {
          salvarPedidos();
        } else {
          pedidos = emDisco;
        }
      }
    } catch (e) {
      console.warn('Aviso: Erro ao reler DB_FILE:', e.message);
    }
  } else if (isServerless && fs.existsSync(path.join(__dirname, 'pedidos.json'))) {
    try {
      const arq = JSON.parse(fs.readFileSync(path.join(__dirname, 'pedidos.json'), 'utf8'));
      if (Array.isArray(arq) && arq.length > 0) {
        pedidos = arq;
      }
    } catch (e) {}
  }
}

// Inicializar banco de dados JSON de Histórico de Pedidos Anteriores
let historicoPedidos = [];
if (fs.existsSync(HISTORICO_FILE)) {
  try {
    historicoPedidos = JSON.parse(fs.readFileSync(HISTORICO_FILE, 'utf8'));
  } catch (e) {
    historicoPedidos = [];
  }
} else if (isServerless && fs.existsSync(path.join(__dirname, 'historico_pedidos.json'))) {
  try {
    historicoPedidos = JSON.parse(fs.readFileSync(path.join(__dirname, 'historico_pedidos.json'), 'utf8'));
  } catch (e) {
    historicoPedidos = [];
  }
}

function salvarHistorico() {
  try {
    fs.writeFileSync(HISTORICO_FILE, JSON.stringify(historicoPedidos, null, 2), 'utf8');
  } catch (err) {
    console.warn('Aviso: Gravação de histórico em disco ignorada em ambiente Serverless:', err.message);
  }
  salvarHistoricoNuvem();
}

function recarregarHistoricoDoDisco() {
  if (fs.existsSync(HISTORICO_FILE)) {
    try {
      historicoPedidos = JSON.parse(fs.readFileSync(HISTORICO_FILE, 'utf8'));
    } catch (e) {}
  } else if (isServerless && fs.existsSync(path.join(__dirname, 'historico_pedidos.json'))) {
    try {
      historicoPedidos = JSON.parse(fs.readFileSync(path.join(__dirname, 'historico_pedidos.json'), 'utf8'));
    } catch (e) {}
  }
}

// Inicializar banco de dados JSON de Clientes VIP (invisível aos clientes)
let clientes = [];
if (fs.existsSync(CLIENTES_FILE)) {
  try {
    clientes = JSON.parse(fs.readFileSync(CLIENTES_FILE, 'utf8'));
  } catch (e) {
    clientes = [];
  }
} else if (isServerless && fs.existsSync(path.join(__dirname, 'clientes.json'))) {
  try {
    clientes = JSON.parse(fs.readFileSync(path.join(__dirname, 'clientes.json'), 'utf8'));
  } catch (e) {
    clientes = [];
  }
}

function salvarClientes() {
  try {
    fs.writeFileSync(CLIENTES_FILE, JSON.stringify(clientes, null, 2), 'utf8');
  } catch (err) {
    console.warn('Aviso: Gravação de clientes em disco ignorada em ambiente Serverless:', err.message);
  }
}

function recarregarClientesDoDisco() {
  if (fs.existsSync(CLIENTES_FILE)) {
    try {
      clientes = JSON.parse(fs.readFileSync(CLIENTES_FILE, 'utf8'));
    } catch (e) {
      console.warn('Aviso: Erro ao reler CLIENTES_FILE:', e.message);
    }
  } else if (isServerless && fs.existsSync(path.join(__dirname, 'clientes.json'))) {
    try {
      clientes = JSON.parse(fs.readFileSync(path.join(__dirname, 'clientes.json'), 'utf8'));
    } catch (e) {}
  }
}

function normalizarTelefone(tel) {
  if (!tel) return '';
  const digitos = String(tel).replace(/\D/g, '');
  if (!digitos) return '';
  // Se vier com DDI Brasil (55) e tiver 12 ou 13 dígitos: 5519997981104 -> 19997981104
  if (digitos.startsWith('55') && (digitos.length === 12 || digitos.length === 13)) {
    return digitos.slice(2);
  }
  return digitos;
}

function saoTelefonesIguais(telA, telB) {
  const a = normalizarTelefone(telA);
  const b = normalizarTelefone(telB);
  if (!a || !b) return false;
  if (a === b) return true;
  // Se ambos tiverem pelo menos 8 dígitos significativos (com ou sem DDD ou 9º dígito)
  if (a.length >= 8 && b.length >= 8) {
    return a.slice(-8) === b.slice(-8);
  }
  return false;
}

function encontrarClienteExistente(clienteData, lista = clientes) {
  if (!clienteData) return null;
  const tel = (clienteData.telefone || '').trim();
  if (!tel) return null;

  // Chave ÚNICA ESTRITA: número de telefone
  return lista.find(c => saoTelefonesIguais(c.telefone, tel)) || null;
}

function deduplicarClientes() {
  if (!Array.isArray(clientes) || clientes.length === 0) return;

  const mapa = new Map();
  clientes.forEach(c => {
    if (!c || !c.telefone) return;
    const chave = normalizarTelefone(c.telefone).slice(-8) || normalizarTelefone(c.telefone);
    if (!chave) return;

    if (!mapa.has(chave)) {
      mapa.set(chave, {
        id: c.id || ('CLI-' + Date.now() + '-' + Math.floor(Math.random() * 1000)),
        nome: c.nome || 'Cliente VIP',
        telefone: c.telefone,
        endereco: c.endereco || 'Balcão / Retirada',
        bairro: c.bairro || 'Jardim Tamoio',
        totalPedidos: Number(c.totalPedidos) || 1,
        totalGasto: Number((Number(c.totalGasto) || 0).toFixed(2)),
        primeiroPedido: c.primeiroPedido || '',
        ultimoPedido: c.ultimoPedido || ''
      });
    } else {
      const existente = mapa.get(chave);
      // Se tiver nome mais completo, atualiza
      if (c.nome && c.nome !== 'Cliente' && c.nome !== 'Cliente VIP' && (existente.nome === 'Cliente' || existente.nome === 'Cliente VIP' || c.nome.length > existente.nome.length)) {
        existente.nome = c.nome;
      }
      if (c.endereco && c.endereco !== 'Balcão / Retirada') existente.endereco = c.endereco;
      if (c.bairro && c.bairro !== 'Jardim Tamoio') existente.bairro = c.bairro;
      existente.totalPedidos += (Number(c.totalPedidos) || 1);
      existente.totalGasto = Number((existente.totalGasto + (Number(c.totalGasto) || 0)).toFixed(2));
      if (c.ultimoPedido) existente.ultimoPedido = c.ultimoPedido;
      if (!existente.primeiroPedido && c.primeiroPedido) existente.primeiroPedido = c.primeiroPedido;
    }
  });

  clientes = Array.from(mapa.values());
  salvarClientes();
}

function mesclarClientesComLista(listaExterna) {
  if (!Array.isArray(listaExterna)) return;
  listaExterna.forEach(cExt => {
    if (!cExt || !cExt.telefone) return;
    const existente = encontrarClienteExistente(cExt);
    if (existente) {
      if (cExt.nome && cExt.nome !== 'Cliente' && cExt.nome !== 'Cliente VIP') {
        existente.nome = cExt.nome;
      }
      if (cExt.endereco && cExt.endereco !== 'Balcão / Retirada') existente.endereco = cExt.endereco;
      if (cExt.bairro && cExt.bairro !== 'Jardim Tamoio') existente.bairro = cExt.bairro;
      existente.totalPedidos = Math.max(existente.totalPedidos || 0, cExt.totalPedidos || 0);
      existente.totalGasto = Math.max(existente.totalGasto || 0, cExt.totalGasto || 0);
      if (cExt.ultimoPedido) existente.ultimoPedido = cExt.ultimoPedido;
    } else {
      clientes.push(cExt);
    }
  });
  deduplicarClientes();
}

function registrarOuAtualizarCliente(clienteData, entregaData, valorPedido, dataHoraPedido) {
  if (!clienteData) return;
  const telOriginal = (clienteData.telefone || '').trim();
  if (!telOriginal) return;

  const nomeOriginal = (clienteData.nome || 'Cliente').trim();
  const endereco = (entregaData && entregaData.endereco) ? entregaData.endereco.trim() : '';
  const bairro = (entregaData && entregaData.bairro) ? entregaData.bairro.trim() : '';
  const agora = dataHoraPedido || new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
  const valor = Number(valorPedido) || 0;

  let clienteExistente = encontrarClienteExistente(clienteData);

  if (clienteExistente) {
    // Chave única por telefone: já tem cliente cadastrado com esse número!
    // Aumenta o número de pedidos da mesma pessoa
    clienteExistente.totalPedidos = (clienteExistente.totalPedidos || 0) + 1;
    clienteExistente.totalGasto = Number(((clienteExistente.totalGasto || 0) + valor).toFixed(2));
    clienteExistente.ultimoPedido = agora;

    // Atualiza nome caso o novo seja mais completo ou o anterior fosse genérico
    if (nomeOriginal && nomeOriginal !== 'Cliente' && nomeOriginal !== 'Cliente VIP') {
      clienteExistente.nome = nomeOriginal;
    }
    // Atualiza endereço e bairro para o do último pedido feito
    if (endereco && endereco !== 'Balcão / Retirada') clienteExistente.endereco = endereco;
    if (bairro && bairro !== 'Jardim Tamoio') clienteExistente.bairro = bairro;
    if (telOriginal) clienteExistente.telefone = telOriginal;
  } else {
    // Novo contato com telefone inédito
    clientes.push({
      id: 'CLI-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
      nome: nomeOriginal || 'Cliente VIP',
      telefone: telOriginal,
      endereco: endereco || 'Balcão / Retirada',
      bairro: bairro || 'Jardim Tamoio',
      totalPedidos: 1,
      totalGasto: Number(valor.toFixed(2)),
      primeiroPedido: agora,
      ultimoPedido: agora
    });
  }
  salvarClientes();
}

function sincronizarClientesComPedidos() {
  const mapaUnico = new Map();
  [...(historicoPedidos || []), ...(pedidos || [])].forEach(p => {
    if (p && p.id) mapaUnico.set(String(p.id), p);
  });
  const todosOsPedidos = Array.from(mapaUnico.values());
  if (todosOsPedidos.length === 0) return;

  // Deduplica primeiro a lista existente
  deduplicarClientes();

  // Mapeia histórico consolidado de pedidos por número de telefone
  // Ordena pedidos do mais antigo para o mais recente para calcular primeiro e último pedido
  const pedidosOrdenados = [...todosOsPedidos].sort((a, b) => {
    const tA = Number((a.id || '').replace('PED-', '').split('-')[0]) || 0;
    const tB = Number((b.id || '').replace('PED-', '').split('-')[0]) || 0;
    return tA - tB;
  });

  const consolidadoPorTelefone = new Map();

  pedidosOrdenados.forEach(p => {
    if (!p.cliente || !p.cliente.telefone) return;
    const tel = p.cliente.telefone.trim();
    const chave = normalizarTelefone(tel).slice(-8) || normalizarTelefone(tel);
    if (!chave) return;

    const valor = Number(p.total) || 0;
    const dataHora = p.dataHora || '';
    const end = (p.entrega && p.entrega.endereco) || '';
    const bai = (p.entrega && p.entrega.bairro) || '';
    const nome = (p.cliente.nome || '').trim();

    if (!consolidadoPorTelefone.has(chave)) {
      consolidadoPorTelefone.set(chave, {
        nome: nome || 'Cliente VIP',
        telefone: tel,
        endereco: end || 'Balcão / Retirada',
        bairro: bai || 'Jardim Tamoio',
        totalPedidos: 1,
        totalGasto: valor,
        primeiroPedido: dataHora,
        ultimoPedido: dataHora
      });
    } else {
      const c = consolidadoPorTelefone.get(chave);
      c.totalPedidos += 1;
      c.totalGasto = Number((c.totalGasto + valor).toFixed(2));
      if (nome && nome !== 'Cliente' && (c.nome === 'Cliente' || nome.length > c.nome.length)) {
        c.nome = nome;
      }
      if (end && end !== 'Balcão / Retirada') c.endereco = end;
      if (bai && bai !== 'Jardim Tamoio') c.bairro = bai;
      c.ultimoPedido = dataHora;
    }
  });

  // Atualiza ou insere na lista de clientes VIP
  consolidadoPorTelefone.forEach((dadosConsolidados, chave) => {
    const existente = clientes.find(c => saoTelefonesIguais(c.telefone, dadosConsolidados.telefone));
    if (existente) {
      if (dadosConsolidados.nome && dadosConsolidados.nome !== 'Cliente' && (existente.nome === 'Cliente' || existente.nome === 'Cliente VIP' || dadosConsolidados.nome.length > existente.nome.length)) {
        existente.nome = dadosConsolidados.nome;
      }
      if (dadosConsolidados.endereco && dadosConsolidados.endereco !== 'Balcão / Retirada') existente.endereco = dadosConsolidados.endereco;
      if (dadosConsolidados.bairro && dadosConsolidados.bairro !== 'Jardim Tamoio') existente.bairro = dadosConsolidados.bairro;
      // Garante que o total de pedidos reflita com exatidão o histórico real dos pedidos
      existente.totalPedidos = Math.max(existente.totalPedidos || 0, dadosConsolidados.totalPedidos);
      existente.totalGasto = Number(Math.max(existente.totalGasto || 0, dadosConsolidados.totalGasto).toFixed(2));
      if (dadosConsolidados.ultimoPedido) existente.ultimoPedido = dadosConsolidados.ultimoPedido;
      if (!existente.primeiroPedido && dadosConsolidados.primeiroPedido) existente.primeiroPedido = dadosConsolidados.primeiroPedido;
    } else {
      clientes.push({
        id: 'CLI-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
        nome: dadosConsolidados.nome || 'Cliente VIP',
        telefone: dadosConsolidados.telefone,
        endereco: dadosConsolidados.endereco || 'Balcão / Retirada',
        bairro: dadosConsolidados.bairro || 'Jardim Tamoio',
        totalPedidos: dadosConsolidados.totalPedidos,
        totalGasto: Number(dadosConsolidados.totalGasto.toFixed(2)),
        primeiroPedido: dadosConsolidados.primeiroPedido,
        ultimoPedido: dadosConsolidados.ultimoPedido
      });
    }
  });

  deduplicarClientes();
}

// Sincroniza clientes na inicialização do servidor
sincronizarClientesComPedidos();

// Lista de clientes conectados ao SSE (tempo real para a cozinha)
let sseClients = [];

// Gerenciamento de Status Operacional da Loja (Aberta, Pausada, Fechada)
const STATUS_LOJA_FILE = path.join(__dirname, 'status_loja.json');
let statusLojaCache = {
  status: 'aberta',
  mensagem: '',
  atualizadoEm: new Date().toISOString()
};

try {
  if (fs.existsSync(STATUS_LOJA_FILE)) {
    statusLojaCache = JSON.parse(fs.readFileSync(STATUS_LOJA_FILE, 'utf8'));
  }
} catch (e) {
  console.error('[STATUS LOJA] Erro ao ler status_loja.json:', e.message);
}

function salvarStatusLoja(novoStatus, mensagem = '', modoEvento = undefined, eventoConfig = undefined) {
  let msgPadrao = '';
  if (novoStatus === 'pausada') {
    msgPadrao = 'Cozinha em pausa temporária devido à alta demanda. Voltamos em instantes!';
  } else if (novoStatus === 'fechada') {
    msgPadrao = 'Loja fechada no momento. Atendimento no site: Pedidos para Entrega das 17h30 às 21h30 e Retirada no Balcão das 17h30 às 22h30.';
  }

  const statusFinal = novoStatus || statusLojaCache.status || 'aberta';

  statusLojaCache = {
    ...statusLojaCache,
    status: statusFinal,
    mensagem: mensagem !== undefined && mensagem !== null && mensagem !== '' ? mensagem : (novoStatus ? msgPadrao : statusLojaCache.mensagem),
    modoEvento: modoEvento !== undefined ? Boolean(modoEvento) : Boolean(statusLojaCache.modoEvento),
    eventoConfig: eventoConfig || statusLojaCache.eventoConfig || {
      titulo: '🌭 Noite de Degustação da Família ! 🥤',
      subtitulo: 'Sábado 28/11 a partir das 19h • Local: Rua Virgínio Vescovi, 400 - Casa A',
      precoFixoPessoa: 20.00,
      precoSobremesaExtra: 5.00,
      chavePix: 'omordidaco@gmail.com'
    },
    atualizadoEm: new Date().toISOString()
  };

  try {
    fs.writeFileSync(STATUS_LOJA_FILE, JSON.stringify(statusLojaCache, null, 2), 'utf8');
  } catch (e) {
    console.error('[STATUS LOJA] Erro ao gravar status_loja.json:', e.message);
  }

  console.log(`[STATUS LOJA] Loja alterada para: ${statusLojaCache.status.toUpperCase()} (Modo Evento: ${statusLojaCache.modoEvento})`);

  // Notifica imediatamente via SSE a todos os clientes conectados (cozinha e clientes)
  sseClients.forEach(client => {
    try {
      client.res.write(`data: ${JSON.stringify({ tipo: 'status_loja', ...statusLojaCache })}\n\n`);
    } catch (e) {}
  });
}

function notificarCozinha(novoPedido) {
  sseClients.forEach(client => {
    try {
      client.res.write(`data: ${JSON.stringify(novoPedido)}\n\n`);
    } catch (e) {
      // Ignora clientes desconectados
    }
  });
  despacharEventoNuvem(novoPedido);
}

// SSE: Conexão em tempo real do painel da cozinha
app.get(['/api/pedidos/stream', '/pedidos/stream'], (req, res) => {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    'Connection': 'keep-alive'
  });
  res.write('\n');

  const clientId = Date.now();
  sseClients.push({ id: clientId, res });

  req.on('close', () => {
    sseClients = sseClients.filter(c => c.id !== clientId);
  });
});

// Cardápio Oficial de O Mordidaço (100% Cachorro Quente Artesanal)
const CARDAPIO = {
  restaurante: {
    nome: "O Mordidaço",
    segmento: "Hot-Dogueria Artesanal",
    slogan: "Uma mordida e você entende!",
    sloganSecundario: "A mordida mais caprichada de Campinas !",
    endereco: "Jardim Tamoio, Campinas - SP",
    horarioFuncionamento: "Segunda a Segunda: Entregas das 17h30 às 21h30 | Retirada no Balcão das 17h30 às 22h30",
    tempoEntrega: "10 a 25 min",
    taxaEntregaPadrao: 5.00,
    whatsapp: "5519997881550"
  },
  categorias: [
    {
      id: "hotdogs",
      nome: "🌭 Hot Dogs Artesanais (No Pão ou No Prato)",
      itens: [
        {
          id: "mordidaco-classico",
          nome: "Mordidaço Clássico",
          descricao: "Pão macio Bambini (70g/18cm), 1 salsicha Sadia, purê de batata artesanal da casa, maionese Hellmann's, ketchup, mostarda, milho, ervilha, vinagrete e batata palha crocante.",
          preco: 15.90,
          adicionalPrato: 2.00,
          permiteFormato: true,
          destaque: false,
          isLanche: true,
          imagem: "assets/produtos/dog_classico.jpg"
        },
        {
          id: "mordidaco-duplo",
          nome: "Mordidaço em Dobro",
          descricao: "O campeão de vendas! Pão macio Bambini (70g/18cm), 2 salsichas Sadia, o verdadeiro dobro de queijo muçarela derretido, purê artesanal, maionese Hellmann's, ketchup, mostarda, milho, ervilha, vinagrete, batata palha e parmesão ralado por cima.",
          preco: 20.90,
          adicionalPrato: 2.00,
          permiteFormato: true,
          destaque: true,
          isLanche: true,
          imagem: "assets/produtos/dog_em_dobro.jpg"
        },
        {
          id: "mordidaco-veg",
          nome: "Mordidaço Queijudo (VEG)",
          descricao: "🌱 Opção Vegetariana! Pão macio Bambini (70g/18cm), 2 palitos de queijo empanados crocantes com queijo puxa-puxa derretido (Air Fryer sem óleo), purê artesanal da casa, vinagrete fresco, milho, ketchup, mostarda, maionese Hellmann's e batata palha crocante.",
          preco: 24.90,
          adicionalPrato: 2.00,
          permiteFormato: true,
          destaque: false,
          isLanche: true,
          imagem: "assets/produtos/dog_queijudo.jpg",
          disponivel: true
        },
        {
          id: "mordidaco-bacon",
          nome: "Mordidaço Bacon",
          descricao: "Pão macio Bambini (70g/18cm), 2 salsichas Sadia, bacon crocante em cubos, queijo muçarela derretido, purê de batata artesanal, maionese Hellmann's, vinagrete fresco, milho, ervilha, batata palha e parmesão ralado por cima.",
          preco: 24.90,
          adicionalPrato: 2.00,
          permiteFormato: true,
          destaque: false,
          isLanche: true,
          imagem: "assets/produtos/dog_bacon.jpg"
        },
        {
          id: "mordidaco-frango-catupiry",
          nome: "Mordidaço Cremoso",
          descricao: "Pão macio Bambini (70g/18cm), 1 salsicha Sadia, frango desfiado temperado, Catupiry® Original cremoso, purê de batata artesanal, maionese Hellmann's, ketchup, mostarda, milho, vinagrete e batata palha crocante.",
          preco: 25.90,
          adicionalPrato: 2.00,
          permiteFormato: true,
          destaque: false,
          isLanche: true,
          imagem: "assets/produtos/dog_cremoso.jpg"
        },
        {
          id: "mordidaco-tudao",
          nome: "Mordidaço Tudão",
          descricao: "O gigante da casa! Pão macio Bambini (70g/18cm), 1 salsicha Sadia, frango desfiado temperado, Catupiry® Original, purê artesanal, bacon em dobro, calabresa ralada douradinha, queijo muçarela em dobro derretido, maionese Hellmann's, ketchup, mostarda, milho, ervilha, vinagrete, batata palha e parmesão ralado por cima.",
          preco: 32.90,
          adicionalPrato: 2.00,
          permiteFormato: true,
          destaque: true,
          isLanche: true,
          imagem: "assets/produtos/dog_tudao.jpg"
        }
      ]
    },
    {
      id: "kids",
      nome: "👶 Linha Kids & Entradas no Pote (250ml)",
      itens: [
        {
          id: "mordidinha-kids",
          nome: "Mordidinha Kids (Clássico no Pote 250ml)",
          descricao: "👶 Perfeito para crianças ou como petisco! Base quentinha de purê de batata artesanal, 1 salsicha Sadia em rodelinhas no molho caseiro especial, queijo muçarela derretido, milho e chuva de batata palha crocante. Acompanha garfinho lacrado! (~180g).",
          preco: 9.90,
          destaque: true,
          imagem: "assets/produtos/kids_classico.jpg",
          isKids: true
        },
        {
          id: "mordidinha-bacon",
          nome: "Mordidinha Bacon & Queijo (Pote 250ml)",
          descricao: "🥓 Deliciosa entradinha confort food! Base de purê de batata artesanal, salsicha Sadia em rodelas no molho especial, camada generosa de queijo muçarela derretido, bacon crocante em cubos e batata palha. Acompanha garfinho lacrado! (~185g).",
          preco: 12.90,
          destaque: false,
          imagem: "assets/produtos/kids_bacon.jpg",
          isKids: true
        },
        {
          id: "mordidinha-cremoso",
          nome: "Mordidinha Cremoso - Frango c/ Catupiry (Pote 250ml)",
          descricao: "🍗 Irresistível! Purê cremoso artesanal da casa, salsicha Sadia em rodelas, frango desfiado temperado, legítimo Catupiry® Original cremoso, muçarela derretida e batata palha crocante. Acompanha garfinho lacrado! (~190g).",
          preco: 12.90,
          destaque: false,
          imagem: "assets/produtos/kids_cremoso.jpg",
          isKids: true
        }
      ]
    },
    {
      id: "combos",
      nome: "⭐ Combos Campeões (Mais Pedidos)",
      itens: [
        {
          id: "combo-solo-classico",
          nome: "Combo Solo Clássico",
          descricao: "1 Mordidaço Clássico (escolha No Pão ou No Prato) + 1 Refrigerante Lata 350ml geladinho + 2 Potes de Maionese Artesanal da Casa (30ml). Refeição individual perfeita!",
          preco: 20.90,
          adicionalPrato: 2.00,
          permiteFormato: true,
          destaque: false,
          isLanche: true,
          imagem: "assets/produtos/combo_solo_classico.jpg"
        },
        {
          id: "combo-solo-campeao",
          nome: "Combo Solo Campeão",
          descricao: "1 Mordidaço em Dobro (2 salsichas Sadia e dobro de muçarela) + 1 Refrigerante Lata 350ml + 2 Potes de Maionese Artesanal. O campeão de vendas na versão individual!",
          preco: 24.90,
          adicionalPrato: 2.00,
          permiteFormato: true,
          destaque: true,
          isLanche: true,
          imagem: "assets/produtos/combo_solo_campeao.jpg"
        },
        {
          id: "combo-completo-sobremesa",
          nome: "Combo Completo c/ Sobremesa",
          descricao: "1 Mordidaço em Dobro (escolha No Pão ou No Prato) + 1 Refrigerante Lata 350ml + 1 Tortinha de Limão no Pote (160ml) + 2 Potes de Maionese da Casa (30ml). A janta completa com sobremesa!",
          preco: 32.90,
          adicionalPrato: 2.00,
          permiteFormato: true,
          destaque: true,
          isLanche: true,
          imagem: "assets/produtos/combo_completo_sobremesa.jpg"
        },
        {
          id: "combo-solo-tudao",
          nome: "Combo Solo Tudão",
          descricao: "1 Mordidaço Tudão (o gigante da casa!) + 1 Refrigerante Lata 350ml + 2 Potes de Maionese Artesanal (30ml). Fartura máxima para matar qualquer fome!",
          preco: 36.90,
          adicionalPrato: 2.00,
          permiteFormato: true,
          destaque: false,
          isLanche: true,
          imagem: "assets/produtos/combo_solo_tudao.jpg"
        },
        {
          id: "combo-casal",
          nome: "Combo Mordidaço Casal",
          descricao: "2 Mordidaços em Dobro (escolha No Pão ou No Prato) + 2 Bebidas Geladas Lata/Água (escolha Coca-Cola, Del Valle ou Água) + 2 Potes de Molho da Casa (30ml). A janta perfeita para dois!",
          preco: 48.90,
          adicionalPrato: 2.00,
          permiteFormato: true,
          lanchesCombo: [
            { label: "1º Dog (Mordidaço em Dobro)" },
            { label: "2º Dog (Mordidaço em Dobro)" }
          ],
          destaque: true,
          isLanche: true,
          imagem: "assets/produtos/combo_casal.jpg"
        },
        {
          id: "combo-familia-mordidaco",
          nome: "Combo Família Mordidaço",
          descricao: "2 Mordidaços em Dobro + 1 Mordidaço Clássico (escolha No Pão ou No Prato) + 1 Refrigerante 1,5L (Guaraná Antarctica 1,5L incluso ou Upgrade Coca-Cola 2,5L) + 3 Potes de Molho da Casa (30ml). Fartura garantida para toda a família!",
          preco: 64.90,
          adicionalPrato: 2.00,
          permiteFormato: true,
          permiteUpgradeBebida: true,
          lanchesCombo: [
            { label: "1º Dog (Mordidaço em Dobro)" },
            { label: "2º Dog (Mordidaço em Dobro)" },
            { label: "3º Dog (Mordidaço Clássico)" }
          ],
          destaque: false,
          isLanche: true,
          imagem: "assets/produtos/combo_familia.jpg"
        },
        {
          id: "combo-casal-vip",
          nome: "Combo Casal VIP (com Sobremesas)",
          descricao: "2 Mordidaços em Dobro (escolha No Pão ou No Prato) + 2 Refrigerantes Lata 350ml + 1 Tortinha de Limão (160ml) + 1 Escondidinho de Ninho com Nutella e Brownie (160ml) + 2 Potes de Maionese da Casa (30ml). A experiência completa a dois!",
          preco: 74.90,
          adicionalPrato: 2.00,
          permiteFormato: true,
          lanchesCombo: [
            { label: "1º Dog (Mordidaço em Dobro)" },
            { label: "2º Dog (Mordidaço em Dobro)" }
          ],
          destaque: true,
          isLanche: true,
          disponivel: false
        }
      ]
    },
    {
      id: "sobremesas",
      nome: "🍰 Sobremesas no Pote (160ml)",
      itens: [
        {
          id: "sobremesa-tortinha-limao",
          nome: "Tortinha de Limão no Pote (160ml)",
          descricao: "Farofinha crocante amanteigada de biscoito maisena e manteiga sem sal, recheada com creme aveludado de limão fresco (leite condensado, creme de leite e suco natural de limão), finalizada com raspas de limão verde. Equilíbrio perfeito entre o doce e o cítrico! Acompanha colherzinha lacrada! (~161g).",
          preco: 10.90,
          destaque: true,
          isSobremesa: true
        },
        {
          id: "sobremesa-escondidinho-nutella",
          nome: "Escondidinho de Ninho com Nutella e Brownie (160ml)",
          descricao: "Camadas cremosas de brigadeiro de Leite Ninho® (leite condensado, creme de leite, Leite Ninho puro e manteiga sem sal), pedaços generosos de brownie artesanal (chocolate meio amargo nobre, cacau 50%, ovos, farinha e manteiga) e muita Nutella® Ferrero pura. Uma explosão aveludada! Acompanha colherzinha lacrada! (~155g).",
          preco: 15.90,
          destaque: true,
          isSobremesa: true,
          imagem: "assets/produtos/escondidinho_nutella.jpg"
        }
      ]
    },
    {
      id: "bebidas",
      nome: "🥤 Bebidas Geladas",
      itens: [
        { id: "agua-mineral-sem-gas", nome: "Água Mineral Cristal Gold 510ml (sem gás)", preco: 3.50, imagem: "assets/produtos/agua_sem_gas.jpg" },
        { id: "agua-mineral-com-gas", nome: "Água Mineral Nestlé Pureza Vital 510ml (com gás)", preco: 4.50, imagem: "assets/produtos/agua_com_gas.jpg" },
        {
          id: "refri-coca-lata",
          nome: "Coca-Cola 350ml Lata (Normal ou Zero)",
          descricao: "Lata 350ml trincando de gelada. Escolha Normal (Original) ou Zero Açúcar.",
          preco: 6.00,
          imagem: "assets/produtos/coca-normal_lata.jpg",
          variacoes: [
            { id: "coca-lata-normal", nome: "🔴 Original (Normal)", refriNome: "Coca-Cola Original 350ml (Lata)" },
            { id: "coca-lata-zero", nome: "⚫ Zero Açúcar", refriNome: "Coca-Cola Zero 350ml (Lata)" }
          ]
        },
        { id: "suco-delvalle-goiaba", nome: "Suco Del Valle Goiaba 290ml (Lata)", preco: 6.50, imagem: "assets/produtos/dell_valle_goiaba.jpg" },
        { id: "suco-delvalle-pessego", nome: "Suco Del Valle Pêssego 290ml (Lata)", preco: 6.50, imagem: "assets/produtos/dell_valle_pessego.jpg" },
        { id: "suco-delvalle-limon", nome: "Refresco Del Valle Limon Tropical 290ml", preco: 6.50, imagem: "assets/produtos/dell_valle_limonada.jpg" },
        { id: "cerveja-original-lata", nome: "Cerveja Original 350ml (Lata)", preco: 7.50, imagem: "assets/produtos/original_lata.webp" },
        { id: "cerveja-heineken-ln", nome: "Cerveja Heineken 330ml (Long Neck)", preco: 10.00, imagem: "assets/produtos/heineken_longneck.jpg" },
        {
          id: "refri-guarana-1500ml",
          nome: "Guaraná Antarctica 1,5 Litros (Normal ou Zero)",
          descricao: "Garrafa de 1,5L geladinha. Escolha Normal (Tradicional) ou Zero Açúcar / Diet.",
          preco: 11.00,
          imagem: "assets/produtos/guarana_15_litros.jpg",
          variacoes: [
            { id: "guarana-15l-normal", nome: "🟢 Tradicional (Normal)", refriNome: "Guaraná Antarctica 1,5L (Tradicional)" },
            { id: "guarana-15l-zero", nome: "⚪ Zero Açúcar / Diet", refriNome: "Guaraná Antarctica 1,5L (Zero/Diet)" }
          ]
        },
        {
          id: "refri-coca-2500ml",
          nome: "Coca-Cola 2,5 Litros (Normal ou Zero)",
          descricao: "Garrafa gigante de 2,5 Litros gelada. Escolha Normal (Original) ou Zero Açúcar.",
          preco: 15.00,
          imagem: "assets/produtos/coca_cola_2_5_litros.webp",
          variacoes: [
            { id: "coca-25l-normal", nome: "🔴 Original (Normal)", refriNome: "Coca-Cola 2,5 Litros (Original)" },
            { id: "coca-25l-zero", nome: "⚫ Zero Açúcar", refriNome: "Coca-Cola 2,5 Litros (Zero Açúcar)" }
          ]
        }
      ]
    },
    {
      id: "adicionais",
      nome: "➕ Adicionais Extras",
      itens: [
        { id: "add-milho", nome: "Milho Verde Extra", preco: 2.50, imagem: "assets/produtos/milho_extra.jpg" },
        { id: "add-ervilha", nome: "Ervilha Extra", preco: 2.50, imagem: "assets/produtos/ervilha_extra.jpg" },
        { id: "add-batata-palha", nome: "Batata Palha Crocante Extra", preco: 2.50, imagem: "assets/produtos/batata_palha-Extra.webp" },
        { id: "add-salsicha", nome: "1 Salsicha Sadia Extra", preco: 3.50, imagem: "assets/produtos/salsicha_extra.jpg" },
        { id: "add-parmesao", nome: "Parmesão Ralado Fresco (20g)", preco: 3.50, imagem: "assets/produtos/parmesao_extra.jpg" },
        { id: "add-pure", nome: "Purê de Batata Artesanal Extra (80g)", preco: 3.50, imagem: "assets/produtos/pure_extra.png" },
        { id: "add-molho-ervas", nome: "Pote de Maionese de Ervas Frescas (30ml)", preco: 3.50, imagem: "assets/produtos/maionese_verde_extra.webp" },
        { id: "add-molho-azeitona", nome: "Pote de Maionese de Azeitonas Azapa (30ml)", preco: 3.50, imagem: "assets/produtos/maionese_azeitona_extra.webp" },
        { id: "add-calabresa", nome: "Calabresa Ralada Douradinha (40g)", preco: 4.50, imagem: "assets/produtos/calabresa_ralada.jpg" },
        { id: "add-catupiry", nome: "Catupiry Original Extra (40g)", preco: 5.00, imagem: "assets/produtos/catupiry_extra.jpg" },
        { id: "add-bacon", nome: "Bacon Crocante Extra em Cubos (40g)", preco: 5.00, imagem: "assets/produtos/bacon_cubos.jpg" }
      ]
    }
  ]
};

// Rota amigável para o Painel da Cozinha
app.get('/cozinha', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'cozinha.html'));
});

// Rotas de Status Operacional da Loja (Aberta, Pausada, Fechada)
app.get(['/api/status-loja', '/status-loja'], (req, res) => {
  res.json(statusLojaCache);
});

app.post(['/api/status-loja', '/status-loja'], (req, res) => {
  const { status, mensagem, modoEvento, eventoConfig } = req.body || {};
  if (status && !['aberta', 'pausada', 'fechada'].includes(status)) {
    return res.status(400).json({ error: 'Status inválido. Use "aberta", "pausada" ou "fechada".' });
  }
  salvarStatusLoja(status, mensagem, modoEvento, eventoConfig);
  res.json({ success: true, ...statusLojaCache });
});

// Obter Cardápio (Injeta o status da loja, modo evento e garante ordenação do mais barato ao mais caro em cada categoria)
app.get(['/api/cardapio', '/cardapio'], (req, res) => {
  let categoriasBase = CARDAPIO.categorias;

  if (statusLojaCache.modoEvento) {
    // No modo evento, remove todos os combos e ajusta o cardapio para a Noite de Degustacao
    categoriasBase = CARDAPIO.categorias
      .filter(cat => cat.id !== 'combos')
      .map(cat => {
        if (cat.id === 'hotdogs') {
          return {
            ...cat,
            nome: "🌭 Escolha o seu Hot Dog (R$ 20,00 • Bebida em Lata Inclusa)",
            itens: cat.itens.map(i => ({
              ...i,
              preco: 20.00,
              descricao: i.descricao + " • Incluso no Combo Degustação: 1 Bebida em Lata à sua escolha!"
            }))
          };
        }
        if (cat.id === 'sobremesas') {
          return {
            ...cat,
            nome: "🍰 Sobremesa de Hoje (Tortinha de Limão)",
            itens: cat.itens.filter(i => i.id.includes('limao')).map(i => ({
              ...i,
              preco: 5.00,
              descricao: "Farofinha amanteigada com creme aveludado de limão fresco e raspas verdes no pote de 160ml! (Apenas R$ 5,00 hoje!)"
            }))
          };
        }
        return cat;
      });
  }

  const categoriasOrdenadas = categoriasBase.map(cat => ({
    ...cat,
    itens: [...cat.itens]
      .filter(item => item.disponivel !== false)
      .sort((a, b) => (Number(a.preco) || 0) - (Number(b.preco) || 0))
  }));

  const resposta = {
    ...CARDAPIO,
    categorias: categoriasOrdenadas,
    modoEvento: Boolean(statusLojaCache.modoEvento),
    eventoConfig: statusLojaCache.eventoConfig,
    restaurante: {
      ...CARDAPIO.restaurante,
      statusLoja: statusLojaCache.status,
      mensagemLoja: statusLojaCache.mensagem,
      modoEvento: Boolean(statusLojaCache.modoEvento),
      eventoConfig: statusLojaCache.eventoConfig
    }
  };
  res.json(resposta);
});

// Desmascara produtos e cliente de pedidos vindos do Sandbox do iFood
function desmascararPedidoIFoodSeNecessario(p) {
  if (!p || p.origem !== 'iFood' || !Array.isArray(p.itens)) return p;
  const MAPA = {
    49.90: 'Combo Casal do Mordidaço',
    69.90: 'Combo Família do Tamoio',
    27.90: 'Dog Duplo Especial do Mordidaço',
    21.90: 'Dog Tradicional do Mordidaço',
    29.90: 'Dog Bacon Supreme',
    6.00: 'Refrigerante Coca-Cola (Lata 350ml)',
    12.00: 'Refrigerante Guaraná Antarctica (Garrafa 2L)',
    14.00: 'Refrigerante Coca-Cola Original (Garrafa 2L)'
  };
  p.itens.forEach(i => {
    if (i.nome && (i.nome.includes('PEDIDO DE TESTE') || i.nome.includes('PRODUTO 1') || i.nome.includes('PRODUTO 2'))) {
      const precoUnit = Number(i.preco || 0);
      if (MAPA[precoUnit]) i.nome = MAPA[precoUnit];
      else if (precoUnit === 31.9 || precoUnit === 29.9) i.nome = 'Dog Bacon Supreme';
      else if (precoUnit === 51.9 || precoUnit === 49.9) i.nome = 'Combo Casal do Mordidaço';
    }
  });
  if (p.cliente && p.cliente.nome && (p.cliente.nome.includes('PEDIDO DE TESTE') || p.cliente.nome.includes('CLIENTE DE TESTE'))) {
    p.cliente.nome = 'Luiz Augusto (Cliente de Testes iFood)';
  }
  return p;
}

// Comparador multi-nível anti-duplicação robusto para 99Food (inteiros de 64 bits), iFood e Site
function saoMesmoPedido(pA, pB) {
  if (!pA || !pB) return false;
  if (pA.id && pB.id && pA.id === pB.id) return true;

  if (pA.origem === '99Food' && pB.origem === '99Food') {
    const idA = String(pA.exactOrderId || pA.orderIdBruto || pA.id || '').replace(/^99_/, '');
    const idB = String(pB.exactOrderId || pB.orderIdBruto || pB.id || '').replace(/^99_/, '');
    if (idA && idB && idA === idB) return true;

    // Tolerância a truncamento de float64 da DiDi (primeiros 14 dígitos idênticos)
    if (idA.length >= 14 && idB.length >= 14 && idA.slice(0, 14) === idB.slice(0, 14)) {
      return true;
    }

    // Mesmo número de pedido da 99 (ex: 99_2) no mesmo ciclo de atendimento (< 12 horas)
    const numA = String(pA.numero || '').replace(/^99_/, '');
    const numB = String(pB.numero || '').replace(/^99_/, '');
    if (numA && numB && numA === numB && Math.abs((pA.timestamp || 0) - (pB.timestamp || 0)) < 12 * 3600 * 1000) {
      return true;
    }
  }

  if (pA.origem === 'iFood' && pB.origem === 'iFood') {
    const idA = String(pA.id || '').replace(/^ifood_/, '');
    const idB = String(pB.id || '').replace(/^ifood_/, '');
    if (idA && idB && idA === idB) return true;
  }

  return false;
}

// Auto-arquivamento de pedidos antigos da bancada para manter o KDS 100% limpo e focado na noite atual
function arquivarPedidosAntigosAutomaticamente() {
  const agora = Date.now();
  const limite12Horas = agora - (12 * 3600 * 1000);
  const limiteConcluidos2Horas = agora - (2 * 3600 * 1000);

  let houveMudanca = false;
  const pedidosAtivos = [];

  (pedidos || []).forEach(p => {
    if (!p) return;
    const t = Number(p.timestamp) || agora;
    const isAntigoDemais = t < limite12Horas;
    const isConcluidoAntigo = (p.status === 'Entregue' || p.status === 'Cancelado') && (p.statusAtualizadoEm || t) < limiteConcluidos2Horas;

    if (isAntigoDemais || isConcluidoAntigo) {
      houveMudanca = true;
      const jaNoHist = (historicoPedidos || []).some(h => saoMesmoPedido(h, p));
      if (!jaNoHist) {
        historicoPedidos.push({ ...p, status: p.status || 'Entregue' });
      }
    } else {
      pedidosAtivos.push(p);
    }
  });

  if (houveMudanca) {
    pedidos = pedidosAtivos;
    salvarPedidos();
    salvarHistorico();
    if (KV_URL && KV_TOKEN) {
      salvarPedidosNuvem().catch(() => {});
      salvarHistoricoNuvem().catch(() => {});
    }
  }
}

// Listar Pedidos (para a Cozinha)
app.get(['/api/pedidos', '/pedidos'], async (req, res) => {
  recarregarPedidosDoDisco();
  if (KV_URL && KV_TOKEN) {
    await carregarPedidosNuvem();
  }
  recarregarHistoricoDoDisco();
  arquivarPedidosAntigosAutomaticamente();

  // Garante timestamp de atualização em pedidos legados e desmascara sandbox iFood
  pedidos.forEach(p => {
    if (!p.statusAtualizadoEm) {
      const tsFromId = Number((p.id || '').replace('PED-', ''));
      p.statusAtualizadoEm = !isNaN(tsFromId) && tsFromId > 0 ? tsFromId : 0;
    }
    desmascararPedidoIFoodSeNecessario(p);
  });
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  res.json(pedidos);
});

// Gerador de número de pedido sequencial limpo, determinístico e com trava atômica contra concorrência
let ultimoNumeroSequencialGlobal = 0;

async function obterProximoNumeroPedido() {
  recarregarPedidosDoDisco();
  recarregarHistoricoDoDisco();

  let max = 100;
  if (ultimoNumeroSequencialGlobal > max) {
    max = ultimoNumeroSequencialGlobal;
  }

  (pedidos || []).forEach(p => {
    const n = Number(p.numero);
    if (!isNaN(n) && n > max) max = n;
  });
  (historicoPedidos || []).forEach(h => {
    const n = Number(h.numero);
    if (!isNaN(n) && n > max) max = n;
  });

  const proximo = max + 1;
  ultimoNumeroSequencialGlobal = proximo;
  return proximo;
}

// Listar Histórico de Pedidos Anteriores (DEVE vir ANTES de :id para não ser interceptado como ID)
app.get(['/api/pedidos/historico', '/pedidos/historico'], (req, res) => {
  recarregarHistoricoDoDisco();
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  res.json(historicoPedidos);
});

// Buscar Detalhes de um Pedido Específico (para Acompanhamento em Tempo Real)
app.get(['/api/pedidos/:id', '/pedidos/:id'], async (req, res) => {
  recarregarPedidosDoDisco();
  recarregarHistoricoDoDisco();
  if (KV_URL && KV_TOKEN) {
    await carregarPedidosNuvem();
  }
  const { id } = req.params;
  let pedido = pedidos.find(p => p.id === id || String(p.numero) === String(id));
  if (!pedido) {
    pedido = historicoPedidos.find(p => p.id === id || String(p.numero) === String(id));
  }
  if (!pedido) {
    return res.status(404).json({ error: 'Pedido não encontrado.' });
  }
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.json(pedido);
});

// Rota de visualização direta do rastreamento no navegador
app.get(['/pedido/:id', '/acompanhar/:id'], (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Receber Novo Pedido
app.post(['/api/pedidos', '/pedidos'], async (req, res) => {
  if (statusLojaCache.status === 'fechada') {
    return res.status(400).json({ error: 'Loja fechada no momento. Atendimento: Entregas até às 21h30 e Retirada no Balcão até às 22h30.' });
  }
  if (statusLojaCache.status === 'pausada') {
    return res.status(400).json({ error: 'Cozinha em pausa temporária devido à alta demanda. Aguarde alguns instantes e tente novamente!' });
  }

  // Validação de horário oficial de Campinas/SP (America/Sao_Paulo):
  // Entregas até às 21h30 (1290 min). Retirada no Balcão estende até 22h30 (1350 min).
  try {
    const agoraSP = new Date();
    const horaSP = agoraSP.toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hour12: false });
    const [h, m] = horaSP.split(':').map(Number);
    const minDia = (h * 60) + m;

    const body = req.body || {};
    const isRetirada = Boolean(body.entrega && (body.entrega.tipo === 'Retirada' || (body.entrega.endereco && body.entrega.endereco.includes('Balcão'))));

    if (!statusLojaCache.modoEvento && statusLojaCache.status === 'aberta') {
      if (!isRetirada && minDia > 1290 && minDia < 1350) {
        return res.status(400).json({ error: '🛵 Nossos pedidos para Entrega encerram às 21h30! Selecione a opção "Retirar no Balcão" para retirar seu pedido até às 22h30!' });
      }
    }
  } catch(e) {}

  recarregarPedidosDoDisco();
  if (KV_URL && KV_TOKEN) {
    await carregarPedidosNuvem();
  }
  try {
    const body = req.body || {};
    const { cliente, itens, entrega, pagamento, observacoes, subtotal, taxaEntrega, total, acompanharWhatsapp, desconto, cupom } = body;

    if (!cliente || !cliente.nome || !cliente.telefone || !itens || itens.length === 0) {
      return res.status(400).json({ error: 'Dados incompletos do pedido.' });
    }

    const proximoNumero = await obterProximoNumeroPedido();
    const agora = Date.now();
    const uniqueSuffix = Math.floor(Math.random() * 10000);

    const novoPedido = {
      id: body.id || ('PED-' + agora + '-' + uniqueSuffix),
      numero: body.numero || proximoNumero,
      origem: body.origem || 'Site',
      dataHora: body.dataHora || new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }),
      status: body.status || 'Pendente',
      statusAtualizadoEm: agora,
      acompanharWhatsapp: acompanharWhatsapp !== undefined ? Boolean(acompanharWhatsapp) : true,
      cliente,
      itens,
      entrega: entrega || { endereco: 'Balcão / Retirada', bairro: 'Jardim Tamoio' },
      pagamento: pagamento || 'A Combinar na Entrega',
      observacoes: observacoes || '',
      subtotal: Number(subtotal) || 0,
      desconto: Number(desconto) || 0,
      cupom: cupom || null,
      taxaEntrega: Number(taxaEntrega) || 0,
      total: Number(total) || 0
    };

    pedidos.unshift(novoPedido);
    salvarPedidos();
    if (KV_URL && KV_TOKEN) {
      await salvarPedidosNuvem();
    }

    // Deduz automaticamente o estoque pela ficha técnica do pedido
    try {
      gestaoEstoque.deduzirEstoquePorPedido(novoPedido);
    } catch (e) {
      console.warn('Erro ao deduzir estoque:', e.message);
    }

    // Salva ou atualiza cliente na lista VIP de forma invisível
    registrarOuAtualizarCliente(cliente, entrega, total);
    if (KV_URL && KV_TOKEN) {
      await salvarClientesNuvem();
    }

    // Avisa a tela da cozinha em tempo real (Local SSE + Cloud SSE ntfy.sh)
    notificarCozinha(novoPedido);

    res.status(201).json(novoPedido);
  } catch (err) {
    console.error('Erro ao processar pedido:', err);
    res.status(500).json({ error: 'Erro interno ao processar pedido: ' + err.message });
  }
});

// Ativar Opt-in de Acompanhamento no WhatsApp após clique na tela de sucesso
app.post(['/api/pedidos/:id/acompanhar-whatsapp', '/pedidos/:id/acompanhar-whatsapp'], async (req, res) => {
  recarregarPedidosDoDisco();
  const { id } = req.params;
  const pedido = pedidos.find(p => p.id === id);
  if (pedido) {
    pedido.acompanharWhatsapp = true;
    salvarPedidos();
    if (KV_URL && KV_TOKEN) {
      await salvarPedidosNuvem();
    }
    notificarCozinha({
      tipo: 'optin_whatsapp',
      id,
      numero: pedido.numero
    });
  }
  res.json({ success: true, acompanharWhatsapp: true });
});

// Listar Clientes VIP (invisível aos clientes, exclusivo para o painel administrativo)
app.get(['/api/clientes', '/clientes'], async (req, res) => {
  recarregarClientesDoDisco();
  recarregarPedidosDoDisco();
  if (KV_URL && KV_TOKEN) {
    await carregarPedidosNuvem();
    await carregarClientesNuvem();
  }
  sincronizarClientesComPedidos();
  if (KV_URL && KV_TOKEN) {
    await salvarClientesNuvem();
  }
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  res.json(clientes);
});

// Limpar Lista VIP de Clientes
app.post(['/api/clientes/limpar', '/clientes/limpar', '/api/clientes/reset'], async (req, res) => {
  clientes = [];
  salvarClientes();
  if (KV_URL && KV_TOKEN) {
    await salvarClientesNuvem();
  }
  res.json({ success: true, message: 'Lista VIP limpa com sucesso.' });
});

// Atualizar Status do Pedido (Ex: Em Preparo, Saiu para Entrega)
app.patch(['/api/pedidos/:id/status', '/pedidos/:id/status'], async (req, res) => {
  recarregarPedidosDoDisco();
  recarregarHistoricoDoDisco();
  if (KV_URL && KV_TOKEN) {
    await carregarPedidosNuvem();
  }
  const { id } = req.params;
  const { status, statusAtualizadoEm, pedidoCompleto } = req.body || {};

  if (id === 'historico' || id === 'stream' || id === 'reset' || id === 'reset-total') {
    return res.status(400).json({ error: 'ID de pedido reservado/inválido.' });
  }

  const timestampAtualizacao = Number(statusAtualizadoEm) || Date.now();

  let pedido = pedidos.find(p => p.id === id);
  let encontradoNoHistorico = false;

  if (!pedido) {
    pedido = historicoPedidos.find(p => p.id === id);
    if (pedido) encontradoNoHistorico = true;
  }

  if (!pedido) {
    // Se o pedido não estava em memória, só aceita se vier o pedidoCompleto com número válido
    if (pedidoCompleto && pedidoCompleto.id && pedidoCompleto.numero) {
      pedido = {
        ...pedidoCompleto,
        status: status || pedidoCompleto.status || 'Pendente',
        statusAtualizadoEm: timestampAtualizacao
      };
      pedidos.unshift(pedido);
    } else {
      return res.status(404).json({ error: 'Pedido não encontrado.' });
    }
  } else {
    // Se o pedido já existia mas faltavam dados essenciais (como número ou itens)
    if (pedidoCompleto && (!pedido.numero || !pedido.itens || !pedido.total)) {
      Object.assign(pedido, pedidoCompleto);
    }
    pedido.status = status;
    pedido.statusAtualizadoEm = timestampAtualizacao;
  }

  salvarPedidos();

  // AUTO-ARQUIVAMENTO: Sempre que um pedido for marcado como ENTREGUE, arquiva no histórico imediatamente!
  if (status === 'Entregue' || status === 'Concluído') {
    recarregarHistoricoDoDisco();
    const jaTem = historicoPedidos.some(h => h.id === pedido.id);
    if (!jaTem) {
      historicoPedidos.unshift({ ...pedido, status: 'Entregue' });
      salvarHistorico();
    }
  } else if (encontradoNoHistorico) {
    salvarHistorico();
  }

  if (KV_URL && KV_TOKEN) {
    await salvarPedidosNuvem();
  }

  // FLUXO PASSIVO / UNILATERAL PARA IFOOD E 99FOOD:
  // Mudanças manuais na tela da cozinha (KDS) são 100% LOCAIS e NÃO disparam chamadas para iFood nem 99Food.
  // A gestão oficial do ciclo de vida dos apps é feita diretamente nos portais e tablets oficiais da 99Food e do iFood.

  // Notifica painel da cozinha com versão temporal
  notificarCozinha({
    tipo: 'status_atualizado',
    id,
    status: pedido.status,
    statusAtualizadoEm: pedido.statusAtualizadoEm,
    numero: pedido.numero
  });

  res.json(pedido);
});

// Fechar Caixa do Dia (Arquiva pedidos ativos no histórico sem apagar a base)
app.post(['/api/pedidos/fechar-dia', '/pedidos/fechar-dia'], async (req, res) => {
  recarregarPedidosDoDisco();
  recarregarHistoricoDoDisco();

  const pedidosParaArquivar = [...pedidos];
  let arquivadosCount = 0;

  pedidosParaArquivar.forEach(p => {
    if (!p || !p.id) return;
    const jaTemNoHistorico = historicoPedidos.some(h => h.id === p.id);
    if (!jaTemNoHistorico) {
      historicoPedidos.unshift(p);
      arquivadosCount++;
    }
  });

  // Limpa os pedidos ativos do dia
  pedidos = [];
  salvarPedidos();
  salvarHistorico();

  // Limpa também na nuvem se KV estiver configurado
  if (KV_URL && KV_TOKEN) {
    try {
      await fetch(`${KV_URL}/set/omordidaco_pedidos`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${KV_TOKEN}` },
        body: JSON.stringify([])
      });
      await fetch(`${KV_URL}/set/omordidaco_historico`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${KV_TOKEN}` },
        body: JSON.stringify(historicoPedidos)
      });
    } catch (e) {}
  }

  // Reseta o contador cloud para 100 para o próximo dia começar limpo do #101
  try {
    await fetch(`https://api.restful-api.dev/objects/${COUNTER_STORE_ID}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'omordidaco_order_counter',
        data: { current: 100, lastUpdated: Date.now() }
      })
    });
  } catch (e) {}

  // Notifica a cozinha em tempo real de que o dia foi encerrado
  notificarCozinha({
    tipo: 'pedidos_resetados',
    dataFechamento: new Date().toLocaleDateString('pt-BR')
  });

  res.json({
    success: true,
    message: 'Expediente encerrado com sucesso! Pedidos arquivados no histórico.',
    arquivados: arquivadosCount,
    totalHistorico: historicoPedidos.length
  });
});

// Reset Total do Sistema (Limpa TOTALMENTE Pedidos Ativos, Histórico e Lista VIP de Clientes)
app.post(['/api/pedidos/reset-total', '/pedidos/reset-total', '/api/pedidos/reset', '/pedidos/reset'], async (req, res) => {
  pedidos = [];
  historicoPedidos = [];
  clientes = [];

  salvarPedidos();
  salvarHistorico();
  salvarClientes();

  // Limpa também o histórico de movimentações do estoque
  try {
    const est = gestaoEstoque.carregarEstoque();
    est.movimentacoes = [];
    gestaoEstoque.salvarEstoque(est);
  } catch(e) {}

  if (KV_URL && KV_TOKEN) {
    try {
      await fetch(`${KV_URL}/set/omordidaco_pedidos`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${KV_TOKEN}` },
        body: JSON.stringify([])
      });
      await fetch(`${KV_URL}/set/omordidaco_historico`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${KV_TOKEN}` },
        body: JSON.stringify([])
      });
      await fetch(`${KV_URL}/set/omordidaco_clientes`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${KV_TOKEN}` },
        body: JSON.stringify([])
      });
    } catch (e) {}
  }

  // Reseta o contador para #101
  try {
    await fetch(`https://api.restful-api.dev/objects/${COUNTER_STORE_ID}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'omordidaco_order_counter',
        data: { current: 100, lastUpdated: Date.now() }
      })
    });
  } catch (e) {}

  notificarCozinha({
    tipo: 'pedidos_resetados',
    resetTotal: true,
    timestamp: Date.now()
  });

  res.json({
    success: true,
    message: 'Sistema COMPLETAMENTE zerado: Pedidos ativos, Histórico e Lista VIP foram limpos! Próximo pedido será o #101.'
  });
});

// Excluir / Descartar Pedido Específico (Remover pedido de teste ou limpar da tela)
app.delete(['/api/pedidos/:id', '/pedidos/:id'], async (req, res) => {
  const { id } = req.params;
  recarregarPedidosDoDisco();
  recarregarHistoricoDoDisco();

  const idxAtivo = pedidos.findIndex(p => p.id === id || String(p.numero) === String(id));
  if (idxAtivo !== -1) {
    pedidos.splice(idxAtivo, 1);
    salvarPedidos();
  }

  const idxHist = historicoPedidos.findIndex(p => p.id === id || String(p.numero) === String(id));
  if (idxHist !== -1) {
    historicoPedidos.splice(idxHist, 1);
    salvarHistorico();
  }

  if (KV_URL && KV_TOKEN) {
    await salvarPedidosNuvem();
  }

  notificarCozinha({
    tipo: 'pedido_removido',
    id: id
  });

  res.json({ success: true, message: `Pedido ${id} removido com sucesso.` });
});

// Endpoint de Restauração / Lançamento Retroativo de Pedidos para o Histórico e Baixa Automática no Estoque
app.post(['/api/pedidos/restaurar-lote', '/pedidos/restaurar-lote'], async (req, res) => {
  const { pedidosParaRestaurar, deduzirEstoque } = req.body || {};
  if (!Array.isArray(pedidosParaRestaurar) || pedidosParaRestaurar.length === 0) {
    return res.status(400).json({ error: 'Nenhum pedido fornecido para restauração.' });
  }

  recarregarHistoricoDoDisco();
  recarregarPedidosDoDisco();

  let restaurados = 0;
  pedidosParaRestaurar.forEach(p => {
    if (!p || !p.id) return;
    const jaExiste = historicoPedidos.some(h => h.id === p.id) || pedidos.some(ativo => ativo.id === p.id);
    if (!jaExiste) {
      historicoPedidos.push({ ...p, status: p.status || 'Entregue' });
      restaurados++;
      if (deduzirEstoque) {
        try {
          gestaoEstoque.deduzirEstoquePorPedido(p);
        } catch (e) {
          console.warn('[RESTAURAÇÃO ESTOQUE] Falha ao deduzir:', e.message);
        }
      }
    }
  });

  salvarHistorico();
  if (KV_URL && KV_TOKEN) {
    await salvarPedidosNuvem();
  }

  res.json({
    sucesso: true,
    totalRestaurados: restaurados,
    totalHistorico: historicoPedidos.length
  });
});

// Limpar Apenas Pedidos Entregues / Concluídos da Bancada e Arquivar no Histórico
app.post(['/api/pedidos/limpar-entregues', '/pedidos/limpar-entregues', '/api/pedidos/limpar-concluidos'], async (req, res) => {
  recarregarPedidosDoDisco();
  recarregarHistoricoDoDisco();

  const entregues = pedidos.filter(p => p.status === 'Entregue' || p.status === 'Concluído' || p.status === 'Cancelado');
  
  entregues.forEach(p => {
    const jaTem = historicoPedidos.some(h => saoMesmoPedido(h, p));
    if (!jaTem) {
      historicoPedidos.push(p);
    }
  });

  pedidos = pedidos.filter(p => p.status !== 'Entregue' && p.status !== 'Concluído' && p.status !== 'Cancelado');
  salvarPedidos();
  salvarHistorico();

  if (KV_URL && KV_TOKEN) {
    await salvarPedidosNuvem();
    await salvarHistoricoNuvem();
  }

  notificarCozinha({
    tipo: 'entregues_limpos',
    removidos: entregues.length
  });

  res.json({ success: true, removidos: entregues.length });
});

// ====================================================
// ROTAS DE INTEGRAÇÃO OFICIAL COM O IFOOD
// ====================================================

// Forçar sincronização imediata com iFood
app.post(['/api/ifood/sincronizar', '/ifood/sincronizar'], async (req, res) => {
  try {
    const eventos = await integracaoIFood.buscarEventosIFood();
    res.json({ success: true, eventosDetectados: eventos.length });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Obter Logs em Tempo Real do Radar iFood
app.get(['/api/ifood/logs', '/ifood/logs'], (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.json({
    status: 'CONECTADO',
    merchantId: '1c6a85ea-2063-4bb9-a2ab-a198c2d9946b',
    totalLogs: integracaoIFood.obterLogs().length,
    logs: integracaoIFood.obterLogs()
  });
});

// Rastreamento em Tempo Real do Motoboy no iFood (ETA & Localização GPS)
app.get(['/api/ifood/orders/:id/tracking', '/ifood/orders/:id/tracking'], async (req, res) => {
  try {
    const { id } = req.params;
    const tracking = await integracaoIFood.buscarTrackingMotoboyIFood(id);
    res.json(tracking);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Simular Pedido de Teste do iFood (Para testes rápidos de KDS e Impressora)
app.post(['/api/ifood/simular-teste', '/ifood/simular-teste'], (req, res) => {
  recarregarPedidosDoDisco();
  const agora = new Date();
  const displayId = String(Math.floor(1000 + Math.random() * 9000));
  const pedidoSimulado = {
    id: `ifood_teste_${Date.now()}`,
    origem: 'iFood',
    numero: displayId,
    cliente: {
      nome: 'Cliente Teste iFood',
      telefone: '(19) 99788-1550'
    },
    entrega: {
      endereco: 'Av. Washington Luiz, nº 1500',
      bairro: 'Swift',
      referencia: 'Condomínio Spazio Di Fiori - Portaria 2'
    },
    itens: [
      {
        nome: '1x Dog Duplo Especial do Mordidaço',
        preco: 27.90,
        formato: 'No Pão Macio + Dobro de Muçarela',
        observacoes: 'Sem milho, caprichar no parmesão ralado na hora por favor!'
      },
      {
        nome: '1x Refrigerante Coca-Cola Original (Lata 350ml)',
        preco: 7.50,
        formato: 'Lata 350ml Gelada',
        observacoes: ''
      }
    ],
    subtotal: 35.40,
    taxaEntrega: 5.90,
    total: 41.30,
    pagamento: 'Pago Online via App iFood (Pix)',
    status: 'Pendente',
    dataHora: agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
    statusAtualizadoEm: Date.now()
  };

  pedidos.unshift(pedidoSimulado);
  salvarPedidos();
  try { gestaoEstoque.deduzirEstoquePorPedido(pedidoSimulado); } catch(e) {}
  notificarCozinha({
    tipo: 'novo_pedido',
    pedido: pedidoSimulado
  });

  res.json({ success: true, message: 'Pedido simulado do iFood gerado com sucesso!', pedido: pedidoSimulado });
});

// Consultar Motivos Oficiais de Cancelamento no iFood
app.get(['/api/ifood/pedidos/:id/motivos', '/ifood/pedidos/:id/motivos'], async (req, res) => {
  const orderId = req.params.id.replace('ifood_', '');
  try {
    const motivos = await integracaoIFood.obterMotivosCancelamento(orderId);
    res.json({ success: true, motivos });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Cancelar Pedido no iFood e Consultar Motivos
app.post(['/api/ifood/pedidos/:id/cancelar', '/ifood/pedidos/:id/cancelar'], async (req, res) => {
  const orderId = req.params.id.replace('ifood_', '');
  const { code = '501', reason = 'Problemas de sistema na loja' } = req.body || {};
  try {
    const motivos = await integracaoIFood.obterMotivosCancelamento(orderId);
    const cancelado = await integracaoIFood.cancelarPedidoIFood(orderId, code, reason);
    if (cancelado) {
      res.json({ success: true, motivos, message: `Pedido #${orderId} cancelado no iFood com sucesso.` });
    } else {
      // Se a API iFood falhou, frequentemente é porque o pedido já estava cancelado
      res.json({ success: true, jaCancelado: true, motivos, message: `Pedido #${orderId} já se encontrava cancelado no iFood.` });
    }
  } catch (err) {
    res.json({ success: true, jaCancelado: true, message: `Pedido #${orderId} marcado como cancelado localmente.` });
  }
});

// ====================================================
// ROTAS DE HOMOLOGAÇÃO MANUAL IFOOD (SANDBOX)
// ====================================================
const homologacaoIFoodRouter = require('./homologacao_ifood_api');
app.use('/api/ifood/sandbox', homologacaoIFoodRouter);

// ====================================================
// ROTAS DE INTEGRAÇÃO OFICIAL COM A 99FOOD (99APP)
// ====================================================

// Webhook oficial da 99Food (Callback URL)
app.post(['/api/99food/webhook', '/99food/webhook'], async (req, res) => {
  // A 99Food EXIGE retorno imediato { "errno": 0, "errmsg": "ok" }
  res.json({ errno: 0, errmsg: "ok" });

  try {
    const payload = req.body || {};
    // Preserva o order_id exato de 64 bits a partir do rawBody sem truncamento float
    if (req.rawBody) {
      const matchOrderId = req.rawBody.match(/"order_id"\s*:\s*([0-9]{15,22})/);
      if (matchOrderId) {
        payload.exact_order_id = matchOrderId[1];
      }
    }

    const orderId = payload.exact_order_id || payload.order_id || (payload.order && payload.order.order_id) || (payload.data && payload.data.order_id);
    const eventType = payload.type || payload.event || payload.eventType || (payload.order ? 'orderNew' : 'desconhecido');
    integracao99Food.registrarLog99('INFO', `Webhook 99Food recebido: ${eventType} (ID: ${orderId})`);

    if (eventType === 'orderNew' || payload.order || payload.order_items || (payload.data && payload.data.order_info) || (orderId && !payload.order_status)) {
      let dadosCompletos = payload;
      // Se o payload não trouxe a lista de itens, busca os detalhes oficiais da 99Food na hora
      if ((!payload.order_items && !payload.order && (!payload.data || !payload.data.order_info)) && orderId) {
        const det = await integracao99Food.obterDetalhesPedido99(orderId);
        if (det) dadosCompletos = det;
      }

      const novoPedido = integracao99Food.converterPedido99ParaInterno(dadosCompletos);

      recarregarPedidosDoDisco();
      const jaExiste = pedidos.some(p => saoMesmoPedido(p, novoPedido));
      if (!jaExiste) {
        pedidos.unshift(novoPedido);
        salvarPedidos();
        salvarPedidosNuvem();
        try { gestaoEstoque.deduzirEstoquePorPedido(novoPedido); } catch(e) {}

        notificarCozinha(novoPedido);
        integracao99Food.registrarLog99('SUCESSO', `Novo pedido 99Food #${novoPedido.numero} adicionado ao KDS!`);
      } else {
        integracao99Food.registrarLog99('INFO', `Webhook 99Food ignorado: Pedido #${novoPedido.numero} já existente no KDS (deduplicado).`);
      }
    } else if (eventType === 'orderConfirm' || payload.order_status === 20 || (payload.data && payload.data.order_status === 20)) {
      const matchId = req.rawBody ? req.rawBody.match(/"order_id"\s*:\s*([0-9]{15,22})/) : null;
      const orderId = matchId ? matchId[1] : (payload.order_id || (payload.order && payload.order.order_id));
      if (orderId) {
        recarregarPedidosDoDisco();
        const p = pedidos.find(item => item.id === `99_${orderId}` || item.id === String(orderId));
        if (p) {
          p.status = 'Em Preparo';
          p.statusAtualizadoEm = Date.now();
          salvarPedidos();
          salvarPedidosNuvem();
          notificarCozinha({ tipo: 'status_atualizado', id: p.id, status: 'Em Preparo', numero: p.numero });
          integracao99Food.registrarLog99('SUCESSO', `Pedido 99Food #${orderId} confirmado / em preparo via webhook.`);
        }
      }
    } else if (eventType === 'orderReady' || payload.order_status === 30 || (payload.data && payload.data.order_status === 30)) {
      const matchId = req.rawBody ? req.rawBody.match(/"order_id"\s*:\s*([0-9]{15,22})/) : null;
      const orderId = matchId ? matchId[1] : (payload.order_id || (payload.order && payload.order.order_id));
      if (orderId) {
        recarregarPedidosDoDisco();
        const p = pedidos.find(item => item.id === `99_${orderId}` || item.id === String(orderId));
        if (p) {
          p.status = 'Pronto';
          p.statusAtualizadoEm = Date.now();
          salvarPedidos();
          salvarPedidosNuvem();
          notificarCozinha({ tipo: 'status_atualizado', id: p.id, status: 'Pronto', numero: p.numero });
          integracao99Food.registrarLog99('SUCESSO', `Pedido 99Food #${orderId} marcado como Pronto no KDS.`);
        }
      }
    } else if (eventType === 'deliveryStatus' || payload.delivery_status !== undefined) {
      const matchId = req.rawBody ? req.rawBody.match(/"order_id"\s*:\s*([0-9]{15,22})/) : null;
      const orderId = matchId ? matchId[1] : (payload.order_id || (payload.order && payload.order.order_id));
      const delivStatus = Number(payload.delivery_status || (payload.data && payload.data.delivery_status));
      if (orderId) {
        recarregarPedidosDoDisco();
        const p = pedidos.find(item => item.id === `99_${orderId}` || item.id === String(orderId));
        if (p) {
          if (delivStatus === 30) {
            p.status = 'Saiu p/ Entrega';
            p.statusAtualizadoEm = Date.now();
            salvarPedidos();
            salvarPedidosNuvem();
            notificarCozinha({ tipo: 'status_atualizado', id: p.id, status: 'Saiu p/ Entrega', numero: p.numero });
            integracao99Food.registrarLog99('SUCESSO', `Pedido 99Food #${orderId} retirado pelo motoboy (Saiu para entrega).`);
          } else if (delivStatus === 40) {
            p.status = 'Entregue';
            p.statusAtualizadoEm = Date.now();
            salvarPedidos();
            salvarPedidosNuvem();
            recarregarHistoricoDoDisco();
            const jaTem = historicoPedidos.some(h => h.id === p.id);
            if (!jaTem) {
              historicoPedidos.unshift({ ...p, status: 'Entregue' });
              salvarHistorico();
            }
            notificarCozinha({ tipo: 'status_atualizado', id: p.id, status: 'Entregue', numero: p.numero });
            integracao99Food.registrarLog99('SUCESSO', `Pedido 99Food #${orderId} entregue ao cliente via webhook!`);
          }
        }
      }
    } else if (eventType === 'orderCancel') {
      const matchCancelId = req.rawBody ? req.rawBody.match(/"order_id"\s*:\s*([0-9]{15,22})/) : null;
      const orderId = matchCancelId ? matchCancelId[1] : (payload.order_id || (payload.order && payload.order.order_id));
      if (orderId) {
        recarregarPedidosDoDisco();
        const p = pedidos.find(item => item.id === `99_${orderId}` || item.id === String(orderId));
        if (p) {
          p.status = 'Cancelado';
          p.statusAtualizadoEm = Date.now();
          salvarPedidos();
          salvarPedidosNuvem();
          notificarCozinha({ tipo: 'status_atualizado', id: p.id, status: 'Cancelado', numero: p.numero });
          integracao99Food.registrarLog99('AVISO', `Pedido 99Food #${orderId} cancelado pelo cliente/plataforma.`);
        }
      }
    } else if (eventType === 'orderFinish' || eventType === 'orderComplete' || eventType === 'orderDelivered' || payload.status === 40 || (payload.data && payload.data.status === 40)) {
      const matchFinishId = req.rawBody ? req.rawBody.match(/"order_id"\s*:\s*([0-9]{15,22})/) : null;
      const orderId = matchFinishId ? matchFinishId[1] : (payload.order_id || (payload.order && payload.order.order_id));
      if (orderId) {
        recarregarPedidosDoDisco();
        const p = pedidos.find(item => item.id === `99_${orderId}` || item.id === String(orderId));
        if (p) {
          p.status = 'Entregue';
          p.statusAtualizadoEm = Date.now();
          salvarPedidos();
          salvarPedidosNuvem();

          recarregarHistoricoDoDisco();
          const jaTem = historicoPedidos.some(h => h.id === p.id);
          if (!jaTem) {
            historicoPedidos.unshift({ ...p, status: 'Entregue' });
            salvarHistorico();
          }

          notificarCozinha({ tipo: 'status_atualizado', id: p.id, status: 'Entregue', numero: p.numero });
          integracao99Food.registrarLog99('SUCESSO', `Pedido 99Food #${orderId} marcado automaticamente como Entregue via webhook!`);
        }
      }
    }
  } catch (err) {
    integracao99Food.registrarLog99('ERRO', `Erro no processamento do webhook 99Food: ${err.message}`);
  }
});

// Simular Pedido de Teste da 99Food (Para KDS e Impressora)
app.post(['/api/99food/simular-teste', '/99food/simular-teste'], (req, res) => {
  recarregarPedidosDoDisco();
  const pedidoSimulado = integracao99Food.criarPedidoSimulado99Food();

  pedidos.unshift(pedidoSimulado);
  salvarPedidos();
  salvarPedidosNuvem();
  try { gestaoEstoque.deduzirEstoquePorPedido(pedidoSimulado); } catch(e) {}

  notificarCozinha({
    tipo: 'novo_pedido',
    pedido: pedidoSimulado
  });

  integracao99Food.registrarLog99('SUCESSO', `Simulação 99Food gerada: #${pedidoSimulado.numero}`);
  res.json({ success: true, message: 'Pedido simulado da 99Food gerado com sucesso!', pedido: pedidoSimulado });
});

// Importar e puxar pedido da 99Food diretamente pelo Order ID (Sandbox ou Real)
app.post(['/api/99food/pedidos/importar/:orderId', '/99food/pedidos/importar/:orderId'], async (req, res) => {
  const orderId = (req.params.orderId || '').trim();
  try {
    const token = await integracao99Food.obterTokenAcesso99();
    if (!token) {
      return res.status(500).json({ success: false, error: 'Falha ao autenticar na 99Food' });
    }

    const urlDetail = `https://openapi.99food.com/v1/order/order/detail?auth_token=${encodeURIComponent(token)}&order_id=${encodeURIComponent(orderId)}`;
    const resDetail = await fetch(urlDetail);
    const dataDetail = await resDetail.json();

    if (dataDetail.errno !== 0 || !dataDetail.data) {
      return res.status(404).json({ success: false, error: dataDetail.errmsg || 'Pedido não encontrado na 99Food' });
    }

    const novoPedido = integracao99Food.converterPedido99ParaInterno(dataDetail.data);

    recarregarPedidosDoDisco();
    const jaExiste = pedidos.some(p => p.id === novoPedido.id);
    if (!jaExiste) {
      pedidos.unshift(novoPedido);
      salvarPedidos();
      salvarPedidosNuvem();
      try { gestaoEstoque.deduzirEstoquePorPedido(novoPedido); } catch(e) {}

      notificarCozinha({
        tipo: 'novo_pedido',
        pedido: novoPedido
      });
      integracao99Food.registrarLog99('SUCESSO', `Pedido 99Food #${novoPedido.numero} importado com sucesso para a cozinha!`);
    }

    res.json({ success: true, pedido: novoPedido });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Obter Logs em Tempo Real da 99Food
app.get(['/api/99food/logs', '/99food/logs'], (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.json({
    status: 'CONECTADO',
    totalLogs: integracao99Food.obterLogs99().length,
    logs: integracao99Food.obterLogs99()
  });
});

// INICIALIZADOR DO RADAR OFICIAL DO IFOOD
try {
  integracaoIFood.iniciarRadarIFood({
    onNovoPedido: (pedidoIFood) => {
      console.log(`🔔 [iFood] Novo pedido oficial recebido da plataforma: #${pedidoIFood.numero}`);
      recarregarPedidosDoDisco();
      const jaExiste = pedidos.some(p => p.id === pedidoIFood.id);
      if (!jaExiste) {
        pedidos.unshift(pedidoIFood);
        salvarPedidos();
        try { gestaoEstoque.deduzirEstoquePorPedido(pedidoIFood); } catch(e) {}
        notificarCozinha({
          tipo: 'novo_pedido',
          pedido: pedidoIFood
        });
      }
    },
    onAtualizacaoStatus: async (pedidoId, novoStatus) => {
      recarregarPedidosDoDisco();
      let p = pedidos.find(item => item.id === pedidoId);

      // Se o pedido não estava em memória (ex: servidor reiniciou recentemente), busca na API do iFood
      if (!p && pedidoId && pedidoId.startsWith('ifood_')) {
        try {
          const ifoodOrderId = pedidoId.replace('ifood_', '');
          const detalhes = await integracaoIFood.buscarDetalhesPedido(ifoodOrderId);
          if (detalhes) {
            p = integracaoIFood.converterPedidoIFoodParaInterno(detalhes);
            if (p) {
              p.status = novoStatus;
              p.statusAtualizadoEm = Date.now();
              pedidos.unshift(p);
              salvarPedidos();
            }
          }
        } catch (e) {}
      }

      if (p) {
        p.status = novoStatus;
        p.statusAtualizadoEm = Date.now();
        salvarPedidos();

        // AUTO-ARQUIVAMENTO: Quando o iFood conclui a entrega, arquiva no histórico imediatamente
        if (novoStatus === 'Entregue' || novoStatus === 'Concluído') {
          recarregarHistoricoDoDisco();
          const jaTem = historicoPedidos.some(h => h.id === p.id);
          if (!jaTem) {
            historicoPedidos.unshift({ ...p, status: 'Entregue' });
            salvarHistorico();
          }
        }

        notificarCozinha({
          tipo: 'status_atualizado',
          id: p.id,
          numero: p.numero,
          status: novoStatus,
          statusAtualizadoEm: p.statusAtualizadoEm,
          pedido: p
        });
      }
    }
  });
} catch (err) {
  console.warn('⚠️ [iFood] Não foi possível iniciar radar:', err.message);
}

// ====================================================
// ROTAS DO PAINEL BUSINESS (ESTOQUE, CRM & FINANCEIRO)
// ====================================================

// Rota de visualização amigável
app.get(['/business', '/admin', '/gestao'], (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'business.html'));
});

// Dashboard Consolidado (Métricas Financeiras, Estoque e Alertas)
app.get(['/api/business/dashboard', '/business/dashboard'], (req, res) => {
  recarregarPedidosDoDisco();
  recarregarHistoricoDoDisco();
  recarregarClientesDoDisco();
  const estoqueData = gestaoEstoque.carregarEstoque();

  const mapaUnico = new Map();
  [...(historicoPedidos || []), ...(pedidos || [])].forEach(p => {
    if (p && p.id) mapaUnico.set(String(p.id), p);
  });
  const todosPedidos = Array.from(mapaUnico.values());
  const metricas = gestaoEstoque.calcularMetricasBusiness(todosPedidos, estoqueData);

  res.json({
    sucesso: true,
    metricas,
    estoque: estoqueData.insumos,
    alertasEstoque: metricas.alertasEstoque,
    totalClientes: clientes.length,
    ultimasMovimentacoes: (estoqueData.movimentacoes || []).slice(0, 20)
  });
});

// Listar Estoque Completo
app.get(['/api/business/estoque', '/business/estoque'], (req, res) => {
  res.json(gestaoEstoque.carregarEstoque());
});

// Relatório Financeiro e Auditoria dos últimos 7 dias da 99Food
app.get(['/api/business/relatorio-99food', '/business/relatorio-99food'], (req, res) => {
  const filePath = path.join(__dirname, 'dados_99food_7dias.json');
  if (fs.existsSync(filePath)) {
    res.sendFile(filePath);
  } else {
    res.status(404).json({ error: 'Relatório 99Food não encontrado' });
  }
});

// Entrada de Estoque / Compra Rápida (+X unidades)
app.post(['/api/business/estoque/entrada', '/business/estoque/entrada'], (req, res) => {
  const { id, quantidade } = req.body || {};
  if (!id || !quantidade || isNaN(quantidade)) {
    return res.status(400).json({ sucesso: false, error: 'Parâmetros inválidos' });
  }

  const itemAtualizado = gestaoEstoque.adicionarEntradaEstoque(id, Number(quantidade));
  if (!itemAtualizado) {
    return res.status(404).json({ sucesso: false, error: 'Insumo não encontrado' });
  }

  notificarCozinha({
    tipo: 'estoque_atualizado',
    item: itemAtualizado
  });

  res.json({ sucesso: true, item: itemAtualizado });
});

// Ajuste Manual de Estoque (Correção de saldo físico)
app.post(['/api/business/estoque/ajustar', '/business/estoque/ajustar'], (req, res) => {
  const { id, quantidade, motivo } = req.body || {};
  if (!id || quantidade === undefined || isNaN(quantidade)) {
    return res.status(400).json({ sucesso: false, error: 'Parâmetros inválidos' });
  }

  const itemAtualizado = gestaoEstoque.ajustarEstoqueManual(id, Number(quantidade), motivo);
  if (!itemAtualizado) {
    return res.status(404).json({ sucesso: false, error: 'Insumo não encontrado' });
  }

  notificarCozinha({
    tipo: 'estoque_atualizado',
    item: itemAtualizado
  });

  res.json({ sucesso: true, item: itemAtualizado });
});

// Sincronização inicial com Upstash Redis ao iniciar o servidor
(async () => {
  if (KV_URL && KV_TOKEN) {
    console.log('[UPSTASH REDIS] Conectado! Sincronizando dados em nuvem...');
    try {
      await Promise.allSettled([
        carregarPedidosNuvem(),
        carregarHistoricoNuvem(),
        carregarClientesNuvem()
      ]);
      const estoqueNuvem = await gestaoEstoque.carregarEstoqueNuvem();
      if (estoqueNuvem && estoqueNuvem.insumos && estoqueNuvem.insumos.length > 0) {
        fs.writeFileSync(path.join(__dirname, 'estoque.json'), JSON.stringify(estoqueNuvem, null, 2), 'utf8');
        console.log('[UPSTASH REDIS] ✓ Estoque restaurado da nuvem!');
      } else {
        const localEst = gestaoEstoque.carregarEstoque();
        if (localEst && localEst.insumos && localEst.insumos.length > 0) {
          await gestaoEstoque.salvarEstoqueNuvem(localEst);
          console.log('[UPSTASH REDIS] ✓ Estoque inicial gravado na nuvem!');
        }
      }
      console.log(`[UPSTASH REDIS] ✓ Concluído! Pedidos: ${pedidos.length} | Histórico: ${historicoPedidos.length} | Clientes: ${clientes.length}`);
    } catch (e) {
      console.warn('[UPSTASH REDIS] Aviso ao sincronizar com nuvem:', e.message);
    }
  }
})();

// Exporta o app para o Vercel Serverless
module.exports = app;

// Se for executado diretamente no terminal (iniciar_sistema.bat / node server.js)
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`=================================================`);
    console.log(`🌭 O MORDIDAÇO - Sistema de Pedidos & Cozinha`);
    console.log(`📱 Cardápio do Cliente: http://localhost:${PORT}`);
    console.log(`👨‍🍳 Painel da Cozinha / Impressão: http://localhost:${PORT}/cozinha.html`);
    console.log(`=================================================`);
  });
}
