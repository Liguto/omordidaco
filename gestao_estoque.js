/**
 * Módulo de Inteligência de Estoque, Fichas Técnicas e Métricas Financeiras
 * O Mordidaço - Hot-Dogueria Artesanal
 */

const fs = require('fs');
const path = require('path');

const ARQUIVO_ESTOQUE = path.join(__dirname, 'estoque.json');
const KV_URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const KV_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

async function salvarEstoqueNuvem(dados) {
  if (!KV_URL || !KV_TOKEN) return;
  try {
    await fetch(`${KV_URL}/set/omordidaco_estoque`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${KV_TOKEN}` },
      body: JSON.stringify(dados)
    });
  } catch (e) {}
}

async function carregarEstoqueNuvem() {
  if (!KV_URL || !KV_TOKEN) return null;
  try {
    const res = await fetch(`${KV_URL}/get/omordidaco_estoque`, {
      headers: { Authorization: `Bearer ${KV_TOKEN}` }
    });
    if (res.ok) {
      const data = await res.json();
      if (data && data.result) {
        return typeof data.result === 'string' ? JSON.parse(data.result) : data.result;
      }
    }
  } catch (e) {}
  return null;
}

function carregarEstoque() {
  try {
    if (fs.existsSync(ARQUIVO_ESTOQUE)) {
      const data = fs.readFileSync(ARQUIVO_ESTOQUE, 'utf8');
      return JSON.parse(data);
    }
  } catch (err) {
    console.error('Erro ao ler estoque.json:', err.message);
  }
  return { insumos: [], movimentacoes: [] };
}

function salvarEstoque(dados) {
  try {
    fs.writeFileSync(ARQUIVO_ESTOQUE, JSON.stringify(dados, null, 2), 'utf8');
  } catch (err) {
    console.error('Erro ao salvar estoque.json:', err.message);
  }
  salvarEstoqueNuvem(dados);
  return true;
}

/**
 * Deduz automaticamente os insumos e embalagens com base na Ficha Técnica do pedido
 */
function deduzirEstoquePorPedido(pedido) {
  if (!pedido || !Array.isArray(pedido.itens)) return null;

  const estoque = carregarEstoque();
  const baixas = {};

  const registrarBaixa = (insumoId, qtd) => {
    baixas[insumoId] = (baixas[insumoId] || 0) + qtd;
  };

  let totalDogsNoPedido = 0;

  pedido.itens.forEach(item => {
    const nome = (item.nome || '').toLowerCase();
    const formato = (item.formato || '').toLowerCase();
    const qtdItem = Number(item.quantidade || 1);

    const isNoPrato = formato.includes('prato') || nome.includes('prato');
    const isCombo = nome.includes('combo');

    // 1. ANÁLISE DE COMBOS E LANCHES
    if (isCombo) {
      if (nome.includes('casal vip') || (nome.includes('casal') && (nome.includes('vip') || nome.includes('sobremesa')))) {
        // Combo Casal VIP: 2 Mordidaços em Dobro + 2 Refris + 1 Tortinha + 1 Escondidinho + 2 Molhos da Casa
        totalDogsNoPedido += (2 * qtdItem);
        registrarBaixa('salsicha_sadia', 4 * qtdItem);
        registrarBaixa('queijo_mussarela', 0.080 * qtdItem);
        registrarBaixa('queijo_parmesao', 0.020 * qtdItem);
        registrarBaixa('milho_conserva', 0.040 * qtdItem);
        registrarBaixa('ervilha_conserva', 0.040 * qtdItem);
        registrarBaixa('vinagrete_artesanal', 0.060 * qtdItem);
        registrarBaixa('batata_palha', 0.040 * qtdItem);
        registrarBaixa('maionese_verde', 0.060 * qtdItem);
        registrarBaixa('pote_molho_30ml', 2 * qtdItem);
        registrarBaixa('sobremesa_tortinha_limao', 1 * qtdItem);
        registrarBaixa('sobremesa_escondidinho_nutella', 1 * qtdItem);
        registrarBaixa('pote_cristal_170ml', 2 * qtdItem);
        registrarBaixa('colher_sobremesa_lacrada', 2 * qtdItem);
        registrarBaixa('saco_kraft_g', 1 * qtdItem);

        if (isNoPrato) {
          registrarBaixa('dogueira_bh05', 2 * qtdItem);
          registrarBaixa('garfo_reforcado', 2 * qtdItem);
          registrarBaixa('faca_refeicao', 2 * qtdItem);
          registrarBaixa('pure_batata', 0.240 * qtdItem);
          registrarBaixa('molho_tomate', 0.080 * qtdItem);
        } else {
          registrarBaixa('dogueira_bh05', 2 * qtdItem);
          registrarBaixa('pao_bambini', 2 * qtdItem);
          registrarBaixa('pure_batata', 0.160 * qtdItem);
          registrarBaixa('molho_tomate', 0.060 * qtdItem);
        }
      } else if (nome.includes('casal') || nome.includes('dupla')) {
        // Combo Casal: 2 Mordidaços em Dobro + 2 Refris + 2 Molhos da Casa
        totalDogsNoPedido += (2 * qtdItem);
        registrarBaixa('salsicha_sadia', 4 * qtdItem);
        registrarBaixa('queijo_mussarela', 0.080 * qtdItem);
        registrarBaixa('queijo_parmesao', 0.020 * qtdItem);
        registrarBaixa('milho_conserva', 0.040 * qtdItem);
        registrarBaixa('ervilha_conserva', 0.040 * qtdItem);
        registrarBaixa('vinagrete_artesanal', 0.060 * qtdItem);
        registrarBaixa('batata_palha', 0.040 * qtdItem);
        registrarBaixa('maionese_verde', 0.060 * qtdItem);
        registrarBaixa('pote_molho_30ml', 2 * qtdItem);
        registrarBaixa('saco_kraft_g', 1 * qtdItem);

        if (isNoPrato) {
          registrarBaixa('dogueira_bh05', 2 * qtdItem);
          registrarBaixa('garfo_reforcado', 2 * qtdItem);
          registrarBaixa('faca_refeicao', 2 * qtdItem);
          registrarBaixa('pure_batata', 0.240 * qtdItem);
          registrarBaixa('molho_tomate', 0.080 * qtdItem);
        } else {
          registrarBaixa('dogueira_bh05', 2 * qtdItem);
          registrarBaixa('pao_bambini', 2 * qtdItem);
          registrarBaixa('pure_batata', 0.160 * qtdItem);
          registrarBaixa('molho_tomate', 0.060 * qtdItem);
        }
      } else if (nome.includes('família') || nome.includes('familia')) {
        // Combo Família: 2 Mordidaços Duplos + 1 Mordidaço Clássico + 1 Refri 2L + 3 Molhos da Casa
        totalDogsNoPedido += (3 * qtdItem);
        registrarBaixa('salsicha_sadia', 5 * qtdItem);
        registrarBaixa('queijo_mussarela', 0.080 * qtdItem);
        registrarBaixa('queijo_parmesao', 0.020 * qtdItem);
        registrarBaixa('milho_conserva', 0.060 * qtdItem);
        registrarBaixa('ervilha_conserva', 0.060 * qtdItem);
        registrarBaixa('vinagrete_artesanal', 0.090 * qtdItem);
        registrarBaixa('batata_palha', 0.060 * qtdItem);
        registrarBaixa('maionese_verde', 0.090 * qtdItem);
        registrarBaixa('pote_molho_30ml', 3 * qtdItem);
        registrarBaixa('guarana_2l', 1 * qtdItem);
        registrarBaixa('saco_kraft_g', 1 * qtdItem);
        
        if (isNoPrato) {
          registrarBaixa('dogueira_bh05', 3 * qtdItem);
          registrarBaixa('garfo_reforcado', 3 * qtdItem);
          registrarBaixa('faca_refeicao', 3 * qtdItem);
          registrarBaixa('pure_batata', 0.360 * qtdItem);
          registrarBaixa('molho_tomate', 0.120 * qtdItem);
        } else {
          registrarBaixa('dogueira_bh05', 3 * qtdItem);
          registrarBaixa('pao_bambini', 3 * qtdItem);
          registrarBaixa('pure_batata', 0.240 * qtdItem);
          registrarBaixa('molho_tomate', 0.090 * qtdItem);
        }
      } else if (nome.includes('completo') && nome.includes('sobremesa')) {
        // Combo Completo c/ Sobremesa: 1 Mordidaço em Dobro + 1 Refri + 1 Tortinha de Limão + 2 Molhos
        totalDogsNoPedido += (1 * qtdItem);
        registrarBaixa('salsicha_sadia', 2 * qtdItem);
        registrarBaixa('queijo_mussarela', 0.040 * qtdItem);
        registrarBaixa('queijo_parmesao', 0.010 * qtdItem);
        registrarBaixa('milho_conserva', 0.020 * qtdItem);
        registrarBaixa('ervilha_conserva', 0.020 * qtdItem);
        registrarBaixa('vinagrete_artesanal', 0.030 * qtdItem);
        registrarBaixa('batata_palha', 0.020 * qtdItem);
        registrarBaixa('maionese_verde', 0.060 * qtdItem);
        registrarBaixa('pote_molho_30ml', 2 * qtdItem);
        registrarBaixa('sobremesa_tortinha_limao', 1 * qtdItem);
        registrarBaixa('pote_cristal_170ml', 1 * qtdItem);
        registrarBaixa('colher_sobremesa_lacrada', 1 * qtdItem);

        if (isNoPrato) {
          registrarBaixa('dogueira_bh05', 1 * qtdItem);
          registrarBaixa('garfo_reforcado', 1 * qtdItem);
          registrarBaixa('faca_refeicao', 1 * qtdItem);
          registrarBaixa('pure_batata', 0.120 * qtdItem);
          registrarBaixa('molho_tomate', 0.040 * qtdItem);
        } else {
          registrarBaixa('dogueira_bh05', 1 * qtdItem);
          registrarBaixa('pao_bambini', 1 * qtdItem);
          registrarBaixa('pure_batata', 0.080 * qtdItem);
          registrarBaixa('molho_tomate', 0.030 * qtdItem);
        }
      } else if (nome.includes('solo tudão') || nome.includes('solo tudao')) {
        // Combo Solo Tudão: 1 Tudão + 1 Refri + 2 Molhos
        totalDogsNoPedido += (1 * qtdItem);
        registrarBaixa('salsicha_sadia', 1 * qtdItem);
        registrarBaixa('frango_desfiado', 0.050 * qtdItem);
        registrarBaixa('catupiry_original', 0.035 * qtdItem);
        registrarBaixa('calabresa_fatiada', 0.040 * qtdItem);
        registrarBaixa('bacon_cubos', 0.060 * qtdItem);
        registrarBaixa('queijo_mussarela', 0.040 * qtdItem);
        registrarBaixa('queijo_parmesao', 0.015 * qtdItem);
        registrarBaixa('milho_conserva', 0.020 * qtdItem);
        registrarBaixa('ervilha_conserva', 0.020 * qtdItem);
        registrarBaixa('vinagrete_artesanal', 0.030 * qtdItem);
        registrarBaixa('batata_palha', 0.020 * qtdItem);
        registrarBaixa('maionese_verde', 0.060 * qtdItem);
        registrarBaixa('pote_molho_30ml', 2 * qtdItem);

        if (isNoPrato) {
          registrarBaixa('dogueira_bh05', 1 * qtdItem);
          registrarBaixa('garfo_reforcado', 1 * qtdItem);
          registrarBaixa('faca_refeicao', 1 * qtdItem);
          registrarBaixa('pure_batata', 0.120 * qtdItem);
          registrarBaixa('molho_tomate', 0.040 * qtdItem);
        } else {
          registrarBaixa('dogueira_bh05', 1 * qtdItem);
          registrarBaixa('pao_bambini', 1 * qtdItem);
          registrarBaixa('pure_batata', 0.080 * qtdItem);
          registrarBaixa('molho_tomate', 0.030 * qtdItem);
        }
      } else if (nome.includes('solo campeão') || nome.includes('solo campeao')) {
        // Combo Solo Campeão: 1 Dog em Dobro + 1 Refri + 2 Molhos
        totalDogsNoPedido += (1 * qtdItem);
        registrarBaixa('salsicha_sadia', 2 * qtdItem);
        registrarBaixa('queijo_mussarela', 0.040 * qtdItem);
        registrarBaixa('queijo_parmesao', 0.010 * qtdItem);
        registrarBaixa('milho_conserva', 0.020 * qtdItem);
        registrarBaixa('ervilha_conserva', 0.020 * qtdItem);
        registrarBaixa('vinagrete_artesanal', 0.030 * qtdItem);
        registrarBaixa('batata_palha', 0.020 * qtdItem);
        registrarBaixa('maionese_verde', 0.060 * qtdItem);
        registrarBaixa('pote_molho_30ml', 2 * qtdItem);

        if (isNoPrato) {
          registrarBaixa('dogueira_bh05', 1 * qtdItem);
          registrarBaixa('garfo_reforcado', 1 * qtdItem);
          registrarBaixa('faca_refeicao', 1 * qtdItem);
          registrarBaixa('pure_batata', 0.120 * qtdItem);
          registrarBaixa('molho_tomate', 0.040 * qtdItem);
        } else {
          registrarBaixa('dogueira_bh05', 1 * qtdItem);
          registrarBaixa('pao_bambini', 1 * qtdItem);
          registrarBaixa('pure_batata', 0.080 * qtdItem);
          registrarBaixa('molho_tomate', 0.030 * qtdItem);
        }
      } else {
        // Combo Solo Clássico: 1 Dog Clássico + 1 Refri + 2 Molhos
        totalDogsNoPedido += (1 * qtdItem);
        registrarBaixa('salsicha_sadia', 1 * qtdItem);
        registrarBaixa('milho_conserva', 0.020 * qtdItem);
        registrarBaixa('ervilha_conserva', 0.020 * qtdItem);
        registrarBaixa('vinagrete_artesanal', 0.030 * qtdItem);
        registrarBaixa('batata_palha', 0.020 * qtdItem);
        registrarBaixa('maionese_verde', 0.060 * qtdItem);
        registrarBaixa('pote_molho_30ml', 2 * qtdItem);

        if (isNoPrato) {
          registrarBaixa('dogueira_bh05', 1 * qtdItem);
          registrarBaixa('garfo_reforcado', 1 * qtdItem);
          registrarBaixa('faca_refeicao', 1 * qtdItem);
          registrarBaixa('pure_batata', 0.120 * qtdItem);
          registrarBaixa('molho_tomate', 0.040 * qtdItem);
        } else {
          registrarBaixa('dogueira_bh05', 1 * qtdItem);
          registrarBaixa('pao_bambini', 1 * qtdItem);
          registrarBaixa('pure_batata', 0.080 * qtdItem);
          registrarBaixa('molho_tomate', 0.030 * qtdItem);
        }
      }
      return;
    }

    // 1.5. ANÁLISE DE MINI DOGS NO POTE 250ML (LINHA KIDS & ENTRADAS)
    if (nome.includes('mordidinha') || (nome.includes('kids') && nome.includes('pote'))) {
      registrarBaixa('pote_cristal_170ml', 1 * qtdItem); // PF-642A Pote Pet Articulado 250ml
      registrarBaixa('garfo_reforcado', 1 * qtdItem);
      registrarBaixa('lacre_seguranca', 1 * qtdItem);
      registrarBaixa('pure_batata', 0.060 * qtdItem); // 60g de purê morno
      registrarBaixa('molho_tomate', 0.030 * qtdItem); // 30g de molho caseiro
      registrarBaixa('batata_palha', 0.010 * qtdItem); // 10g batata palha
      registrarBaixa('salsicha_sadia', 1 * qtdItem); // 1 salsicha Sadia em rodelas

      if (nome.includes('bacon')) {
        registrarBaixa('queijo_mussarela', 0.020 * qtdItem);
        registrarBaixa('bacon_cubos', 0.020 * qtdItem);
      } else if (nome.includes('cremoso') || nome.includes('frango') || nome.includes('catupiry')) {
        registrarBaixa('queijo_mussarela', 0.020 * qtdItem);
        registrarBaixa('peito_frango', 0.025 * qtdItem);
        registrarBaixa('catupiry_original', 0.020 * qtdItem);
      } else {
        // Clássico / Kids
        registrarBaixa('queijo_mussarela', 0.020 * qtdItem);
        registrarBaixa('milho_conserva', 0.015 * qtdItem);
      }
      return;
    }

    // 2. ANÁLISE DE DOGS INDIVIDUAIS
    const isDog = nome.includes('mordidaço') || nome.includes('mordidaco') || nome.includes('dog') || nome.includes('cachorro') || nome.includes('clássico') || nome.includes('duplo') || nome.includes('dobro') || nome.includes('cremoso') || nome.includes('tudão') || nome.includes('veg') || nome.includes('queijudo') || nome.includes('bacon');
    if (isDog) {
      totalDogsNoPedido += qtdItem;

      // Base do Formato
      if (isNoPrato) {
        registrarBaixa('dogueira_bh05', 1 * qtdItem);
        registrarBaixa('garfo_reforcado', 1 * qtdItem);
        registrarBaixa('faca_refeicao', 1 * qtdItem);
        registrarBaixa('pure_batata', 0.120 * qtdItem); // 120g purê no prato
        registrarBaixa('molho_tomate', 0.040 * qtdItem);
      } else {
        registrarBaixa('dogueira_bh05', 1 * qtdItem);
        registrarBaixa('pao_bambini', 1 * qtdItem);
        registrarBaixa('pure_batata', 0.080 * qtdItem); // 80g purê no pão
        registrarBaixa('molho_tomate', 0.030 * qtdItem);
      }

      // Recheios Base Comuns
      registrarBaixa('milho_conserva', 0.020 * qtdItem);
      registrarBaixa('batata_palha', 0.020 * qtdItem);
      registrarBaixa('maionese_verde', 0.020 * qtdItem);

      if (nome.includes('veg') || nome.includes('queijudo')) {
        // Mordidaço Queijudo (VEG) - SEM salsicha Sadia
        registrarBaixa('palito_queijo_empanado', 2 * qtdItem);
        registrarBaixa('vinagrete_artesanal', 0.030 * qtdItem);
      } else if (nome.includes('tudão') || nome.includes('tudao')) {
        // Mordidaço Tudão: Salsicha, Frango, Catupiry, Calabresa, Bacon dobro, Muçarela dobro, Parmesão, Ervilha
        registrarBaixa('salsicha_sadia', 1 * qtdItem);
        registrarBaixa('frango_desfiado', 0.050 * qtdItem);
        registrarBaixa('catupiry_original', 0.035 * qtdItem);
        registrarBaixa('calabresa_fatiada', 0.040 * qtdItem);
        registrarBaixa('bacon_cubos', 0.060 * qtdItem);
        registrarBaixa('queijo_mussarela', 0.040 * qtdItem);
        registrarBaixa('queijo_parmesao', 0.015 * qtdItem);
        registrarBaixa('ervilha_conserva', 0.020 * qtdItem);
        registrarBaixa('vinagrete_artesanal', 0.030 * qtdItem);
      } else if (nome.includes('duplo') || nome.includes('dobro')) {
        // Mordidaço em Dobro: 2 Salsichas, Muçarela dobro, Ervilha, Parmesão
        registrarBaixa('salsicha_sadia', 2 * qtdItem);
        registrarBaixa('queijo_mussarela', 0.040 * qtdItem);
        registrarBaixa('queijo_parmesao', 0.012 * qtdItem);
        registrarBaixa('ervilha_conserva', 0.020 * qtdItem);
        registrarBaixa('vinagrete_artesanal', 0.030 * qtdItem);
      } else if (nome.includes('bacon')) {
        // Mordidaço Bacon: 2 Salsichas, Bacon, Muçarela, Ervilha, Parmesão
        registrarBaixa('salsicha_sadia', 2 * qtdItem);
        registrarBaixa('bacon_cubos', 0.040 * qtdItem);
        registrarBaixa('queijo_mussarela', 0.020 * qtdItem);
        registrarBaixa('queijo_parmesao', 0.012 * qtdItem);
        registrarBaixa('ervilha_conserva', 0.020 * qtdItem);
      } else if (nome.includes('cremoso') || nome.includes('frango')) {
        // Mordidaço Cremoso: 1 Salsicha, Frango, Catupiry Original
        registrarBaixa('salsicha_sadia', 1 * qtdItem);
        registrarBaixa('frango_desfiado', 0.050 * qtdItem);
        registrarBaixa('catupiry_original', 0.035 * qtdItem);
        registrarBaixa('vinagrete_artesanal', 0.030 * qtdItem);
      } else {
        // Mordidaço Clássico: 1 Salsicha, Ervilha, Purê, Batata Palha
        registrarBaixa('salsicha_sadia', 1 * qtdItem);
        registrarBaixa('ervilha_conserva', 0.020 * qtdItem);
        registrarBaixa('vinagrete_artesanal', 0.030 * qtdItem);
      }
      return;
    }

    // 3. ANÁLISE DE ADICIONAIS EXTRAS
    if (nome.includes('salsicha extra') || nome.includes('salsicha sadia extra')) registrarBaixa('salsicha_sadia', 1 * qtdItem);
    if (nome.includes('catupiry extra')) registrarBaixa('catupiry_original', 0.040 * qtdItem);
    if (nome.includes('bacon extra')) registrarBaixa('bacon_cubos', 0.040 * qtdItem);
    if (nome.includes('calabresa')) registrarBaixa('calabresa_fatiada', 0.040 * qtdItem);
    if (nome.includes('muçarela extra') || nome.includes('mussarela extra') || nome.includes('dobro de muçarela')) registrarBaixa('queijo_mussarela', 0.038 * qtdItem);
    if (nome.includes('parmesão extra') || nome.includes('parmesao extra')) registrarBaixa('queijo_parmesao', 0.020 * qtdItem);
    if (nome.includes('purê extra') || nome.includes('pure extra')) registrarBaixa('pure_batata', 0.080 * qtdItem);
    if (nome.includes('milho extra')) registrarBaixa('milho_conserva', 0.030 * qtdItem);
    if (nome.includes('ervilha extra')) registrarBaixa('ervilha_conserva', 0.030 * qtdItem);
    if (nome.includes('pote') || (nome.includes('maionese') && (nome.includes('ervas') || nome.includes('azeitona')))) {
      registrarBaixa('pote_molho_30ml', 1 * qtdItem);
      if (nome.includes('azeitona')) {
        registrarBaixa('azeitonas_pretas', 0.030 * qtdItem);
      } else {
        registrarBaixa('maionese_verde', 0.030 * qtdItem);
      }
    }

    // 4. ANÁLISE DE BEBIDAS INDIVIDUAIS
    if (nome.includes('coca') && nome.includes('zero') && (nome.includes('2l') || nome.includes('2 litros') || nome.includes('2,5') || nome.includes('2.5'))) {
      registrarBaixa('coca_zero_2l', 1 * qtdItem);
    } else if (nome.includes('coca') && (nome.includes('2l') || nome.includes('2 litros') || nome.includes('2,5') || nome.includes('2.5'))) {
      registrarBaixa('coca_2l', 1 * qtdItem);
    } else if (nome.includes('coca') && nome.includes('zero')) {
      registrarBaixa('coca_zero_lata', 1 * qtdItem);
    } else if (nome.includes('coca')) {
      registrarBaixa('coca_lata', 1 * qtdItem);
    } else if (nome.includes('guaraná') || nome.includes('guarana')) {
      if (nome.includes('2l') || nome.includes('2 litros') || nome.includes('1,5') || nome.includes('1.5')) {
        registrarBaixa('guarana_2l', 1 * qtdItem);
      } else if (nome.includes('zero')) {
        registrarBaixa('guarana_zero_lata', 1 * qtdItem);
      } else {
        registrarBaixa('guarana_lata', 1 * qtdItem);
      }
    } else if (nome.includes('fanta')) {
      registrarBaixa('fanta_lata', 1 * qtdItem);
    } else if (nome.includes('del valle') || nome.includes('delvalle') || nome.includes('suco') || nome.includes('limon')) {
      if (nome.includes('goiaba')) {
        registrarBaixa('delvalle_goiaba_lata', 1 * qtdItem);
      } else if (nome.includes('limon') || nome.includes('tropical')) {
        registrarBaixa('delvalle_limon_lata', 1 * qtdItem);
      } else if (nome.includes('uva')) {
        registrarBaixa('delvalle_uva_lata', 1 * qtdItem);
      } else if (nome.includes('maracujá') || nome.includes('maracuja')) {
        registrarBaixa('delvalle_maracuja_lata', 1 * qtdItem);
      } else if (nome.includes('laranja')) {
        registrarBaixa('delvalle_laranja_lata', 1 * qtdItem);
      } else {
        registrarBaixa('delvalle_goiaba_lata', 1 * qtdItem);
      }
    } else if (nome.includes('heineken')) {
      registrarBaixa('cerveja_heineken', 1 * qtdItem);
    } else if (nome.includes('original')) {
      registrarBaixa('cerveja_original', 1 * qtdItem);
    } else if (nome.includes('água') || nome.includes('agua')) {
      if (nome.includes('com gás') || nome.includes('com gas') || nome.includes('gas')) {
        registrarBaixa('agua_com_gas', 1 * qtdItem);
      } else {
        registrarBaixa('agua_sem_gas', 1 * qtdItem);
      }
    } else if (nome.includes('tortinha') || nome.includes('limão') || nome.includes('limao')) {
      registrarBaixa('sobremesa_tortinha_limao', 1 * qtdItem);
      registrarBaixa('pote_cristal_170ml', 1 * qtdItem);
      registrarBaixa('colher_sobremesa_lacrada', 1 * qtdItem);
    } else if (nome.includes('escondidinho') || nome.includes('ninho') || nome.includes('nutella') || nome.includes('brownie')) {
      registrarBaixa('sobremesa_escondidinho_nutella', 1 * qtdItem);
      registrarBaixa('pote_cristal_170ml', 1 * qtdItem);
      registrarBaixa('colher_sobremesa_lacrada', 1 * qtdItem);
    }
  });

  // Embalagens gerais do pedido
  registrarBaixa('lacre_seguranca', 1);
  registrarBaixa('guardanapos_sache', 2);
  if (totalDogsNoPedido > 2) {
    registrarBaixa('saco_kraft_g', 1);
  } else if (totalDogsNoPedido > 0) {
    registrarBaixa('saco_kraft_m', 1);
  }

  // Análise de Potes Extras de Molho (+R$ 3,50)
  pedido.itens.forEach(i => {
    const obs = (i.observacoes || '');
    const matchExtra = obs.match(/\+\s*(\d+)x\s*Pote Extra de Molho/i);
    if (matchExtra) {
      const qtdExtra = Number(matchExtra[1]) || 0;
      if (qtdExtra > 0) {
        registrarBaixa('pote_molho_30ml', qtdExtra);
        registrarBaixa('maionese_verde', qtdExtra * 0.030);
      }
    }
  });

  // Verificação de dispensa de molhos pelo cliente
  const dispensouMolhos = pedido.itens.some(i => (i.observacoes || '').includes('Sem Molhos da Casa') || (i.observacoes || '').includes('dispensada'));
  if (dispensouMolhos) {
    // Cliente optou conscientemente por não receber molhos de cortesia (Evita desperdício)
    if (!pedido.itens.some(i => (i.observacoes || '').includes('Pote Extra de Molho'))) {
      delete baixas['pote_molho_30ml'];
    }
  } else if (!baixas['pote_molho_30ml'] && totalDogsNoPedido > 0) {
    // Cortesia padrão de 2 molhos por pedido se não foi dispensado
    registrarBaixa('pote_molho_30ml', 2);
    registrarBaixa('maionese_verde', 0.060);
  }

  // Aplica as baixas nos insumos do estoque
  const alertasCriticos = [];
  const resumoBaixas = [];

  for (const [idInsumo, qtdBaixa] of Object.entries(baixas)) {
    const itemEstoque = estoque.insumos.find(i => i.id === idInsumo);
    if (itemEstoque) {
      const qtdAntes = itemEstoque.quantidade;
      const decPlaces = itemEstoque.unidade === 'un' ? 0 : 3;
      itemEstoque.quantidade = Math.max(0, Number((itemEstoque.quantidade - qtdBaixa).toFixed(decPlaces)));

      resumoBaixas.push({
        id: idInsumo,
        nome: itemEstoque.nome,
        baixado: qtdBaixa,
        saldo: itemEstoque.quantidade,
        unidade: itemEstoque.unidade
      });

      // Checa se atingiu estoque crítico
      if (itemEstoque.quantidade <= itemEstoque.minimo) {
        alertasCriticos.push({
          nome: itemEstoque.nome,
          saldo: itemEstoque.quantidade,
          minimo: itemEstoque.minimo,
          unidade: itemEstoque.unidade
        });
      }
    }
  }

  // Registra movimentação no histórico
  estoque.movimentacoes.unshift({
    dataHora: new Date().toLocaleString('pt-BR'),
    pedidoId: pedido.id,
    pedidoNumero: pedido.numero,
    origem: pedido.origem || 'Site',
    baixas: resumoBaixas
  });

  if (estoque.movimentacoes.length > 80) estoque.movimentacoes.pop();

  salvarEstoque(estoque);

  return {
    baixas: resumoBaixas,
    alertas: alertasCriticos
  };
}

/**
 * Ajusta ou repõe estoque manualmente no painel
 */
function ajustarEstoqueManual(idInsumo, quantidadeAlterada, motivo = 'Reposição de Compras') {
  const estoque = carregarEstoque();
  const item = estoque.insumos.find(i => i.id === idInsumo);
  if (!item) return false;

  const anterior = item.quantidade;
  item.quantidade = Number(quantidadeAlterada);

  estoque.movimentacoes.unshift({
    dataHora: new Date().toLocaleString('pt-BR'),
    pedidoNumero: 'MANUAL',
    origem: 'Ajuste Manual',
    baixas: [
      {
        id: idInsumo,
        nome: item.nome,
        baixado: (anterior - item.quantidade),
        saldo: item.quantidade,
        unidade: item.unidade,
        motivo
      }
    ]
  });

  if (estoque.movimentacoes.length > 80) estoque.movimentacoes.pop();
  salvarEstoque(estoque);
  return item;
}

/**
 * Adiciona quantidade comprada (Ex: +20 pães)
 */
function adicionarEntradaEstoque(idInsumo, quantidadeEntrada) {
  const estoque = carregarEstoque();
  const item = estoque.insumos.find(i => i.id === idInsumo);
  if (!item) return false;

  const decPlaces = item.unidade === 'un' ? 0 : 3;
  item.quantidade = Number((item.quantidade + Number(quantidadeEntrada)).toFixed(decPlaces));

  estoque.movimentacoes.unshift({
    dataHora: new Date().toLocaleString('pt-BR'),
    pedidoNumero: 'COMPRA',
    origem: 'Entrada de Mercadoria',
    baixas: [
      {
        id: idInsumo,
        nome: item.nome,
        baixado: -Number(quantidadeEntrada),
        saldo: item.quantidade,
        unidade: item.unidade,
        motivo: 'Entrada / Compra'
      }
    ]
  });

  if (estoque.movimentacoes.length > 80) estoque.movimentacoes.pop();
  salvarEstoque(estoque);
  return item;
}

/**
 * Consolida todas as métricas financeiras, margens e status do consignado
 */
function calcularMetricasBusiness(todosPedidos, estoqueData) {
  // Desduplicação estrita de pedidos por ID único para evitar duplicação entre ativos e histórico
  const mapaUnico = new Map();
  (todosPedidos || []).forEach(p => {
    if (p && p.id) {
      mapaUnico.set(String(p.id), p);
    }
  });
  const pedidosValidos = Array.from(mapaUnico.values()).filter(p => p.status !== 'Cancelado');

  let faturamentoTotal = 0;
  let faturamentoSite = 0;
  let faturamentoIFood = 0;
  let faturamento99Food = 0;

  let totalPedidosSite = 0;
  let totalPedidosIFood = 0;
  let totalPedidos99Food = 0;

  let custoInsumosEstimado = 0;
  let taxasMarketplacePagas = 0;

  pedidosValidos.forEach(p => {
    const val = Number(p.total || 0);
    faturamentoTotal += val;

    if (p.origem === 'iFood') {
      faturamentoIFood += val;
      totalPedidosIFood++;
      taxasMarketplacePagas += (val * 0.27); // taxa média parceira 27%
      custoInsumosEstimado += (val * 0.24); // CMV médio calibrado
    } else if (p.origem === '99Food') {
      faturamento99Food += val;
      totalPedidos99Food++;
      taxasMarketplacePagas += (val * 0.25); // taxa 99Food ~25%
      custoInsumosEstimado += (val * 0.24);
    } else {
      faturamentoSite += val;
      totalPedidosSite++;
      custoInsumosEstimado += (val * 0.26); // CMV médio canal direto
    }
  });

  const totalPedidos = pedidosValidos.length;
  const ticketMedio = totalPedidos > 0 ? (faturamentoTotal / totalPedidos) : 0;
  const lucroLiquidoReal = faturamentoTotal - custoInsumosEstimado - taxasMarketplacePagas;
  const cmvPercentual = faturamentoTotal > 0 ? ((custoInsumosEstimado / faturamentoTotal) * 100) : 0;
  const margemLiquidaMedia = faturamentoTotal > 0 ? ((lucroLiquidoReal / faturamentoTotal) * 100) : 0;

  // TERMÔMETRO DO EMPRÉSTIMO CONSIGNADO (R$ 35,00/semana -> R$ 140,00/mês)
  const metaMensalConsignado = 140.00;
  const provisionamentoConsignado = Math.min(metaMensalConsignado, Math.max(0, lucroLiquidoReal * 0.15));
  const percentualConsignado = Math.min(100, (provisionamentoConsignado / metaMensalConsignado) * 100);

  // Alertas de estoque
  const alertasEstoque = (estoqueData.insumos || []).filter(i => i.quantidade <= i.minimo);

  return {
    faturamento: {
      total: faturamentoTotal,
      site: faturamentoSite,
      ifood: faturamentoIFood,
      ninetyNine: faturamento99Food
    },
    pedidos: {
      total: totalPedidos,
      site: totalPedidosSite,
      ifood: totalPedidosIFood,
      ninetyNine: totalPedidos99Food,
      ticketMedio
    },
    lucro: {
      liquidoReal: lucroLiquidoReal,
      cmvTotal: custoInsumosEstimado,
      cmvPercentual: cmvPercentual,
      taxasMarketplace: taxasMarketplacePagas,
      margemPercentual: margemLiquidaMedia
    },
    consignado: {
      metaMensal: metaMensalConsignado,
      metaSemanal: 35.00,
      provisionado: provisionamentoConsignado,
      percentualGarantido: percentualConsignado,
      status: percentualConsignado >= 100 ? '100% GARANTIDO' : (percentualConsignado >= 50 ? 'EM ANDAMENTO' : 'ATENÇÃO')
    },
    alertasEstoque
  };
}

module.exports = {
  carregarEstoque,
  salvarEstoque,
  salvarEstoqueNuvem,
  carregarEstoqueNuvem,
  deduzirEstoquePorPedido,
  ajustarEstoqueManual,
  adicionarEntradaEstoque,
  calcularMetricasBusiness
};
