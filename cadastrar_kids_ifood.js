/**
 * Cadastrar Categoria e Itens da Linha Kids no iFood (Catalog API v2.0)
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

async function cadastrarKids() {
  console.log('🔍 Consultando categorias do iFood...');
  const categorias = await request(`/catalogs/${CATALOG_ID}/categories`);
  let catKids = categorias.find(c => c.name.toLowerCase().includes('kids') || c.name.toLowerCase().includes('entrada'));

  if (!catKids) {
    console.log('📂 Criando categoria "👶 Linha Kids & Entradas no Pote (250ml)" no iFood...');
    catKids = await request(`/catalogs/${CATALOG_ID}/categories`, 'POST', {
      name: '👶 Linha Kids & Entradas no Pote (250ml)',
      status: 'AVAILABLE',
      sequence: 3,
      template: 'DEFAULT'
    });
    console.log(`✓ Categoria criada com sucesso! (ID: ${catKids.id})`);
  } else {
    console.log(`✓ Categoria já existe no iFood: "${catKids.name}" (${catKids.id})`);
  }

  const itensKids = [
    {
      nome: 'Mordidinha Kids (Clássico no Pote 250ml)',
      descricao: '👶 Perfeito para crianças ou como petisco! Base quentinha de purê de batata artesanal, 1 salsicha Sadia em rodelinhas no molho caseiro especial, queijo muçarela derretido, milho e chuva de batata palha crocante. Acompanha garfinho lacrado! (~180g).',
      preco: 13.90
    },
    {
      nome: 'Mordidinha Bacon & Queijo (Pote 250ml)',
      descricao: '🥓 Deliciosa entradinha confort food! Base de purê de batata artesanal, salsicha Sadia em rodelas no molho especial, camada generosa de queijo muçarela derretido, bacon crocante em cubos e batata palha. Acompanha garfinho lacrado! (~185g).',
      preco: 16.90
    },
    {
      nome: 'Mordidinha Cremoso - Frango c/ Catupiry (Pote 250ml)',
      descricao: '🍗 Irresistível! Purê cremoso artesanal da casa, salsicha Sadia em rodelas, frango desfiado temperado, legítimo Catupiry® Original cremoso, muçarela derretida e batata palha crocante. Acompanha garfinho lacrado! (~190g).',
      preco: 16.90
    }
  ];

  const catDetalhe = await request(`/catalogs/${CATALOG_ID}/categories/${catKids.id}`);
  const itemsExistentes = catDetalhe.items || [];

  for (const k of itensKids) {
    const jaExiste = itemsExistentes.find(i => i.name.toLowerCase().includes(k.nome.toLowerCase().slice(0, 15)));
    if (jaExiste) {
      console.log(`✓ Item já cadastrado: "${k.nome}" (${jaExiste.id})`);
    } else {
      console.log(`📦 Criando produto "${k.nome}"...`);
      const prod = await request('/products', 'POST', {
        name: k.nome,
        description: k.descricao,
        serving: 'SERVES_1',
        dietaryRestrictions: []
      });
      console.log(`  ✓ Produto criado: ${prod.id}`);

      await request('/items', 'PUT', {
        item: {
          productId: prod.id,
          categoryId: catKids.id,
          status: 'AVAILABLE',
          price: { value: k.preco }
        }
      });
      console.log(`  ✓ Item vinculado à categoria com preço R$ ${k.preco.toFixed(2)}`);
    }
  }

  console.log('\n🎉 Linha Kids cadastrada com sucesso no iFood!');
}

cadastrarKids().catch(console.error);
