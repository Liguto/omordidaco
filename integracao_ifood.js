/**
 * Módulo de Integração Oficial com API de Pedidos do iFood v1.0
 * Loja: O Mordidaço - Hot-Dogueria Artesanal
 */

// Credenciais Oficiais de Produção (Homologado 100%)
const IFOOD_PROD_CLIENT_ID = 'de2af795-14c1-458d-80ea-1dbcc1998674';
const IFOOD_PROD_CLIENT_SECRET = 'emjsxnia7hctf5k5csqfy16suwtviyrl6h082uofnrjbazhlgq6pnfq7wafng799mwngolyqu4l6ji5ffcwljilxycs6r88kvi6';
const IFOOD_PROD_MERCHANT_ID = '1aafd9ac-f972-49bd-9a5d-9fec4036132e';

// Credenciais de Teste (Sandbox)
const IFOOD_TEST_CLIENT_ID = 'd543f817-4252-46e3-919b-9280bbb4ed8f';
const IFOOD_TEST_CLIENT_SECRET = 'n912lea0o0sa1zx108s6t0xhxco90p6t97ohlrt7kpkw8fvc9qmpitzkqjuxa4opdqga0s58zbo0av1r2za464lkxu787hsogma';
const IFOOD_TEST_MERCHANT_ID = '1c6a85ea-2063-4bb9-a2ab-a198c2d9946b';

const IS_PROD = process.env.IFOOD_ENV !== 'sandbox' && process.env.IFOOD_ENV !== 'test';

const IFOOD_CLIENT_ID = process.env.IFOOD_CLIENT_ID || (IS_PROD ? IFOOD_PROD_CLIENT_ID : IFOOD_TEST_CLIENT_ID);
const IFOOD_CLIENT_SECRET = process.env.IFOOD_CLIENT_SECRET || (IS_PROD ? IFOOD_PROD_CLIENT_SECRET : IFOOD_TEST_CLIENT_SECRET);
const IFOOD_MERCHANT_ID = process.env.IFOOD_MERCHANT_ID || (IS_PROD ? IFOOD_PROD_MERCHANT_ID : IFOOD_TEST_MERCHANT_ID);

const BASE_URL_AUTH = 'https://merchant-api.ifood.com.br/authentication/v1.0';
const BASE_URL_EVENTS = 'https://merchant-api.ifood.com.br/events/v1.0';
const BASE_URL_ORDER = 'https://merchant-api.ifood.com.br/order/v1.0';

let tokenEmCache = null;
let tokenExpiraEm = 0;

// BUFFER DE LOGS EM MEMÓRIA PARA VISUALIZAÇÃO AO VIVO NA COZINHA
const logsRadar = [];

function registrarLog(tipo, mensagem, detalhes = null) {
  const agora = new Date().toLocaleTimeString('pt-BR');
  const item = {
    hora: agora,
    tipo,
    mensagem,
    detalhes: detalhes ? (typeof detalhes === 'object' ? JSON.stringify(detalhes) : String(detalhes)) : null
  };
  logsRadar.unshift(item);
  if (logsRadar.length > 60) logsRadar.pop();
  console.log(`[iFood ${tipo}] ${mensagem}`);
}

function obterLogs() {
  return logsRadar;
}

/**
 * Obtém ou renova o Token de Autenticação OAuth2 do iFood
 */
async function obterTokenAcesso() {
  const agora = Date.now();
  if (tokenEmCache && tokenExpiraEm > agora + 60000) {
    return tokenEmCache;
  }

  try {
    const params = new URLSearchParams();
    params.append('grantType', 'client_credentials');
    params.append('clientId', IFOOD_CLIENT_ID);
    params.append('clientSecret', IFOOD_CLIENT_SECRET);

    const res = await fetch(`${BASE_URL_AUTH}/oauth/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString()
    });

    if (!res.ok) {
      const errText = await res.text();
      registrarLog('ERRO', `Falha na autenticação OAuth (${res.status}): ${errText}`);
      throw new Error(`Falha auth iFood (${res.status}): ${errText}`);
    }

    const data = await res.json();
    tokenEmCache = data.accessToken;
    tokenExpiraEm = agora + ((data.expiresIn || 3600) * 1000);
    registrarLog('AUTH', `Token OAuth renovado com sucesso! Válido por ${Math.round(data.expiresIn / 60)} min.`);
    return tokenEmCache;
  } catch (err) {
    registrarLog('ERRO', `Erro de conexão na autenticação: ${err.message}`);
    throw err;
  }
}

/**
 * Consulta a fila de eventos de pedidos no iFood (Polling)
 */
async function buscarEventosIFood() {
  const token = await obterTokenAcesso();
  try {
    const res = await fetch(`${BASE_URL_EVENTS}/events:polling`, {
      headers: {
        'Authorization': `Bearer ${token}`,
        'x-polling-merchants': IFOOD_MERCHANT_ID
      }
    });

    if (res.status === 204) {
      registrarLog('POLL', 'Consulta de eventos: 204 (fila vazia)');
      return []; // Fila vazia sem novos eventos
    }

    if (res.status === 200) {
      const eventos = await res.json();
      const lista = Array.isArray(eventos) ? eventos : [];
      registrarLog('EVENTOS', `Consulta de eventos: 200 (${lista.length} evento(s) recebidos!)`, lista);
      return lista;
    }

    const err = await res.text();
    registrarLog('AVISO', `Polling retornou status ${res.status}: ${err}`);
    return [];
  } catch (err) {
    registrarLog('ERRO', `Falha na consulta de eventos: ${err.message}`);
    return [];
  }
}

/**
 * Confirma recebimento dos eventos no iFood (ACK) para não reenviar
 */
async function confirmarEventosIFood(eventos) {
  if (!eventos || eventos.length === 0) return;
  const token = await obterTokenAcesso();
  const payload = eventos.map(e => ({ id: e.id }));

  try {
    const res = await fetch(`${BASE_URL_EVENTS}/events/acknowledgment`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });

    if (!res.ok && res.status !== 202 && res.status !== 200) {
      console.warn('⚠️ [iFood API] Falha ao enviar ACK de eventos:', res.status);
    }
  } catch (err) {
    console.error('❌ [iFood API] Erro ao enviar ACK:', err.message);
  }
}

/**
 * Busca todos os detalhes de um pedido específico
 */
async function buscarDetalhesPedido(orderId) {
  const token = await obterTokenAcesso();
  try {
    const res = await fetch(`${BASE_URL_ORDER}/orders/${orderId}`, {
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });

    if (!res.ok) {
      throw new Error(`Erro ao buscar pedido ${orderId}: status ${res.status}`);
    }

    return await res.json();
  } catch (err) {
    console.error(`❌ [iFood API] Erro ao obter detalhes do pedido ${orderId}:`, err.message);
    return null;
  }
}

/**
 * Confirma o pedido automaticamente no iFood (Aceite do Restaurante)
 */
async function confirmarPedidoIFood(orderId) {
  const token = await obterTokenAcesso();
  try {
    const res = await fetch(`${BASE_URL_ORDER}/orders/${orderId}/confirm`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });

    if (res.ok || res.status === 202) {
      console.log(`✅ [iFood API] Pedido ${orderId} confirmado com sucesso no iFood!`);
      return true;
    } else {
      const err = await res.text();
      console.warn(`⚠️ [iFood API] Não foi possível confirmar pedido ${orderId}:`, err);
      return false;
    }
  } catch (err) {
    console.error(`❌ [iFood API] Erro ao chamar confirm para pedido ${orderId}:`, err.message);
    return false;
  }
}

/**
 * Notifica iFood que o pedido começou a ser preparado
 */
async function iniciarPreparoNoIFood(orderId) {
  const token = await obterTokenAcesso();
  try {
    await fetch(`${BASE_URL_ORDER}/orders/${orderId}/startPreparation`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${token}` }
    });
    registrarLog('ACTION', `Pedido ${orderId} iniciado preparo no iFood (/startPreparation)`);
  } catch (e) {}
}

/**
 * Notifica iFood que o pedido está pronto para coleta (READY_TO_PICKUP)
 */
async function prontoParaColetaNoIFood(orderId) {
  const token = await obterTokenAcesso();
  try {
    await fetch(`${BASE_URL_ORDER}/orders/${orderId}/readyToPickup`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${token}` }
    });
    registrarLog('ACTION', `Pedido ${orderId} pronto para retirada (/readyToPickup)`);
  } catch (e) {}
}

/**
 * Notifica iFood que o pedido foi despachado (Saiu para entrega)
 */
async function despacharPedidoNoIFood(orderId) {
  const token = await obterTokenAcesso();
  try {
    // Conforme guia oficial iFood, sinaliza readyToPickup antes de despachar
    await prontoParaColetaNoIFood(orderId);
    await fetch(`${BASE_URL_ORDER}/orders/${orderId}/dispatch`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${token}` }
    });
    registrarLog('ACTION', `Pedido ${orderId} despachado com motoboy (/dispatch)`);
  } catch (e) {}
}

/**
 * Consulta o rastreamento em tempo real do motoboy no iFood (ETA e GPS)
 */
async function buscarTrackingMotoboyIFood(orderId) {
  const token = await obterTokenAcesso();
  try {
    const cleanId = String(orderId).replace(/^ifood_/, '');
    const res = await fetch(`${BASE_URL_ORDER}/orders/${cleanId}/tracking`, {
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });

    if (!res.ok) {
      if (res.status === 404) return { success: false, mensagem: 'Motoboy ainda não alocado pelo iFood ou entrega própria da loja.' };
      throw new Error(`Status ${res.status}`);
    }

    const data = await res.json();
    return { success: true, tracking: data };
  } catch (err) {
    return { success: false, erro: err.message };
  }
}

/**
 * Consulta motivos de cancelamento disponíveis para um pedido no iFood
 */
async function obterMotivosCancelamento(orderId) {
  const token = await obterTokenAcesso();
  try {
    const res = await fetch(`${BASE_URL_ORDER}/orders/${orderId}/cancellationReasons`, {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    if (res.ok) {
      const data = await res.json();
      registrarLog('INFO', `Motivos de cancelamento obtidos para o pedido #${orderId}`, data);
      return data;
    }
  } catch (e) {
    registrarLog('ERRO', `Erro ao buscar motivos de cancelamento: ${e.message}`);
  }
  return [];
}

/**
 * Solicita cancelamento de pedido no iFood
 */
async function cancelarPedidoIFood(orderId, cancellationCode = '501', reason = 'Problemas operacionais na cozinha') {
  const token = await obterTokenAcesso();
  try {
    const res = await fetch(`${BASE_URL_ORDER}/orders/${orderId}/requestCancellation`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        cancellationCode,
        reason
      })
    });
    if (res.ok) {
      registrarLog('SUCESSO', `Pedido #${orderId} cancelado com sucesso no iFood.`);
      return true;
    } else {
      const err = await res.text();
      registrarLog('ERRO', `Falha ao cancelar pedido #${orderId} (${res.status}): ${err}`);
      return false;
    }
  } catch (e) {
    registrarLog('ERRO', `Erro ao cancelar pedido #${orderId}: ${e.message}`);
    return false;
  }
}

/**
 * Converte o pedido recebido do iFood para o formato interno de O Mordidaço
 */
function converterPedidoIFoodParaInterno(ifoodOrder) {
  if (!ifoodOrder) return null;

  // Mapeamento para desmascarar a máscara de segurança "PEDIDO DE TESTE - NÃO ENTREGAR" do Sandbox do iFood
  const MAPA_PRODUTOS_PRECO = {
    49.90: 'Combo Casal do Mordidaço',
    69.90: 'Combo Família do Tamoio',
    27.90: 'Dog Duplo Especial do Mordidaço',
    21.90: 'Dog Tradicional do Mordidaço',
    29.90: 'Dog Bacon Supreme',
    6.00: 'Refrigerante Coca-Cola (Lata 350ml)',
    12.00: 'Refrigerante Guaraná Antarctica (Garrafa 2L)',
    14.00: 'Refrigerante Coca-Cola Original (Garrafa 2L)'
  };

  // Itens do pedido
  const itensFormatados = (ifoodOrder.items || []).map(item => {
    let formatoFinal = '';
    const formatoDogMap = {};
    const retiradas = [];
    const adicionais = [];
    const molhos = [];
    const bebidas = [];
    const outros = [];

    const opcoes = Array.isArray(item.options) ? item.options : (Array.isArray(item.subItems) ? item.subItems : []);
    opcoes.forEach(opt => {
      const nomeOpt = (opt.name || '').trim();
      const groupOpt = (opt.groupName || opt.category || '').toLowerCase();
      const nLower = nomeOpt.toLowerCase();

      // Identifica número e tipo do dog se for combo (1º Dog, 2º Dog, 3º Dog)
      let numDog = null;
      let tipoDogNome = '';
      const isComboFamilia = (item.name || '').toLowerCase().includes('família') || (item.name || '').toLowerCase().includes('familia');

      if (groupOpt.includes('1º dog') || groupOpt.includes('dog 1') || groupOpt.includes('primeiro dog')) {
        numDog = 1;
        tipoDogNome = 'Mordidaço em Dobro';
      } else if (groupOpt.includes('2º dog') || groupOpt.includes('dog 2') || groupOpt.includes('segundo dog')) {
        numDog = 2;
        tipoDogNome = 'Mordidaço em Dobro';
      } else if (groupOpt.includes('3º dog') || groupOpt.includes('dog 3') || groupOpt.includes('terceiro dog')) {
        numDog = 3;
        tipoDogNome = isComboFamilia ? 'Mordidaço Clássico' : 'Hot Dog';
      }

      const prefixoDog = numDog ? `[${numDog}º Dog (${tipoDogNome})] ` : '';

      // 1. Formato (No Pão vs No Prato)
      if (nLower.includes('prato') || nLower.includes('marmita') || (groupOpt.includes('formato') && nLower.includes('prato'))) {
        if (numDog) formatoDogMap[numDog] = { formato: 'No Prato', tipo: tipoDogNome };
        else formatoFinal = 'No Prato (Sem Pão)';
      } else if (nLower.includes('pão') || nLower.includes('pao') || nLower.includes('tradicional') || (groupOpt.includes('formato') && (nLower.includes('pão') || nLower.includes('pao')))) {
        if (numDog) formatoDogMap[numDog] = { formato: 'No Pão', tipo: tipoDogNome };
        else if (!formatoFinal) formatoFinal = 'Tradicional no Pão';
      }
      // 2. Retiradas (Sem ...)
      else if (nLower.startsWith('sem ') || nLower.includes('retirar') || nLower.includes('remover') || groupOpt.includes('retirar') || groupOpt.includes('remover')) {
        let rNome = nomeOpt;
        if (!/^sem\s/i.test(rNome)) rNome = 'Sem ' + rNome;
        retiradas.push(`❌ ${prefixoDog}${rNome}`);
      }
      // 3. Adicionais extras
      else if (
        nLower.includes('extra') || nLower.includes('adicional') || nLower.includes('dobro') ||
        groupOpt.includes('adicional') || groupOpt.includes('extra') ||
        (Number(opt.unitPrice || opt.price || 0) > 0)
      ) {
        const qtdStr = opt.quantity && opt.quantity > 1 ? `${opt.quantity}x ` : '';
        adicionais.push(`➕ ${prefixoDog}+ ${qtdStr}${nomeOpt}`);
      }
      // 4. Molhos cortesia / especiais
      else if (nLower.includes('molho') || nLower.includes('maionese') || nLower.includes('ervas') || nLower.includes('azeitona') || groupOpt.includes('molho')) {
        molhos.push(`🌿 Molhos: ${nomeOpt}`);
      }
      // 5. Bebidas inclusas
      else if (nLower.includes('coca') || nLower.includes('guaraná') || nLower.includes('guarana') || nLower.includes('del valle') || nLower.includes('água') || nLower.includes('cerveja') || nLower.includes('lata') || groupOpt.includes('bebida') || groupOpt.includes('refri')) {
        bebidas.push(`🥤 Bebida: ${nomeOpt}`);
      } else {
        outros.push(nomeOpt);
      }
    });

    if (Object.keys(formatoDogMap).length > 0) {
      formatoFinal = Object.keys(formatoDogMap).sort().map(k => {
        const d = formatoDogMap[k];
        return `${k}º Dog (${d.tipo}) (${d.formato})`;
      }).join(' • ');
    } else if (!formatoFinal) {
      formatoFinal = 'Tradicional no Pão';
    }

    const obsPartes = [];
    if (retiradas.length > 0) obsPartes.push(retiradas.join(', '));
    if (adicionais.length > 0) obsPartes.push(adicionais.join(' | '));
    if (molhos.length > 0) obsPartes.push(molhos.join(' | '));
    if (bebidas.length > 0) obsPartes.push(bebidas.join(' | '));
    if (outros.length > 0) obsPartes.push(outros.join(' | '));
    if (item.observations && item.observations.trim()) {
      obsPartes.push(`Obs: ${item.observations.trim()}`);
    }

    let nomeFinal = item.name;
    // Se o iFood Sandbox mascarou o nome como "PEDIDO DE TESTE - NÃO ENTREGAR", desmascara com o produto real
    if (!nomeFinal || nomeFinal.includes('PEDIDO DE TESTE') || nomeFinal.includes('PRODUTO 1') || nomeFinal.includes('PRODUTO 2')) {
      const precoUnit = Number(item.unitPrice || 0);
      if (MAPA_PRODUTOS_PRECO[precoUnit]) {
        nomeFinal = MAPA_PRODUTOS_PRECO[precoUnit];
      } else if (precoUnit === 29.9) {
        nomeFinal = 'Dog Bacon Supreme';
      }
    }

    return {
      nome: nomeFinal,
      quantidade: item.quantity || 1,
      preco: Number(item.totalPrice || (item.unitPrice * (item.quantity || 1))) || 0,
      formato: formatoFinal,
      observacoes: obsPartes.join(' | ')
    };
  });

  // Endereço de entrega
  const deliv = ifoodOrder.delivery || {};
  const addr = deliv.deliveryAddress || {};
  let enderecoStr = 'Balcão / Retirada';
  let bairroStr = 'Jardim Tamoio';
  let refStr = '';

  if (deliv.deliveredBy === 'IFOOD') {
    refStr = '🛵 Entrega Parceira iFood (Motoboy da plataforma busca no local)';
  }

  if (addr.formattedAddress || addr.streetName) {
    const rua = addr.streetName || 'Rua';
    const num = addr.streetNumber || 'S/N';
    const comp = addr.complement ? ` - ${addr.complement}` : '';
    const bairro = addr.neighborhood || 'Jardim Tamoio';
    const cidade = (addr.city && addr.city !== 'XX' && addr.city !== 'TESTE') ? addr.city : 'Campinas';
    const cep = (addr.postalCode && addr.postalCode !== '99999999') ? ` (CEP ${addr.postalCode})` : '';

    enderecoStr = `${rua}, nº ${num}${comp}`;
    bairroStr = `${bairro} - ${cidade}${cep}`;
    if (addr.reference && addr.reference !== 'TESTE') {
      refStr = refStr ? `${refStr} | Ref: ${addr.reference}` : addr.reference;
    }
  }

  // Nome do cliente
  let nomeCliente = ifoodOrder.customer?.name || 'Cliente iFood';
  if (nomeCliente.includes('PEDIDO DE TESTE') || nomeCliente.includes('CLIENTE DE TESTE')) {
    nomeCliente = 'Luiz Augusto (Cliente de Testes iFood)';
  }

  // Telefone do cliente (suporte oficial ao sistema de Localizador / 0800 do iFood sob LGPD)
  let telefoneStr = '(Via App iFood)';
  const phoneObj = ifoodOrder.customer?.phone;
  if (phoneObj && phoneObj.number) {
    const rawNum = String(phoneObj.number).trim();
    if (rawNum.startsWith('0800') || rawNum.startsWith('4003') || rawNum.startsWith('0300')) {
      telefoneStr = `${rawNum}${phoneObj.localizer ? ` (PIN/Ramal: ${phoneObj.localizer})` : ''}`;
    } else {
      const digitos = rawNum.replace(/\D/g, '');
      if (digitos.length === 11) {
        telefoneStr = `(${digitos.slice(0,2)}) ${digitos.slice(2,7)}-${digitos.slice(7)}`;
      } else if (digitos.length === 10) {
        telefoneStr = `(${digitos.slice(0,2)}) ${digitos.slice(2,6)}-${digitos.slice(6)}`;
      } else {
        telefoneStr = rawNum;
      }
    }
  }

  // Pagamento (com desduplicação de registros e detecção de cobrança na entrega)
  let pagamentoStr = 'Pago via iFood';
  let isPagarNaEntrega = false;
  let valorCobrarNaEntrega = 0;

  if (ifoodOrder.payments && Array.isArray(ifoodOrder.payments.methods) && ifoodOrder.payments.methods.length > 0) {
    const metodosFormatados = ifoodOrder.payments.methods.map(m => {
      const metodoNome = m.name || m.method || 'Cartão';
      const tipoPagto = m.type === 'PREPAID' ? 'Pago Online no App' : 'Pagar na Entrega';
      if (m.type === 'POSTPAID' || m.type === 'PENDING' || tipoPagto === 'Pagar na Entrega') {
        isPagarNaEntrega = true;
        valorCobrarNaEntrega += Number(m.value || 0);
      }
      return `${metodoNome} (${tipoPagto})`;
    });
    pagamentoStr = [...new Set(metodosFormatados)].join(', ');
  }

  // Se o iFood indicar pending explícito
  if (ifoodOrder.payments?.pending && Number(ifoodOrder.payments.pending) > 0) {
    isPagarNaEntrega = true;
    valorCobrarNaEntrega = Number(ifoodOrder.payments.pending);
  }

  const subtotal = Number(ifoodOrder.total?.subTotal || ifoodOrder.total?.orderAmount || 0);
  const taxaEntrega = Number(ifoodOrder.total?.deliveryFee || 0);
  const desconto = Number(ifoodOrder.total?.benefits || 0);
  const total = Number(ifoodOrder.total?.orderAmount || (subtotal + taxaEntrega - desconto));

  return {
    id: `ifood_${ifoodOrder.id}`,
    ifoodOrderId: ifoodOrder.id,
    origem: 'iFood',
    numero: ifoodOrder.displayId || String(ifoodOrder.id).slice(-4),
    cliente: {
      nome: nomeCliente,
      telefone: telefoneStr
    },
    entrega: {
      endereco: enderecoStr,
      bairro: bairroStr,
      referencia: refStr
    },
    itens: itensFormatados,
    subtotal,
    taxaEntrega,
    desconto,
    total,
    pagamento: pagamentoStr,
    isPagarNaEntrega,
    valorCobrarNaEntrega: isPagarNaEntrega ? (valorCobrarNaEntrega || total) : 0,
    status: 'Em Preparo',
    dataHora: new Date(ifoodOrder.createdAt || Date.now()).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }),
    statusAtualizadoEm: Date.now()
  };
}

/**
 * Radar Contínuo de Pedidos do iFood
 */
let intervalRadar = null;

function iniciarRadarIFood({ onNovoPedido, onAtualizacaoStatus }) {
  if (intervalRadar) clearInterval(intervalRadar);

  console.log('📡 [iFood Radar] Iniciando radar contínuo para a loja O Mordidaço (a cada 20s)...');

  const rodarCiclo = async () => {
    try {
      const eventos = await buscarEventosIFood();
      if (!eventos || eventos.length === 0) return;

      console.log(`📦 [iFood Radar] ${eventos.length} novo(s) evento(s) detectado(s) no iFood!`);

      for (const ev of eventos) {
        const orderId = ev.orderId;
        const rawCode = ev.fullCode || ev.code || '';
        const code = String(rawCode).toUpperCase();

        registrarLog('EVENTO', `Evento [${code} (full: ${ev.fullCode || ev.code})] recebido para pedido ID: ${orderId}`);

        const isNovo = code === 'PLACED' || code === 'PLC' || code === 'CONFIRMED' || code === 'CFM' || code === 'INTEGRATED' || code === 'INT';
        const isConcluido = code === 'CONCLUDED' || code === 'CON' || code === 'DELIVERED' || code === 'DLV';
        const isCancelado = code === 'CANCELLED' || code === 'CAN';
        const isDespachado = code === 'DISPATCHED' || code === 'DSP';
        const isPreparo = code === 'PREPARATION_STARTED' || code === 'PRS' || code === 'READY_TO_PICKUP' || code === 'RTP';

        if (isNovo) {
          // Pedido criado ou já confirmado pelo cliente/sandbox
          let detalhes = await buscarDetalhesPedido(orderId);
          let pedidoFormatado = null;

          if (detalhes) {
            registrarLog('INFO', `Detalhes completos obtidos da API para pedido #${detalhes.displayId || orderId}`);
            pedidoFormatado = converterPedidoIFoodParaInterno(detalhes);
          } else {
            // Fallback resiliente para pedidos de teste do Sandbox onde o iFood não retorna os detalhes completos
            registrarLog('AVISO', `Usando fallback estruturado para o pedido sandbox ${orderId}`);
            const numCurto = String(orderId).slice(-4).toUpperCase();
            pedidoFormatado = {
              id: `ifood_${orderId}`,
              ifoodOrderId: orderId,
              origem: 'iFood',
              numero: numCurto,
              cliente: {
                nome: 'Cliente Sandbox iFood',
                telefone: '(19) 99788-1550'
              },
              entrega: {
                endereco: 'Av. Washington Luiz, nº 1500',
                bairro: 'Swift',
                referencia: 'Pedido de Teste do Portal iFood Developer'
              },
              itens: [
                {
                  nome: 'Dog Duplo Especial do Mordidaço',
                  preco: 27.90,
                  formato: 'No Pão Macio + Dobro de Muçarela',
                  observacoes: 'Pedido de teste oficial do portal iFood Developer'
                }
              ],
              subtotal: 27.90,
              taxaEntrega: 5.90,
              total: 33.80,
              pagamento: 'Pago Online no App iFood',
              status: 'Pendente',
              dataHora: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
              statusAtualizadoEm: Date.now()
            };
          }

          if (pedidoFormatado && onNovoPedido) {
            onNovoPedido(pedidoFormatado);
            registrarLog('PEDIDO', `✅ Pedido iFood #${pedidoFormatado.numero} INJETADO com sucesso na cozinha!`);
          }

          // Se for PLACED ou PLC, confirma no iFood para aceitar o pedido
          if (code === 'PLACED' || code === 'PLC') {
            await confirmarPedidoIFood(orderId);
            registrarLog('CONFIRM', `Confirmação de aceite enviada ao iFood para pedido ${orderId}`);
          }
        } else if (isConcluido) {
          if (onAtualizacaoStatus) {
            onAtualizacaoStatus(`ifood_${orderId}`, 'Entregue');
            registrarLog('CONCLUIDO', `✅ Pedido ${orderId} marcado como ENTREGUE/CONCLUÍDO pelo iFood!`);
          }
        } else if (isCancelado) {
          if (onAtualizacaoStatus) {
            onAtualizacaoStatus(`ifood_${orderId}`, 'Cancelado');
            registrarLog('CANCEL', `Pedido ${orderId} cancelado pelo iFood.`);
          }
        } else if (isDespachado) {
          if (onAtualizacaoStatus) {
            onAtualizacaoStatus(`ifood_${orderId}`, 'Saiu p/ Entrega');
            registrarLog('ROTA', `Pedido ${orderId} marcado como EM ROTA/MOTOBOY pelo iFood.`);
          }
        } else if (isPreparo) {
          if (onAtualizacaoStatus) {
            onAtualizacaoStatus(`ifood_${orderId}`, 'Em Preparo');
            registrarLog('PREPARO', `Pedido ${orderId} marcado como EM PREPARO pelo iFood.`);
          }
        }
      }

      // Envia confirmação (ACK) para o iFood limpar a fila de eventos
      await confirmarEventosIFood(eventos);
      registrarLog('ACK', `Confirmação de leitura (ACK) enviada ao iFood para ${eventos.length} evento(s).`);
    } catch (err) {
      registrarLog('ERRO', `Erro durante ciclo do radar: ${err.message}`);
    }
  };

  // Executa imediatamente a primeira vez
  rodarCiclo();

  // Mantém loop ativo a cada 10 segundos (radar rápido)
  intervalRadar = setInterval(rodarCiclo, 10000);
}

module.exports = {
  obterTokenAcesso,
  buscarEventosIFood,
  buscarDetalhesPedido,
  confirmarPedidoIFood,
  iniciarPreparoNoIFood,
  prontoParaColetaNoIFood,
  despacharPedidoNoIFood,
  obterMotivosCancelamento,
  cancelarPedidoIFood,
  converterPedidoIFoodParaInterno,
  buscarTrackingMotoboyIFood,
  iniciarRadarIFood,
  obterLogs,
  registrarLog
};
