/**
 * Sincronizar Suco Del Valle Pêssego no iFood (Catalog API v2.0)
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

async function sincronizarPessego() {
  console.log('🔍 Consultando categorias do iFood...');
  const categorias = await request(`/catalogs/${CATALOG_ID}/categories`);
  const catBebidas = categorias.find(c => c.name.toLowerCase().includes('bebida'));

  if (!catBebidas) {
    console.error('❌ Categoria de Bebidas não encontrada no iFood!');
    return;
  }

  console.log(`✓ Categoria de Bebidas encontrada: "${catBebidas.name}" (${catBebidas.id})`);
  const catDetalhe = await request(`/catalogs/${CATALOG_ID}/categories/${catBebidas.id}`);
  const items = catDetalhe.items || [];

  const itemExistente = items.find(i => i.name.toLowerCase().includes('pêssego') || i.name.toLowerCase().includes('pessego'));
  if (itemExistente) {
    console.log(`✓ Suco Del Valle Pêssego já existe no iFood: "${itemExistente.name}" (${itemExistente.id})`);
  } else {
    console.log('📦 Cadastrando Suco Del Valle Pêssego 290ml (Lata) no iFood...');
    const prod = await request('/products', 'POST', {
      name: 'Suco Del Valle Pêssego 290ml (Lata)',
      description: 'Lata 290ml trincando de gelada.',
      serving: 'SERVES_1',
      dietaryRestrictions: []
    });
    console.log(`✓ Produto criado no iFood: ${prod.id}`);

    const itemNovo = await request('/items', 'PUT', {
      item: {
        productId: prod.id,
        categoryId: catBebidas.id,
        status: 'AVAILABLE',
        price: { value: 8.50 }
      }
    });
    console.log(`✓ Suco Del Valle Pêssego vinculado com sucesso ao iFood!`);
  }
  console.log('\n✓ Sincronização do Del Valle Pêssego no iFood concluída com sucesso!');
}

sincronizarPessego().catch(console.error);
