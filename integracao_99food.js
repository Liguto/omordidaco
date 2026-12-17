/**
 * Módulo de Integração Oficial com a API da 99Food (DiDi Food Open API)
 * Loja: O Mordidaço - Hot-Dogueria Artesanal
 */

const FOOD99_APP_ID = process.env.FOOD99_APP_ID || '5764607545191172268';
const FOOD99_APP_SECRET = process.env.FOOD99_APP_SECRET || 'd706e3190a17c3488ee5074a6af5e628';
const FOOD99_APP_SHOP_ID = process.env.FOOD99_APP_SHOP_ID || 'mordidaco_tamoio_1';

const BASE_URL_99 = 'https://openapi.99food.com';

let tokenEmCache99 = null;
let tokenExpiraEm99 = 0;

// BUFFER DE LOGS EM MEMÓRIA PARA A COZINHA
const logs99Food = [];

function registrarLog99(tipo, mensagem, detalhes = null) {
  const agora = new Date().toLocaleTimeString('pt-BR');
  const item = {
    hora: agora,
    tipo,
    mensagem,
    detalhes: detalhes ? (typeof detalhes === 'object' ? JSON.stringify(detalhes) : String(detalhes)) : null
  };
  logs99Food.unshift(item);
  if (logs99Food.length > 60) logs99Food.pop();
  console.log(`[99Food ${tipo}] ${mensagem}`);
}

function obterLogs99() {
  return logs99Food;
}

/**
 * Obtém ou renova o AuthToken da loja na 99Food
 * Implementa auto-refresh recomendado pela DiDi
 */
async function obterTokenAcesso99() {
  const agora = Date.now();
  if (tokenEmCache99 && tokenExpiraEm99 > agora + 60000) {
    return tokenEmCache99;
  }

  try {
    let url = `${BASE_URL_99}/v1/auth/authtoken/get?app_id=${FOOD99_APP_ID}&app_secret=${FOOD99_APP_SECRET}&app_shop_id=${FOOD99_APP_SHOP_ID}`;
    let res = await fetch(url);
    if (!res.ok) {
      const errText = await res.text();
      registrarLog99('ERRO', `Falha ao obter token 99Food (${res.status}): ${errText}`);
      return null;
    }

    let data = await res.json();

    // Se o token estiver expirado (errno 10102 ou 10100), chama o Refresh da DiDi
    if (data.errno === 10102 || data.errno === 10100) {
      registrarLog99('INFO', 'Renovando token expirado da 99Food via /refresh...');
      const urlRefresh = `${BASE_URL_99}/v1/auth/authtoken/refresh?app_id=${FOOD99_APP_ID}&app_secret=${FOOD99_APP_SECRET}&app_shop_id=${FOOD99_APP_SHOP_ID}`;
      await fetch(urlRefresh);

      // Busca o token renovado
      res = await fetch(url);
      data = await res.json();
    }

    if (data.errno === 0 && data.data && data.data.auth_token) {
      tokenEmCache99 = data.data.auth_token;
      tokenExpiraEm99 = (data.data.token_expiration_time * 1000) || (Date.now() + 900000);
      registrarLog99('INFO', 'Token de autenticação 99Food atualizado com sucesso.');
      return tokenEmCache99;
    } else {
      registrarLog99('AVISO', `Resposta inesperada na autenticação 99Food: ${data.errmsg || 'Desconhecido'}`);
      return null;
    }
  } catch (err) {
    registrarLog99('ERRO', `Erro de rede ao conectar à 99Food: ${err.message}`);
    return null;
  }
}

/**
 * Confirma o pedido na API da 99Food (Move para Em Preparo)
 */
async function confirmarPedido99(orderId) {
  try {
    const token = await obterTokenAcesso99();
    if (!token) return false;

    const res = await fetch(`${BASE_URL_99}/v1/order/order/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        auth_token: token,
        order_id: String(orderId)
      })
    });

    const data = await res.json();
    if (data.errno === 0) {
      registrarLog99('SUCESSO', `Pedido 99Food #${orderId} confirmado na API.`);
      return true;
    } else {
      registrarLog99('ERRO', `Falha ao confirmar pedido 99Food #${orderId}: ${data.errmsg}`);
      return false;
    }
  } catch (err) {
    registrarLog99('ERRO', `Erro ao confirmar pedido 99Food #${orderId}: ${err.message}`);
    return false;
  }
}

/**
 * Informa que o pedido está pronto para coleta (Despacha motoboy da 99)
 */
async function marcarPedidoPronto99(orderId) {
  try {
    const token = await obterTokenAcesso99();
    if (!token) return false;

    const url = `${BASE_URL_99}/v1/order/order/ready?auth_token=${encodeURIComponent(token)}&order_id=${encodeURIComponent(String(orderId))}`;
    const res = await fetch(url);
    const data = await res.json();

    if (data.errno === 0) {
      registrarLog99('SUCESSO', `Pedido 99Food #${orderId} marcado como PRONTO para o motoboy.`);
      return true;
    } else {
      registrarLog99('ERRO', `Falha ao marcar pedido 99Food #${orderId} como pronto: ${data.errmsg}`);
      return false;
    }
  } catch (err) {
    registrarLog99('ERRO', `Erro ao marcar pedido 99Food #${orderId} como pronto: ${err.message}`);
    return false;
  }
}

/**
 * Informa que o pedido foi entregue (somente para entrega própria da loja)
 */
async function marcarPedidoEntregue99(orderId) {
  try {
    const token = await obterTokenAcesso99();
    if (!token) return false;

    const url = `${BASE_URL_99}/v1/order/order/delivered?auth_token=${encodeURIComponent(token)}&order_id=${encodeURIComponent(String(orderId))}`;
    const res = await fetch(url);
    const data = await res.json();

    if (data.errno === 0) {
      registrarLog99('SUCESSO', `Pedido 99Food #${orderId} finalizado como ENTREGUE.`);
      return true;
    }
    return false;
  } catch (err) {
    registrarLog99('ERRO', `Erro ao finalizar pedido 99Food #${orderId}: ${err.message}`);
    return false;
  }
}

/**
 * Converte o payload de pedido da 99Food (OrderModel) para o formato interno do KDS O Mordidaço
 */
function converterPedido99ParaInterno(rawOrder) {
  if (!rawOrder) return null;
  const order99 = rawOrder.order_info || (rawOrder.data && rawOrder.data.order_info) || rawOrder.data || rawOrder;
  const orderId = String(
    rawOrder.exact_order_id ||
    (rawOrder.data && rawOrder.data.exact_order_id) ||
    (rawOrder.order_info && rawOrder.order_info.exact_order_id) ||
    (order99 && order99.exact_order_id) ||
    order99.order_id ||
    rawOrder.order_id ||
    Date.now()
  );
  const orderIndex = String(
    rawOrder.exact_order_index ||
    (rawOrder.data && rawOrder.data.exact_order_index) ||
    (order99 && order99.exact_order_index) ||
    order99.order_index ||
    rawOrder.order_index ||
    ''
  );

  // Converte itens e adicionais
  const itensFormatados = (order99.order_items || rawOrder.order_items || []).map(item => {
    let precoUnit = (item.total_price || item.sku_price || 0) / 100;

    let formatoFinal = '';
    const formatoDogMap = {};
    const retiradas = [];
    const adicionais = [];
    const molhos = [];
    const bebidas = [];
    const outros = [];

    const subItens = Array.isArray(item.sub_item_list) ? item.sub_item_list : [];
    subItens.forEach(opt => {
      const nomeOpt = (opt.name || opt.app_item_id || '').trim();
      const nLower = nomeOpt.toLowerCase();
      const appId = (opt.app_item_id || '').toLowerCase();

      // Identifica número e tipo do dog se for combo (1º Dog, 2º Dog, 3º Dog)
      let numDog = null;
      let tipoDogNome = '';
      const isComboFamilia = (item.name || '').toLowerCase().includes('família') || (item.name || '').toLowerCase().includes('familia');

      if (nLower.includes('1º dog') || nLower.includes('dog 1') || appId.includes('dog1')) {
        numDog = 1;
        tipoDogNome = 'Mordidaço em Dobro';
      } else if (nLower.includes('2º dog') || nLower.includes('dog 2') || appId.includes('dog2')) {
        numDog = 2;
        tipoDogNome = 'Mordidaço em Dobro';
      } else if (nLower.includes('3º dog') || nLower.includes('dog 3') || appId.includes('dog3')) {
        numDog = 3;
        tipoDogNome = isComboFamilia ? 'Mordidaço Clássico' : 'Hot Dog';
      }

      const prefixoDog = numDog ? `[${numDog}º Dog (${tipoDogNome})] ` : '';

      if (nLower.includes('prato') || nLower.includes('marmita') || appId.includes('prato')) {
        if (numDog) formatoDogMap[numDog] = { formato: 'No Prato', tipo: tipoDogNome };
        else formatoFinal = 'No Prato (Sem Pão)';
      } else if (nLower.includes('pão') || nLower.includes('pao') || nLower.includes('tradicional') || appId.includes('pao')) {
        if (numDog) formatoDogMap[numDog] = { formato: 'No Pão', tipo: tipoDogNome };
        else if (!formatoFinal) formatoFinal = 'Tradicional no Pão';
      } else if (nLower.startsWith('sem ') || nLower.includes('retirar') || nLower.includes('remover')) {
        let rNome = nomeOpt;
        if (!/^sem\s/i.test(rNome)) rNome = 'Sem ' + rNome;
        retiradas.push(`❌ ${prefixoDog}${rNome}`);
      } else if (nLower.includes('extra') || nLower.includes('adicional') || nLower.includes('dobro') || appId.startsWith('add_') || (Number(opt.price || 0) > 0)) {
        const qtdStr = opt.amount && opt.amount > 1 ? `${opt.amount}x ` : '';
        adicionais.push(`➕ ${prefixoDog}+ ${qtdStr}${nomeOpt}`);
      } else if (nLower.includes('molho') || nLower.includes('maionese') || nLower.includes('verde') || nLower.includes('azeitona')) {
        molhos.push(`🌿 Molhos: ${nomeOpt}`);
      } else if (nLower.includes('coca') || nLower.includes('guaraná') || nLower.includes('guarana') || nLower.includes('del valle') || nLower.includes('água') || nLower.includes('cerveja') || nLower.includes('lata')) {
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
    if (item.remark && item.remark.trim()) {
      obsPartes.push(`Obs: ${item.remark.trim()}`);
    }

    return {
      id: item.app_item_id || '99_item',
      nome: item.name || 'Cachorro Quente 99Food',
      formato: formatoFinal,
      preco: precoUnit,
      quantidade: item.amount || 1,
      observacoes: obsPartes.join(' | ')
    };
  });

  // Endereço de entrega
  const end = order99.receive_address || rawOrder.receive_address || {};
  const enderecoFormatado = end.poi_address ? `${end.poi_address}, nº ${end.house_number || 'S/N'}` : (end.name ? `Cliente: ${end.name}` : 'Entrega parceira 99Food');
  const bairroFormatado = end.poi_display_name || end.district || 'Campinas - SP';

  // Valores financeiros (convertidos de centavos para reais)
  const priceObj = order99.price || rawOrder.price || {};
  let subtotal = 0;
  if (priceObj.order_price && priceObj.order_price > 0) {
    subtotal = priceObj.order_price / 100;
  } else {
    subtotal = itensFormatados.reduce((sum, it) => sum + (it.preco * it.quantidade), 0);
  }

  let taxaEntrega = 0;
  if (priceObj.delivery_price && priceObj.delivery_price > 0) {
    taxaEntrega = priceObj.delivery_price / 100;
  }

  let total = 0;
  if (priceObj.real_price && priceObj.real_price > 0) {
    total = priceObj.real_price / 100;
  } else if (priceObj.real_pay_price && priceObj.real_pay_price > 0) {
    total = priceObj.real_pay_price / 100;
  } else if (order99.total_price && order99.total_price > 0) {
    total = order99.total_price / 100;
  } else {
    total = subtotal + taxaEntrega;
  }

  // Pagamento: se entrega pela 99, a loja sempre recebe digitalmente online
  const isEntrega99 = order99.delivery_type === 1;
  const pagtoLabel = isEntrega99 ? '99Food Online (Já Pago pela Plataforma)' : (order99.pay_type === 2 ? 'Dinheiro (Cobrar na Entrega)' : '99Pay / Cartão Online');

  return {
    id: `99_${orderId}`,
    numero: `99_${orderIndex}`,
    dataHora: new Date().toLocaleString('pt-BR'),
    timestamp: Date.now(),
    origem: '99Food',
    deliveryType: order99.delivery_type || 1,
    status: 'Em Preparo',
    cliente: {
      nome: end.receiver_name || `Cliente 99Food (#${orderIndex})`,
      telefone: order99.virtual_phone_number || '(19) 99788-1550'
    },
    entrega: {
      endereco: enderecoFormatado,
      bairro: bairroFormatado,
      referencia: end.remark || '',
      cep: ''
    },
    itens: itensFormatados.length > 0 ? itensFormatados : [
      {
        id: '99_dog_combo',
        nome: 'Combo Casal do Mordidaço (99Food)',
        formato: 'Tradicional no Pão Sadia',
        preco: 49.90,
        observacoes: ''
      }
    ],
    pagamento: pagtoLabel,
    subtotal: subtotal || 49.90,
    taxaEntrega: taxaEntrega || 0.00,
    total: total || 49.90
  };
}

/**
 * Cria uma simulação realista de pedido 99Food para teste de homologação no KDS
 */
function criarPedidoSimulado99Food() {
  const agora = new Date();
  const indexSimulado = Math.floor(10 + Math.random() * 89);
  const idSimulado = Date.now();

  const pedido99Mock = {
    order_id: idSimulado,
    order_index: indexSimulado,
    status: 1, // Novo pedido
    delivery_type: 1, // Entrega pela 99
    pay_type: 1, // Online
    virtual_phone_number: '0800 042 9999 (PIN 8492)',
    receive_address: {
      receiver_name: 'Juliana Mendes',
      poi_address: 'Av. Engenheiro Augusto Figueiredo',
      house_number: '850',
      poi_display_name: 'Swift / Campinas',
      remark: 'Bloco B - Apto 34'
    },
    price: {
      order_price: 5580, // R$ 55,80
      delivery_price: 699, // R$ 6,99
      real_price: 5580, // Loja recebe valor do produto
      real_pay_price: 6279
    },
    order_items: [
      {
        app_item_id: 'dog_duplo_especial_99',
        name: 'Dog Duplo Especial do Mordidaço (Sadia)',
        amount: 2,
        sku_price: 2790,
        total_price: 5580,
        remark: 'Um deles sem vinagrete, por favor!',
        sub_item_list: [
          { app_item_id: 'opt_tradicional', name: 'No Pão Macio Bambini' },
          { app_item_id: 'opt_parmesao', name: 'Parmesão Ralado Fresco' }
        ]
      }
    ]
  };

  return converterPedido99ParaInterno(pedido99Mock);
}

/**
 * Consulta os detalhes completos de um pedido diretamente na API da 99Food
 * Preserva o exact_order_id e order_index de 64 bits para evitar truncamento numérico
 */
async function obterDetalhesPedido99(orderId) {
  try {
    const token = await obterTokenAcesso99();
    if (!token) return null;

    const url = `${BASE_URL_99}/v1/order/order/detail?auth_token=${encodeURIComponent(token)}&order_id=${encodeURIComponent(String(orderId))}`;
    const res = await fetch(url);
    const rawText = await res.text();

    const matchOrderId = rawText.match(/"order_id"\s*:\s*([0-9]{15,22})/);
    const exactId = matchOrderId ? matchOrderId[1] : String(orderId);

    const matchIndex = rawText.match(/"order_index"\s*:\s*([0-9]{1,6})/);
    const exactIndex = matchIndex ? matchIndex[1] : null;

    const data = JSON.parse(rawText);
    if (data.errno === 0 && data.data) {
      data.data.exact_order_id = exactId;
      if (exactIndex) data.data.exact_order_index = exactIndex;
      return data.data;
    }
    return null;
  } catch (err) {
    registrarLog99('ERRO', `Erro ao buscar detalhes do pedido 99Food #${orderId}: ${err.message}`);
    return null;
  }
}

module.exports = {
  obterTokenAcesso99,
  obterDetalhesPedido99,
  confirmarPedido99,
  marcarPedidoPronto99,
  marcarPedidoEntregue99,
  converterPedido99ParaInterno,
  criarPedidoSimulado99Food,
  obterLogs99,
  registrarLog99
};
