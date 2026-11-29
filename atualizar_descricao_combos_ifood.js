/**
 * Atualizar Descrições dos Combos no iFood para ficarem idênticas ao Site Oficial
 */
const { obterTokenAcesso } = require('./integracao_ifood');

const MERCHANT_ID = '1aafd9ac-f972-49bd-9a5d-9fec4036132e';
const CATALOG_ID = 'bb3534e9-c3c5-42db-b9cb-b63d53ce9ce1';

async function request(endpoint, method = 'GET', body = null) {
  const token = await obterTokenAcesso();
  const url = `https://merchant-api.ifood.com.br/catalog/v2.0/merchants/${MERCHANT_ID}${endpoint}`;
  const options = {
    method,
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    }
  };
  if (body) options.body = JSON.stringify(body);

  const res = await fetch(url, options);
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`[${res.status}] ${url}: ${errText}`);
  }
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

const DESCRICOES_OFICIAIS = [
  {
    padrao: 'solo clássico',
    nomeOficial: 'Mordidaço Solo Clássico',
    descricao: '1 Mordidaço Clássico (escolha No Pão ou No Prato) + 1 Refrigerante Lata 350ml geladinho + 2 Potes de Maionese Artesanal da Casa (30ml). Refeição individual perfeita!',
    serving: 'SERVES_1'
  },
  {
    padrao: 'solo campeão',
    nomeOficial: 'Mordidaço Solo Campeão',
    descricao: '1 Mordidaço em Dobro (2 salsichas Sadia e dobro de muçarela) + 1 Refrigerante Lata 350ml + 2 Potes de Maionese Artesanal. O campeão de vendas na versão individual!',
    serving: 'SERVES_1'
  },
  {
    padrao: 'completo c/ sobremesa',
    nomeOficial: 'Mordidaço Completo c/ Sobremesa',
    descricao: '1 Mordidaço em Dobro (escolha No Pão ou No Prato) + 1 Refrigerante Lata 350ml + 1 Tortinha de Limão no Pote (160ml) + 2 Potes de Maionese da Casa (30ml). A janta completa com sobremesa!',
    serving: 'SERVES_1'
  },
  {
    padrao: 'solo tudão',
    nomeOficial: 'Mordidaço Solo Tudão',
    descricao: '1 Mordidaço Tudão (o gigante da casa!) + 1 Refrigerante Lata 350ml + 2 Potes de Maionese Artesanal (30ml). Fartura máxima para matar qualquer fome!',
    serving: 'SERVES_1'
  },
  {
    padrao: 'casal',
    nomeOficial: 'Combo Mordidaço Casal',
    descricao: '2 Mordidaços em Dobro (escolha No Pão ou No Prato) + 2 Bebidas Geladas Lata/Água (escolha Coca-Cola, Del Valle ou Água) + 2 Potes de Molho da Casa (30ml). A janta perfeita para dois!',
    serving: 'SERVES_2'
  },
  {
    padrao: 'família',
    nomeOficial: 'Combo Família Mordidaço',
    descricao: '2 Mordidaços em Dobro + 1 Mordidaço Clássico (escolha No Pão ou No Prato) + 1 Refrigerante 1,5L (Guaraná Antarctica 1,5L incluso ou Upgrade Coca-Cola 2,5L) + 3 Potes de Molho da Casa (30ml). Fartura garantida para toda a família!',
    serving: 'SERVES_3'
  }
];

async function atualizarCombos() {
  console.log('🔍 Consultando categorias do iFood...');
  const categorias = await request(`/catalogs/${CATALOG_ID}/categories`);
  const catCombos = categorias.find(c => c.name.toLowerCase().includes('combo'));

  if (!catCombos) {
    console.error('❌ Categoria de Combos não encontrada!');
    return;
  }

  console.log(`✓ Categoria encontrada: "${catCombos.name}" (${catCombos.id})`);
  const catDetalhe = await request(`/catalogs/${CATALOG_ID}/categories/${catCombos.id}`);
  const items = catDetalhe.items || [];
  console.log(`📦 Total de combos encontrados no iFood: ${items.length}\n`);

  for (const item of items) {
    const nomeNorm = item.name.toLowerCase();
    const config = DESCRICOES_OFICIAIS.find(d => nomeNorm.includes(d.padrao) || d.padrao.includes(nomeNorm));

    if (config) {
      console.log(`📝 Atualizando descrição de: "${item.name}" (ID Item: ${item.id}, ID Produto: ${item.productId})...`);
      try {
        await request(`/products/${item.productId}`, 'PUT', {
          name: config.nomeOficial,
          description: config.descricao,
          serving: config.serving
        });
        console.log(`  ✓ Descrição atualizada com sucesso!\n    "${config.descricao}"\n`);
      } catch (e) {
        console.warn(`  ⚠️ Erro ao atualizar produto ${item.productId}:`, e.message);
      }
    } else {
      console.log(`ℹ️ Item mantido (sem alteração): "${item.name}"`);
    }
  }

  console.log('🎉 Sincronização de descrições dos combos no iFood concluída com sucesso!');
}

atualizarCombos().catch(console.error);
