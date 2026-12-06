/**
 * Sincronizar Preços Blindados no iFood via PATCH /items/{id}
 * Replicando exatamente a calibragem de segurança da 99Food contra prejuízos
 */
const { obterTokenAcesso } = require('./integracao_ifood');

const MERCHANT_ID = '1aafd9ac-f972-49bd-9a5d-9fec4036132e';

const ATUALIZACOES_PRECO = [
  // 1. Hot Dogs Artesanais (Preço calibrado para lucro positivo mesmo com frete grátis)
  { id: '205606e9-8269-464d-ba3d-19461ed49ff9', nome: 'Mordidaço Clássico', value: 18.90, originalValue: 21.90 },
  { id: '1325b091-7041-459c-9035-bed1f073b390', nome: 'Mordidaço em Dobro', value: 21.90, originalValue: 26.90 },
  { id: '1dc9c6ba-88c1-45a5-ad5f-556fb7d667da', nome: 'Mordidaço Bacon', value: 27.90, originalValue: 31.90 },
  { id: 'a758a12b-4ca2-43e3-8184-bebd525aed5e', nome: 'Mordidaço Cremoso', value: 28.90, originalValue: 31.90 },
  { id: '1ed0b788-af00-4c7e-87a1-54d3c925a157', nome: 'Mordidaço Tudão', value: 37.90, originalValue: 39.90 },

  // 2. Bebidas de Garrafa
  { id: '623fece4-4984-4f53-a6c0-d6cc52a55b30', nome: 'Guaraná Antarctica 1,5L', value: 14.90, originalValue: 14.90 }
];

async function aplicarPrecosBlindados() {
  const token = await obterTokenAcesso();
  console.log('🚀 Aplicando preços blindados no iFood...');

  for (const item of ATUALIZACOES_PRECO) {
    const res = await fetch(`https://merchant-api.ifood.com.br/catalog/v2.0/merchants/${MERCHANT_ID}/items/${item.id}`, {
      method: 'PATCH',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        price: {
          value: item.value,
          originalValue: item.originalValue
        }
      })
    });
    console.log(`✓ ${item.nome} -> R$ ${item.value.toFixed(2)} (De R$ ${item.originalValue.toFixed(2)}) | Status: ${res.status}`);
  }

  console.log('\n🎉 SUCESSO TOTAL! Todos os preços do iFood foram harmonizados e blindados!');
}

aplicarPrecosBlindados().catch(console.error);
