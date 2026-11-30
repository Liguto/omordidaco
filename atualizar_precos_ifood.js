/**
 * Atualizar Preços de Volume em Massa no iFood (Catalog API v2.0)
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

const TABELA_NOVOS_PRECOS = [
  // Hot Dogs Avulsos
  { padrao: 'clássico', excluir: 'solo', novoPreco: 19.90 },
  { padrao: 'em dobro', excluir: 'solo', novoPreco: 24.90 },
  { padrao: 'bacon', excluir: 'mordidinha', novoPreco: 28.90 },
  { padrao: 'cremoso', excluir: 'mordidinha', novoPreco: 29.90 },
  { padrao: 'tudão', excluir: 'solo', novoPreco: 38.90 },

  // Combos
  { padrao: 'solo clássico', novoPreco: 24.90 },
  { padrao: 'solo campeão', novoPreco: 29.90 },
  { padrao: 'completo c/ sobremesa', novoPreco: 39.90 },
  { padrao: 'solo tudão', novoPreco: 42.90 },
  { padrao: 'combo mordidaço casal', novoPreco: 59.90 },
  { padrao: 'combo família', novoPreco: 74.90 }
];

async function atualizarPrecos() {
  console.log('🔍 Consultando categorias do catálogo iFood...');
  const categorias = await request(`/catalogs/${CATALOG_ID}/categories`);

  for (const cat of categorias) {
    const catDetalhe = await request(`/catalogs/${CATALOG_ID}/categories/${cat.id}`);
    const items = catDetalhe.items || [];

    for (const item of items) {
      const nomeNorm = item.name.toLowerCase();
      
      const config = TABELA_NOVOS_PRECOS.find(t => {
        if (!nomeNorm.includes(t.padrao)) return false;
        if (t.excluir && nomeNorm.includes(t.excluir)) return false;
        return true;
      });

      if (config) {
        console.log(`💲 Atualizando preço de "${item.name}" (ID: ${item.id}) para R$ ${config.novoPreco.toFixed(2)}...`);
        try {
          await request('/items/price', 'PATCH', {
            itemId: item.id,
            price: { value: config.novoPreco }
          });
          console.log(`  ✓ Preço atualizado com sucesso!`);
        } catch (e) {
          console.warn(`  ⚠️ Erro ao atualizar preço:`, e.message);
        }
      }
    }
  }

  console.log('\n🎉 Todos os preços foram atualizados no iFood com sucesso!');
}

atualizarPrecos().catch(console.error);
