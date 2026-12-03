/**
 * Vincular Complementos Prefixados nos Combos do iFood
 * Garante que cada adicional e formato tenha o nome do lanche no PRÓPRIO TÍTULO DO ITEM
 * Preserva 100% de fotos e preços promocionais existentes!
 */
const { obterTokenAcesso } = require('./integracao_ifood');
const crypto = require('crypto');

const MERCHANT_ID = '1aafd9ac-f972-49bd-9a5d-9fec4036132e';
const CATALOG_ID = 'bb3534e9-c3c5-42db-b9cb-b63d53ce9ce1';
const CAT_COMBOS = '7fa12084-2e1e-476e-98f5-3441c75cb481';

function genUuid() {
  return crypto.randomUUID();
}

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

const ADICIONAIS_BASE = [
  { name: '1 Salsicha Sadia Extra', preco: 4.90 },
  { name: 'Catupiry Original Extra (40g)', preco: 6.90 },
  { name: 'Bacon Crocante Extra em Cubos (40g)', preco: 6.90 },
  { name: 'Calabresa Ralada Douradinha (40g)', preco: 5.90 },
  { name: 'Parmesão Ralado Fresco (20g)', preco: 4.50 },
  { name: 'Purê de Batata Artesanal Extra (80g)', preco: 4.90 },
  { name: 'Milho Verde Extra', preco: 3.50 },
  { name: 'Ervilha Extra', preco: 3.50 },
  { name: 'Batata Palha Crocante Extra', preco: 3.50 },
  { name: 'Pote de Maionese de Ervas Frescas (30ml)', preco: 4.50 },
  { name: 'Pote de Maionese de Azeitonas Azapa (30ml)', preco: 4.50 }
];

const REFRIS_DEFS = [
  { id: '407ce5d5-c990-482f-87a3-b097b6ec3400', name: 'Coca-Cola Original 350ml (Lata)' },
  { id: '2c6e61f4-3453-41bb-98f5-4dcf012be53f', name: 'Coca-Cola Zero 350ml (Lata)' },
  { id: '9a92a549-d34e-4f01-a1e6-b63dc47f52f7', name: 'Suco Del Valle Goiaba 290ml (Lata)' },
  { id: 'f87a8f3b-b27b-4028-ae78-f7fecc7ea7b4', name: 'Refresco Del Valle Limon Tropical 290ml (Lata)' },
  { id: '8583416e-ba9d-476c-be72-f3f22b724495', name: 'Suco Del Valle Pêssego 290ml (Lata)' },
  { id: '52bfddcc-529e-4e4b-972a-4cece7010266', name: 'Água Mineral 500ml (Sem Gás)' },
  { id: 'a5dd81c7-c715-46aa-8367-bece3e309fe6', name: 'Água Mineral 500ml (Com Gás)' }
];

const MOLHOS_CASAL_DEFS = [
  { id: '4fb12b50-3d14-432d-944a-a9e992928646', name: '🌿 1x Molho Verde de Ervas + 🫒 1x Molho de Azeitonas' },
  { id: '8862cfec-83e9-4e55-875f-1417088bcf04', name: '🌿 2x Molhos Verdes de Ervas Frescas' },
  { id: '0cc41c2c-be9a-4c28-98e3-05ef8979b0ec', name: '🫒 2x Molhos de Azeitonas Pretas Azapa' },
  { id: '213be770-4d51-41e9-a359-7b31b32e652a', name: '🚫 Não quero molhos da casa' }
];

const MOLHOS_FAMILIA_DEFS = [
  { id: '7925e0eb-0fa5-455b-80fc-ef32e3a1f337', name: '🌿 2x Verdes de Ervas + 🫒 1x Azeitonas Pretas' },
  { id: '11d9f8e6-1200-4b2a-89a1-ea515cc6ba77', name: '🫒 2x Azeitonas Pretas + 🌿 1x Verde de Ervas' },
  { id: '34484fc6-f04f-4d64-b816-72863ce951eb', name: '🌿 3x Molhos Verdes de Ervas Frescas' },
  { id: '96942c4b-b054-46c5-842c-a2b1664e1071', name: '🫒 3x Molhos de Azeitonas Pretas Azapa' },
  { id: '4fb92348-18e3-4f27-be08-59a1172be611', name: '🚫 Não quero molhos da casa' }
];

const BEBIDAS_2L_DEFS = [
  { id: '6d02fc92-0b73-455b-99f5-e0de163351ec', name: '🟢 Guaraná Antarctica 1,5L Normal (Incluso)', preco: 0 },
  { id: '197ce539-7871-4277-bf31-fa36398f6d33', name: '🟢 Guaraná Antarctica 1,5L Diet/Zero (Incluso)', preco: 0 },
  { id: 'e28bbd9f-a2e6-4927-a068-1eb5d45d315f', name: '🔴 Upgrade: Coca-Cola 2,5L Normal (+ R$ 3,00)', preco: 3.00 },
  { id: 'f5f0b435-dc96-48eb-a957-c81bc8857218', name: '🔴 Upgrade: Coca-Cola 2,5L Zero (+ R$ 3,00)', preco: 3.00 }
];

async function configurarComboFamilia() {
  console.log('⭐ Configurando Combo Família Mordidaço com prefixos claros por Dog...');
  const itemId = '356850e2-d87d-4261-bcdc-b5794469afdf';
  const productId = '11ec186b-dc70-4d86-9cbd-2b183ff9605e';

  // Buscar dados atuais para preservar imagePath e price exatos
  const catDetalhe = await request(`/catalogs/${CATALOG_ID}/categories/${CAT_COMBOS}`);
  const itemAtual = catDetalhe.items.find(i => i.id === itemId);
  const imagePath = itemAtual ? itemAtual.imagePath : '';
  const price = itemAtual ? itemAtual.price : { value: 69.90, originalValue: 74.90 };
  const index = itemAtual ? itemAtual.index : 5;

  const ogFormatoDog1Id = genUuid();
  const ogAdicionaisDog1Id = genUuid();
  const ogFormatoDog2Id = genUuid();
  const ogAdicionaisDog2Id = genUuid();
  const ogFormatoDog3Id = genUuid();
  const ogAdicionaisDog3Id = genUuid();
  const ogBebida2LId = genUuid();
  const ogMolhosId = genUuid();

  // Produtos dedicados com prefixo no nome
  const pFormato1_pao = { id: genUuid(), name: '👉 1º Dog (Dobro): 🥖 No Pão Bambini (70g)', serving: 'NOT_APPLICABLE' };
  const pFormato1_prato = { id: genUuid(), name: '👉 1º Dog (Dobro): 🥣 No Prato (Sem Pão)', serving: 'NOT_APPLICABLE' };

  const pFormato2_pao = { id: genUuid(), name: '👉 2º Dog (Dobro): 🥖 No Pão Bambini (70g)', serving: 'NOT_APPLICABLE' };
  const pFormato2_prato = { id: genUuid(), name: '👉 2º Dog (Dobro): 🥣 No Prato (Sem Pão)', serving: 'NOT_APPLICABLE' };

  const pFormato3_pao = { id: genUuid(), name: '👉 3º Dog (Clássico): 🥖 No Pão Bambini (70g)', serving: 'NOT_APPLICABLE' };
  const pFormato3_prato = { id: genUuid(), name: '👉 3º Dog (Clássico): 🥣 No Prato (Sem Pão)', serving: 'NOT_APPLICABLE' };

  const pAdic1 = ADICIONAIS_BASE.map(a => ({ id: genUuid(), name: `👉 1º Dog: + ${a.name}`, serving: 'NOT_APPLICABLE', preco: a.preco }));
  const pAdic2 = ADICIONAIS_BASE.map(a => ({ id: genUuid(), name: `👉 2º Dog: + ${a.name}`, serving: 'NOT_APPLICABLE', preco: a.preco }));
  const pAdic3 = ADICIONAIS_BASE.map(a => ({ id: genUuid(), name: `👉 3º Dog: + ${a.name}`, serving: 'NOT_APPLICABLE', preco: a.preco }));

  const formatoDog1Options = [
    { id: genUuid(), productId: pFormato1_pao.id, optionGroupId: ogFormatoDog1Id, status: 'AVAILABLE', index: 0, price: { value: 0 } },
    { id: genUuid(), productId: pFormato1_prato.id, optionGroupId: ogFormatoDog1Id, status: 'AVAILABLE', index: 1, price: { value: 2.00 } }
  ];
  const formatoDog2Options = [
    { id: genUuid(), productId: pFormato2_pao.id, optionGroupId: ogFormatoDog2Id, status: 'AVAILABLE', index: 0, price: { value: 0 } },
    { id: genUuid(), productId: pFormato2_prato.id, optionGroupId: ogFormatoDog2Id, status: 'AVAILABLE', index: 1, price: { value: 2.00 } }
  ];
  const formatoDog3Options = [
    { id: genUuid(), productId: pFormato3_pao.id, optionGroupId: ogFormatoDog3Id, status: 'AVAILABLE', index: 0, price: { value: 0 } },
    { id: genUuid(), productId: pFormato3_prato.id, optionGroupId: ogFormatoDog3Id, status: 'AVAILABLE', index: 1, price: { value: 2.00 } }
  ];

  const bebida2LOptions = BEBIDAS_2L_DEFS.map((b, idx) => ({
    id: genUuid(),
    productId: b.id,
    optionGroupId: ogBebida2LId,
    status: 'AVAILABLE',
    index: idx,
    price: { value: b.preco }
  }));

  const molhosOptions = MOLHOS_FAMILIA_DEFS.map((m, idx) => ({
    id: genUuid(),
    productId: m.id,
    optionGroupId: ogMolhosId,
    status: 'AVAILABLE',
    index: idx,
    price: { value: 0 }
  }));

  const adicionaisDog1Options = pAdic1.map((p, idx) => ({ id: genUuid(), productId: p.id, optionGroupId: ogAdicionaisDog1Id, status: 'AVAILABLE', index: idx, price: { value: p.preco } }));
  const adicionaisDog2Options = pAdic2.map((p, idx) => ({ id: genUuid(), productId: p.id, optionGroupId: ogAdicionaisDog2Id, status: 'AVAILABLE', index: idx, price: { value: p.preco } }));
  const adicionaisDog3Options = pAdic3.map((p, idx) => ({ id: genUuid(), productId: p.id, optionGroupId: ogAdicionaisDog3Id, status: 'AVAILABLE', index: idx, price: { value: p.preco } }));

  const products = [
    {
      id: productId,
      name: 'Combo Família Mordidaço',
      description: '2 Mordidaços em Dobro + 1 Mordidaço Clássico + 1 Refri 2 Litros (Guaraná ou upgrade Coca 2L) + 3 Potes de Molho.',
      serving: 'SERVES_3',
      optionGroups: [
        { id: ogFormatoDog1Id, min: 1, max: 1, index: 0 },
        { id: ogAdicionaisDog1Id, min: 0, max: 10, index: 1 },
        { id: ogFormatoDog2Id, min: 1, max: 1, index: 2 },
        { id: ogAdicionaisDog2Id, min: 0, max: 10, index: 3 },
        { id: ogFormatoDog3Id, min: 1, max: 1, index: 4 },
        { id: ogAdicionaisDog3Id, min: 0, max: 10, index: 5 },
        { id: ogBebida2LId, min: 1, max: 1, index: 6 },
        { id: ogMolhosId, min: 1, max: 1, index: 7 }
      ]
    },
    pFormato1_pao, pFormato1_prato,
    pFormato2_pao, pFormato2_prato,
    pFormato3_pao, pFormato3_prato,
    ...pAdic1.map(p => ({ id: p.id, name: p.name, serving: 'NOT_APPLICABLE' })),
    ...pAdic2.map(p => ({ id: p.id, name: p.name, serving: 'NOT_APPLICABLE' })),
    ...pAdic3.map(p => ({ id: p.id, name: p.name, serving: 'NOT_APPLICABLE' }))
  ];

  BEBIDAS_2L_DEFS.forEach(b => products.push({ id: b.id, name: b.name, serving: 'NOT_APPLICABLE' }));
  MOLHOS_FAMILIA_DEFS.forEach(m => products.push({ id: m.id, name: m.name, serving: 'NOT_APPLICABLE' }));

  const optionGroups = [
    {
      id: ogFormatoDog1Id,
      name: '1º Dog (Dobro): Escolha o Formato',
      status: 'AVAILABLE',
      min: 1,
      max: 1,
      index: 0,
      optionIds: formatoDog1Options.map(o => o.id)
    },
    {
      id: ogAdicionaisDog1Id,
      name: '1º Dog (Dobro): Turbinar com Adicionais? (Opcional)',
      status: 'AVAILABLE',
      min: 0,
      max: 10,
      index: 1,
      optionIds: adicionaisDog1Options.map(o => o.id)
    },
    {
      id: ogFormatoDog2Id,
      name: '2º Dog (Dobro): Escolha o Formato',
      status: 'AVAILABLE',
      min: 1,
      max: 1,
      index: 2,
      optionIds: formatoDog2Options.map(o => o.id)
    },
    {
      id: ogAdicionaisDog2Id,
      name: '2º Dog (Dobro): Turbinar com Adicionais? (Opcional)',
      status: 'AVAILABLE',
      min: 0,
      max: 10,
      index: 3,
      optionIds: adicionaisDog2Options.map(o => o.id)
    },
    {
      id: ogFormatoDog3Id,
      name: '3º Dog (Clássico): Escolha o Formato',
      status: 'AVAILABLE',
      min: 1,
      max: 1,
      index: 4,
      optionIds: formatoDog3Options.map(o => o.id)
    },
    {
      id: ogAdicionaisDog3Id,
      name: '3º Dog (Clássico): Turbinar com Adicionais? (Opcional)',
      status: 'AVAILABLE',
      min: 0,
      max: 10,
      index: 5,
      optionIds: adicionaisDog3Options.map(o => o.id)
    },
    {
      id: ogBebida2LId,
      name: 'Escolha a Bebida de 2 Litros da Família',
      status: 'AVAILABLE',
      min: 1,
      max: 1,
      index: 6,
      optionIds: bebida2LOptions.map(o => o.id)
    },
    {
      id: ogMolhosId,
      name: '🎁 Escolha os Molhos Cortesia da Casa (Obrigatório)',
      status: 'AVAILABLE',
      min: 1,
      max: 1,
      index: 7,
      optionIds: molhosOptions.map(o => o.id)
    }
  ];

  const options = [
    ...formatoDog1Options, ...formatoDog2Options, ...formatoDog3Options,
    ...bebida2LOptions, ...molhosOptions,
    ...adicionaisDog1Options, ...adicionaisDog2Options, ...adicionaisDog3Options
  ];

  await request('/items', 'PUT', {
    item: {
      id: itemId,
      productId,
      categoryId: CAT_COMBOS,
      status: 'AVAILABLE',
      imagePath: imagePath || undefined,
      price: price
    },
    products,
    optionGroups,
    options
  });

  // Re-garante sequence/index do item
  await request(`/items/${itemId}`, 'PATCH', { index });
  console.log('✓ Combo Família configurado com prefixos claros e imagem preservada!');
}

async function configurarComboCasal() {
  console.log('⭐ Configurando Combo Casal com prefixos claros por Dog...');
  const itemId = '3ecab1bc-295b-4ce1-8235-a898c6a68b45';
  const productId = '671428a3-b3f7-4ead-b0cf-0582cf658b0a';

  const catDetalhe = await request(`/catalogs/${CATALOG_ID}/categories/${CAT_COMBOS}`);
  const itemAtual = catDetalhe.items.find(i => i.id === itemId);
  const imagePath = itemAtual ? itemAtual.imagePath : '';
  const price = itemAtual ? itemAtual.price : { value: 55.90, originalValue: 59.90 };
  const index = itemAtual ? itemAtual.index : 4;

  const ogFormatoDog1Id = genUuid();
  const ogAdicionaisDog1Id = genUuid();
  const ogFormatoDog2Id = genUuid();
  const ogAdicionaisDog2Id = genUuid();
  const ogRefri1Id = genUuid();
  const ogRefri2Id = genUuid();
  const ogMolhosId = genUuid();

  const pFormato1_pao = { id: genUuid(), name: '👉 1º Dog (Dobro): 🥖 No Pão Bambini (70g)', serving: 'NOT_APPLICABLE' };
  const pFormato1_prato = { id: genUuid(), name: '👉 1º Dog (Dobro): 🥣 No Prato (Sem Pão)', serving: 'NOT_APPLICABLE' };

  const pFormato2_pao = { id: genUuid(), name: '👉 2º Dog (Dobro): 🥖 No Pão Bambini (70g)', serving: 'NOT_APPLICABLE' };
  const pFormato2_prato = { id: genUuid(), name: '👉 2º Dog (Dobro): 🥣 No Prato (Sem Pão)', serving: 'NOT_APPLICABLE' };

  const pAdic1 = ADICIONAIS_BASE.map(a => ({ id: genUuid(), name: `👉 1º Dog: + ${a.name}`, serving: 'NOT_APPLICABLE', preco: a.preco }));
  const pAdic2 = ADICIONAIS_BASE.map(a => ({ id: genUuid(), name: `👉 2º Dog: + ${a.name}`, serving: 'NOT_APPLICABLE', preco: a.preco }));

  const formatoDog1Options = [
    { id: genUuid(), productId: pFormato1_pao.id, optionGroupId: ogFormatoDog1Id, status: 'AVAILABLE', index: 0, price: { value: 0 } },
    { id: genUuid(), productId: pFormato1_prato.id, optionGroupId: ogFormatoDog1Id, status: 'AVAILABLE', index: 1, price: { value: 2.00 } }
  ];
  const formatoDog2Options = [
    { id: genUuid(), productId: pFormato2_pao.id, optionGroupId: ogFormatoDog2Id, status: 'AVAILABLE', index: 0, price: { value: 0 } },
    { id: genUuid(), productId: pFormato2_prato.id, optionGroupId: ogFormatoDog2Id, status: 'AVAILABLE', index: 1, price: { value: 2.00 } }
  ];

  const refri1Options = REFRIS_DEFS.map((r, idx) => ({ id: genUuid(), productId: r.id, optionGroupId: ogRefri1Id, status: 'AVAILABLE', index: idx, price: { value: 0 } }));
  const refri2Options = REFRIS_DEFS.map((r, idx) => ({ id: genUuid(), productId: r.id, optionGroupId: ogRefri2Id, status: 'AVAILABLE', index: idx, price: { value: 0 } }));
  const molhosOptions = MOLHOS_CASAL_DEFS.map((m, idx) => ({ id: genUuid(), productId: m.id, optionGroupId: ogMolhosId, status: 'AVAILABLE', index: idx, price: { value: 0 } }));

  const adicionaisDog1Options = pAdic1.map((p, idx) => ({ id: genUuid(), productId: p.id, optionGroupId: ogAdicionaisDog1Id, status: 'AVAILABLE', index: idx, price: { value: p.preco } }));
  const adicionaisDog2Options = pAdic2.map((p, idx) => ({ id: genUuid(), productId: p.id, optionGroupId: ogAdicionaisDog2Id, status: 'AVAILABLE', index: idx, price: { value: p.preco } }));

  const products = [
    {
      id: productId,
      name: 'Combo Mordidaço Casal',
      description: 'Combo para 2 pessoas.',
      serving: 'SERVES_2',
      optionGroups: [
        { id: ogFormatoDog1Id, min: 1, max: 1, index: 0 },
        { id: ogAdicionaisDog1Id, min: 0, max: 10, index: 1 },
        { id: ogFormatoDog2Id, min: 1, max: 1, index: 2 },
        { id: ogAdicionaisDog2Id, min: 0, max: 10, index: 3 },
        { id: ogRefri1Id, min: 1, max: 1, index: 4 },
        { id: ogRefri2Id, min: 1, max: 1, index: 5 },
        { id: ogMolhosId, min: 1, max: 1, index: 6 }
      ]
    },
    pFormato1_pao, pFormato1_prato,
    pFormato2_pao, pFormato2_prato,
    ...pAdic1.map(p => ({ id: p.id, name: p.name, serving: 'NOT_APPLICABLE' })),
    ...pAdic2.map(p => ({ id: p.id, name: p.name, serving: 'NOT_APPLICABLE' }))
  ];

  REFRIS_DEFS.forEach(r => products.push({ id: r.id, name: r.name, serving: 'NOT_APPLICABLE' }));
  MOLHOS_CASAL_DEFS.forEach(m => products.push({ id: m.id, name: m.name, serving: 'NOT_APPLICABLE' }));

  const optionGroups = [
    {
      id: ogFormatoDog1Id,
      name: '1º Dog (Dobro): Escolha o Formato',
      status: 'AVAILABLE',
      min: 1,
      max: 1,
      index: 0,
      optionIds: formatoDog1Options.map(o => o.id)
    },
    {
      id: ogAdicionaisDog1Id,
      name: '1º Dog (Dobro): Turbinar com Adicionais? (Opcional)',
      status: 'AVAILABLE',
      min: 0,
      max: 10,
      index: 1,
      optionIds: adicionaisDog1Options.map(o => o.id)
    },
    {
      id: ogFormatoDog2Id,
      name: '2º Dog (Dobro): Escolha o Formato',
      status: 'AVAILABLE',
      min: 1,
      max: 1,
      index: 2,
      optionIds: formatoDog2Options.map(o => o.id)
    },
    {
      id: ogAdicionaisDog2Id,
      name: '2º Dog (Dobro): Turbinar com Adicionais? (Opcional)',
      status: 'AVAILABLE',
      min: 0,
      max: 10,
      index: 3,
      optionIds: adicionaisDog2Options.map(o => o.id)
    },
    {
      id: ogRefri1Id,
      name: '1º Refrigerante do Combo (Lata 350ml)',
      status: 'AVAILABLE',
      min: 1,
      max: 1,
      index: 4,
      optionIds: refri1Options.map(o => o.id)
    },
    {
      id: ogRefri2Id,
      name: '2º Refrigerante do Combo (Lata 350ml)',
      status: 'AVAILABLE',
      min: 1,
      max: 1,
      index: 5,
      optionIds: refri2Options.map(o => o.id)
    },
    {
      id: ogMolhosId,
      name: '🎁 Escolha os Molhos Cortesia da Casa (Obrigatório)',
      status: 'AVAILABLE',
      min: 1,
      max: 1,
      index: 6,
      optionIds: molhosOptions.map(o => o.id)
    }
  ];

  const options = [
    ...formatoDog1Options, ...formatoDog2Options,
    ...refri1Options, ...refri2Options, ...molhosOptions,
    ...adicionaisDog1Options, ...adicionaisDog2Options
  ];

  await request('/items', 'PUT', {
    item: {
      id: itemId,
      productId,
      categoryId: CAT_COMBOS,
      status: 'AVAILABLE',
      imagePath: imagePath || undefined,
      price: price
    },
    products,
    optionGroups,
    options
  });

  await request(`/items/${itemId}`, 'PATCH', { index });
  console.log('✓ Combo Casal configurado com prefixos claros e imagem preservada!');
}

async function main() {
  await configurarComboFamilia();
  await configurarComboCasal();
  console.log('\n🎉 SUCESSO TOTAL! Prefixos de Dog ativados em todos os adicionais e formatos no iFood!');
}

main().catch(err => console.error('Erro:', err));
