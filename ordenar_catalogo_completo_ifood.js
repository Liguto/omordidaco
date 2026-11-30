/**
 * Reordenar Categorias no iFood (Catalog API v2.0)
 * Ordem: Hot Dogs (1º) -> Kids (2º) -> Combos (3º) -> Sobremesas (4º) -> Bebidas (5º) -> Adicionais (6º)
 */
const { obterTokenAcesso } = require('./integracao_ifood');

const MERCHANT_ID = '1aafd9ac-f972-49bd-9a5d-9fec4036132e';
const CATALOG_ID = 'bb3534e9-c3c5-42db-b9cb-b63d53ce9ce1';

const ORDEM_CATEGORIAS = [
  { match: 'cachorro', sequence: 1 },
  { match: 'kids', sequence: 2 },
  { match: 'combo', sequence: 3 },
  { match: 'sobremesa', sequence: 4 },
  { match: 'bebida', sequence: 5 },
  { match: 'adicional', sequence: 6 }
];

async function ordenarCategorias() {
  const token = await obterTokenAcesso();
  console.log('🔍 Consultando categorias no iFood...');
  const res = await fetch(`https://merchant-api.ifood.com.br/catalog/v2.0/merchants/${MERCHANT_ID}/catalogs/${CATALOG_ID}/categories`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  const categorias = await res.json();

  for (const cat of categorias) {
    const nomeNorm = cat.name.toLowerCase();
    const config = ORDEM_CATEGORIAS.find(o => nomeNorm.includes(o.match));
    if (config) {
      console.log(`📌 Atualizando "${cat.name}" para sequence ${config.sequence}...`);
      const resPatch = await fetch(`https://merchant-api.ifood.com.br/catalog/v2.0/merchants/${MERCHANT_ID}/catalogs/${CATALOG_ID}/categories/${cat.id}`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ sequence: config.sequence })
      });
      if (resPatch.ok) {
        console.log(`  ✓ "${cat.name}" agora é #${config.sequence}!`);
      } else {
        console.warn(`  ⚠️ Erro ao atualizar "${cat.name}":`, await resPatch.text());
      }
    }
  }

  console.log('\n🎉 Categorias reordenadas no iFood com sucesso!');
}

ordenarCategorias().catch(console.error);
