/**
 * Pausar Escondidinho e Casal VIP no iFood (Catalog API v2.0)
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

async function pausarItens() {
  console.log('🔍 Consultando catálogo do iFood...');
  const categorias = await request(`/catalogs/${CATALOG_ID}/categories`);

  for (const cat of categorias) {
    const catDetalhe = await request(`/catalogs/${CATALOG_ID}/categories/${cat.id}`);
    const items = catDetalhe.items || [];

    for (const item of items) {
      const n = item.name.toLowerCase();
      if (n.includes('escondidinho') || n.includes('casal vip')) {
        console.log(`\n⏸️ Pausando item no iFood: "${item.name}" (ID: ${item.id})...`);
        try {
          await request(`/items/status`, 'PATCH', {
            status: 'UNAVAILABLE',
            itemId: item.id
          });
          console.log(`  ✓ Item pausado com sucesso no iFood: ${item.name}`);
        } catch (e) {
          console.warn(`  ⚠️ Tentativa via PATCH /items/status: ${e.message}`);
          try {
            await request(`/items/${item.id}`, 'PATCH', { status: 'UNAVAILABLE' });
            console.log(`  ✓ Item pausado com sucesso via PATCH /items/{id}: ${item.name}`);
          } catch (e2) {
            console.error(`  ❌ Erro ao pausar item: ${e2.message}`);
          }
        }
      }
    }
  }
  console.log('\n✓ Processo de pausa no iFood concluído!');
}

pausarItens().catch(console.error);
