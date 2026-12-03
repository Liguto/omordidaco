/**
 * Ordenar Itens de Todas as Categorias no iFood em Ordem Crescente de Preço
 * Usa exclusivamente PATCH /items/{itemId} com { index } sem tocar em fotos ou descrições!
 */
const { obterTokenAcesso } = require('./integracao_ifood');

const MERCHANT_ID = '1aafd9ac-f972-49bd-9a5d-9fec4036132e';
const CATALOG_ID = 'bb3534e9-c3c5-42db-b9cb-b63d53ce9ce1';

async function ordenarTodosItens() {
  const token = await obterTokenAcesso();
  console.log('🔍 Consultando categorias do iFood...');
  const res = await fetch(`https://merchant-api.ifood.com.br/catalog/v2.0/merchants/${MERCHANT_ID}/catalogs/${CATALOG_ID}/categories`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  const categorias = await res.json();

  for (const cat of categorias) {
    const resDet = await fetch(`https://merchant-api.ifood.com.br/catalog/v2.0/merchants/${MERCHANT_ID}/catalogs/${CATALOG_ID}/categories/${cat.id}`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const det = await resDet.json();
    const items = det.items || [];
    if (items.length === 0) continue;

    console.log(`\n📂 Ordenando categoria "${cat.name}" (${items.length} itens)...`);
    
    // Ordena do menor para o maior preço
    items.sort((a, b) => (Number(a.price ? a.price.value : 0) - Number(b.price ? b.price.value : 0)));

    for (let idx = 0; idx < items.length; idx++) {
      const item = items[idx];
      const preco = item.price ? item.price.value : 0;
      console.log(`  • index ${idx}: ${item.name} (R$ ${preco.toFixed(2)})`);

      await fetch(`https://merchant-api.ifood.com.br/catalog/v2.0/merchants/${MERCHANT_ID}/items/${item.id}`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ index: idx })
      });
    }
  }

  console.log('\n🎉 SUCESSO TOTAL! Todas as categorias do iFood foram ordenadas do menor para o maior valor!');
}

ordenarTodosItens().catch(console.error);
