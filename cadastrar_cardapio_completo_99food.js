/**
 * Script Oficial de Sincronização do Cardápio Completo na 99Food (OpenAPI DiDi v3.0)
 * Loja: O Mordidaço - Dogs (Campinas - SP)
 * 100% Idêntico ao Site Próprio, com Modificadores (No Pão / No Prato, Retiradas e Adicionais)
 * e Valores Calibrados de Delivery.
 */

const { obterTokenAcesso99 } = require('./integracao_99food');
const BASE_URL = 'https://openapi.99food.com';

async function sincronizarCardapioCompleto() {
  console.log('🚀 Iniciando sincronização do cardápio completo de O Mordidaço com a 99Food...');
  const token = await obterTokenAcesso99();
  if (!token) {
    throw new Error('Não foi possível obter o token de acesso da 99Food');
  }
  console.log('✓ Token de acesso autenticado!');

  const menus = [
    {
      app_menu_id: '5764617594607502251',
      menu_name: 'O Mordidaço - Dogs',
      app_category_ids: ['cat_combos', 'cat_hotdogs', 'cat_sobremesas', 'cat_adicionais', 'cat_bebidas']
    }
  ];

  const categories = [
    {
      app_category_id: 'cat_hotdogs',
      category_name: '🌭 Hot Dogs Artesanais (No Pão ou No Prato)',
      app_item_ids: ['dog_classico', 'dog_em_dobro', 'dog_veg', 'dog_bacon', 'dog_cremoso', 'dog_tudao']
    },
    {
      app_category_id: 'cat_kids',
      category_name: '👶 Linha Kids & Entradas no Pote (250ml)',
      app_item_ids: ['mordidinha_kids', 'mordidinha_bacon', 'mordidinha_cremoso']
    },
    {
      app_category_id: 'cat_combos',
      category_name: '⭐ Combos Campeões (Mais Pedidos)',
      app_item_ids: [
        'combo_solo_classico', 'combo_solo_campeao', 'combo_completo_sobremesa',
        'combo_solo_tudao', 'combo_casal', 'combo_familia'
      ]
    },
    {
      app_category_id: 'cat_sobremesas',
      category_name: '🍰 Sobremesas no Pote (160ml)',
      app_item_ids: ['sobremesa_tortinha_limao', 'sobremesa_escondidinho_nutella']
    },
    {
      app_category_id: 'cat_bebidas',
      category_name: '🥤 Bebidas Geladas',
      app_item_ids: [
        'agua_mineral_sem_gas', 'agua_mineral_com_gas',
        'refri_coca_lata',
        'suco_delvalle_goiaba', 'suco_delvalle_pessego', 'suco_delvalle_limon',
        'cerveja_original_lata', 'cerveja_heineken_ln',
        'refri_guarana_1500ml', 'refri_coca_2500ml'
      ]
    },
    {
      app_category_id: 'cat_adicionais',
      category_name: '➕ Adicionais Extras',
      app_item_ids: [
        'add_milho', 'add_ervilha', 'add_batata_palha',
        'add_parmesao', 'add_molho_ervas', 'add_molho_azeitona',
        'add_salsicha', 'add_pure', 'add_calabresa',
        'add_catupiry', 'add_bacon'
      ]
    }
  ];

  const items = [
    // Opções de modificador internas (não vendidas soltas)
    { app_item_id: 'mod_pao', item_name: '🥖 No Pão', price: 0, status: 1, is_sold_separately: false, short_desc: 'Pão macio Bambini (18cm)' },
    { app_item_id: 'mod_prato', item_name: '🥣 No Prato', price: 200, status: 1, is_sold_separately: false, short_desc: 'Sem pão! +40g de purê artesanal e kit talheres (garfo + faca)' },

    // Molhos Cortesia da Casa - Solos e Dogs (1 lanche)
    { app_item_id: 'mod_molho_solo_misto', item_name: '🌿 1x Molho Verde + 🫒 1x Molho Azeitona', price: 0, status: 1, is_sold_separately: false },
    { app_item_id: 'mod_molho_solo_verde', item_name: '🌿 2x Molho Verde de Ervas (Só Verde)', price: 0, status: 1, is_sold_separately: false },
    { app_item_id: 'mod_molho_solo_azeitona', item_name: '🫒 2x Molho de Azeitona Azapa (Só Azeitona)', price: 0, status: 1, is_sold_separately: false },

    // Molhos Cortesia da Casa - Casal e Casal VIP (2 lanches)
    { app_item_id: 'mod_molho_casal_misto', item_name: '🌿 2x Molho Verde + 🫒 2x Molho Azeitona', price: 0, status: 1, is_sold_separately: false },
    { app_item_id: 'mod_molho_casal_verde', item_name: '🌿 4x Molho Verde de Ervas (Só Verde)', price: 0, status: 1, is_sold_separately: false },
    { app_item_id: 'mod_molho_casal_azeitona', item_name: '🫒 4x Molho de Azeitona Azapa (Só Azeitona)', price: 0, status: 1, is_sold_separately: false },

    // Molhos Cortesia da Casa - Família (3 lanches)
    { app_item_id: 'mod_molho_familia_misto', item_name: '🌿 3x Molho Verde + 🫒 3x Molho Azeitona', price: 0, status: 1, is_sold_separately: false },
    { app_item_id: 'mod_molho_familia_verde', item_name: '🌿 6x Molho Verde de Ervas (Só Verde)', price: 0, status: 1, is_sold_separately: false },
    { app_item_id: 'mod_molho_familia_azeitona', item_name: '🫒 6x Molho de Azeitona Azapa (Só Azeitona)', price: 0, status: 1, is_sold_separately: false },

    // Opção de Dispensar Molhos (Comum a todos)
    { app_item_id: 'mod_molho_dispensar', item_name: '❌ Não enviar molhos (Dispensar cortesia)', price: 0, status: 1, is_sold_separately: false },

    // Retiradas (Grátis)
    { app_item_id: 'ret_milho', item_name: 'Sem Milho', price: 0, status: 1, is_sold_separately: false },
    { app_item_id: 'ret_ervilha', item_name: 'Sem Ervilha', price: 0, status: 1, is_sold_separately: false },
    { app_item_id: 'ret_vinagrete', item_name: 'Sem Vinagrete', price: 0, status: 1, is_sold_separately: false },
    { app_item_id: 'ret_pure', item_name: 'Sem Purê de Batata', price: 0, status: 1, is_sold_separately: false },
    { app_item_id: 'ret_palha', item_name: 'Sem Batata Palha', price: 0, status: 1, is_sold_separately: false },
    { app_item_id: 'ret_molho', item_name: "Sem Maionese Hellmann's", price: 0, status: 1, is_sold_separately: false },
    { app_item_id: 'ret_ketchup', item_name: 'Sem Ketchup', price: 0, status: 1, is_sold_separately: false },
    { app_item_id: 'ret_mostarda', item_name: 'Sem Mostarda', price: 0, status: 1, is_sold_separately: false },
    { app_item_id: 'ret_parmesao', item_name: 'Sem Queijo Parmesão', price: 0, status: 1, is_sold_separately: false },

    // Bebidas Lata / Água dos Combos
    { app_item_id: 'mod_coca_lata', item_name: '1x Coca-Cola Original 350ml (Lata)', price: 0, status: 1, is_sold_separately: false },
    { app_item_id: 'mod_coca_zero_lata', item_name: '1x Coca-Cola Zero 350ml (Lata)', price: 0, status: 1, is_sold_separately: false },
    { app_item_id: 'mod_delvalle_goiaba', item_name: '1x Suco Del Valle Goiaba 290ml (Lata)', price: 0, status: 1, is_sold_separately: false },
    { app_item_id: 'mod_delvalle_pessego', item_name: '1x Suco Del Valle Pêssego 290ml (Lata)', price: 0, status: 1, is_sold_separately: false },
    { app_item_id: 'mod_delvalle_limon', item_name: '1x Refresco Del Valle Limon Tropical 290ml', price: 0, status: 1, is_sold_separately: false },
    { app_item_id: 'mod_agua_mineral', item_name: '1x Água Mineral Cristal Gold 510ml (sem gás)', price: 0, status: 1, is_sold_separately: false },

    // Opções de Versão de Refrigerantes (Normal vs Zero)
    { app_item_id: 'mod_versao_coca_normal', item_name: '🔴 Original (Normal)', price: 0, status: 1, is_sold_separately: false },
    { app_item_id: 'mod_versao_coca_zero', item_name: '⚫ Zero Açúcar', price: 0, status: 1, is_sold_separately: false },
    { app_item_id: 'mod_versao_guarana_normal', item_name: '🟢 Tradicional (Normal)', price: 0, status: 1, is_sold_separately: false },
    { app_item_id: 'mod_versao_guarana_zero', item_name: '⚪ Zero Açúcar / Diet', price: 0, status: 1, is_sold_separately: false },

    // Bebidas Garrafa do Combo Família
    { app_item_id: 'mod_guarana_normal_1500ml', item_name: '🟢 1x Guaraná Antarctica 1,5L Normal (Incluso)', price: 0, status: 1, is_sold_separately: false },
    { app_item_id: 'mod_guarana_zero_1500ml', item_name: '⚪ 1x Guaraná Antarctica 1,5L Zero/Diet (Incluso)', price: 0, status: 1, is_sold_separately: false },
    { app_item_id: 'mod_coca_2500ml', item_name: '🔴 Upgrade: 1x Coca-Cola 2,5L Original', price: 300, status: 1, is_sold_separately: false },
    { app_item_id: 'mod_coca_zero_2500ml', item_name: '🔴 Upgrade: 1x Coca-Cola 2,5L Zero', price: 300, status: 1, is_sold_separately: false },

    // Adicionais Prefixados por Dog (Para Combos)
    { app_item_id: 'add_salsicha_dog1', item_name: '👉 1º Dog: + 1 Salsicha Sadia Extra', price: 490, activity_price: 290, status: 1, is_sold_separately: false },
    { app_item_id: 'add_catupiry_dog1', item_name: '👉 1º Dog: + Catupiry Original Extra (40g)', price: 690, status: 1, is_sold_separately: false },
    { app_item_id: 'add_bacon_dog1', item_name: '👉 1º Dog: + Bacon Crocante Extra em Cubos (40g)', price: 690, status: 1, is_sold_separately: false },
    { app_item_id: 'add_calabresa_dog1', item_name: '👉 1º Dog: + Calabresa Ralada Douradinha (40g)', price: 590, status: 1, is_sold_separately: false },
    { app_item_id: 'add_parmesao_dog1', item_name: '👉 1º Dog: + Parmesão Ralado Fresco (20g)', price: 450, status: 1, is_sold_separately: false },
    { app_item_id: 'add_pure_dog1', item_name: '👉 1º Dog: + Purê de Batata Artesanal Extra (80g)', price: 490, status: 1, is_sold_separately: false },
    { app_item_id: 'add_milho_dog1', item_name: '👉 1º Dog: + Milho Verde Extra', price: 350, activity_price: 200, status: 1, is_sold_separately: false },
    { app_item_id: 'add_ervilha_dog1', item_name: '👉 1º Dog: + Ervilha Extra', price: 350, status: 1, is_sold_separately: false },
    { app_item_id: 'add_molho_ervas_dog1', item_name: '👉 1º Dog: + Pote de Maionese de Ervas Frescas (30ml)', price: 450, status: 1, is_sold_separately: false },
    { app_item_id: 'add_molho_azeitona_dog1', item_name: '👉 1º Dog: + Pote de Maionese de Azeitonas Azapa (30ml)', price: 450, status: 1, is_sold_separately: false },
    { app_item_id: 'add_batata_palha_dog1', item_name: '👉 1º Dog: + Batata Palha Crocante Extra', price: 350, status: 1, is_sold_separately: false },

    { app_item_id: 'add_salsicha_dog2', item_name: '👉 2º Dog: + 1 Salsicha Sadia Extra', price: 490, activity_price: 290, status: 1, is_sold_separately: false },
    { app_item_id: 'add_catupiry_dog2', item_name: '👉 2º Dog: + Catupiry Original Extra (40g)', price: 690, status: 1, is_sold_separately: false },
    { app_item_id: 'add_bacon_dog2', item_name: '👉 2º Dog: + Bacon Crocante Extra em Cubos (40g)', price: 690, status: 1, is_sold_separately: false },
    { app_item_id: 'add_calabresa_dog2', item_name: '👉 2º Dog: + Calabresa Ralada Douradinha (40g)', price: 590, status: 1, is_sold_separately: false },
    { app_item_id: 'add_parmesao_dog2', item_name: '👉 2º Dog: + Parmesão Ralado Fresco (20g)', price: 450, status: 1, is_sold_separately: false },
    { app_item_id: 'add_pure_dog2', item_name: '👉 2º Dog: + Purê de Batata Artesanal Extra (80g)', price: 490, status: 1, is_sold_separately: false },
    { app_item_id: 'add_milho_dog2', item_name: '👉 2º Dog: + Milho Verde Extra', price: 350, activity_price: 200, status: 1, is_sold_separately: false },
    { app_item_id: 'add_ervilha_dog2', item_name: '👉 2º Dog: + Ervilha Extra', price: 350, status: 1, is_sold_separately: false },
    { app_item_id: 'add_molho_ervas_dog2', item_name: '👉 2º Dog: + Pote de Maionese de Ervas Frescas (30ml)', price: 450, status: 1, is_sold_separately: false },
    { app_item_id: 'add_molho_azeitona_dog2', item_name: '👉 2º Dog: + Pote de Maionese de Azeitonas Azapa (30ml)', price: 450, status: 1, is_sold_separately: false },
    { app_item_id: 'add_batata_palha_dog2', item_name: '👉 2º Dog: + Batata Palha Crocante Extra', price: 350, status: 1, is_sold_separately: false },

    { app_item_id: 'add_salsicha_dog3', item_name: '👉 3º Dog: + 1 Salsicha Sadia Extra', price: 490, activity_price: 290, status: 1, is_sold_separately: false },
    { app_item_id: 'add_catupiry_dog3', item_name: '👉 3º Dog: + Catupiry Original Extra (40g)', price: 690, status: 1, is_sold_separately: false },
    { app_item_id: 'add_bacon_dog3', item_name: '👉 3º Dog: + Bacon Crocante Extra em Cubos (40g)', price: 690, status: 1, is_sold_separately: false },
    { app_item_id: 'add_calabresa_dog3', item_name: '👉 3º Dog: + Calabresa Ralada Douradinha (40g)', price: 590, status: 1, is_sold_separately: false },
    { app_item_id: 'add_parmesao_dog3', item_name: '👉 3º Dog: + Parmesão Ralado Fresco (20g)', price: 450, status: 1, is_sold_separately: false },
    { app_item_id: 'add_pure_dog3', item_name: '👉 3º Dog: + Purê de Batata Artesanal Extra (80g)', price: 490, status: 1, is_sold_separately: false },
    { app_item_id: 'add_milho_dog3', item_name: '👉 3º Dog: + Milho Verde Extra', price: 350, activity_price: 200, status: 1, is_sold_separately: false },
    { app_item_id: 'add_ervilha_dog3', item_name: '👉 3º Dog: + Ervilha Extra', price: 350, status: 1, is_sold_separately: false },
    { app_item_id: 'add_molho_ervas_dog3', item_name: '👉 3º Dog: + Pote de Maionese de Ervas Frescas (30ml)', price: 450, status: 1, is_sold_separately: false },
    { app_item_id: 'add_molho_azeitona_dog3', item_name: '👉 3º Dog: + Pote de Maionese de Azeitonas Azapa (30ml)', price: 450, status: 1, is_sold_separately: false },
    { app_item_id: 'add_batata_palha_dog3', item_name: '👉 3º Dog: + Batata Palha Crocante Extra', price: 350, status: 1, is_sold_separately: false },

    // 1. COMBOS OFICIAIS
    {
      app_item_id: 'combo_solo_classico',
      item_name: 'Combo Solo Clássico',
      price: 2490,
      activity_price: 2190,
      status: 1,
      is_sold_separately: true,
      short_desc: '1 Mordidaço Clássico (escolha No Pão ou No Prato) + 1 Bebida Gelada Lata/Água + 2 Potes de Maionese da Casa.',
      app_modifier_group_ids: ['mg_formato', 'mg_refri_1', 'mg_molhos_solo', 'mg_retirar', 'mg_adicionais']
    },
    {
      app_item_id: 'combo_solo_campeao',
      item_name: 'Combo Solo Campeão',
      price: 2990,
      activity_price: 2590,
      status: 1,
      is_sold_separately: true,
      short_desc: '1 Mordidaço em Dobro (2 salsichas Sadia e dobro de muçarela) + 1 Bebida Gelada Lata/Água + 2 Potes de Maionese da Casa. O campeão de vendas individual!',
      app_modifier_group_ids: ['mg_formato', 'mg_refri_1', 'mg_molhos_solo', 'mg_retirar', 'mg_adicionais']
    },
    {
      app_item_id: 'combo_completo_sobremesa',
      item_name: 'Combo Completo c/ Sobremesa',
      price: 3990,
      activity_price: 3799,
      status: 1,
      is_sold_separately: true,
      short_desc: '1 Mordidaço em Dobro (No Pão ou No Prato) + 1 Bebida Gelada Lata/Água + 1 Tortinha de Limão no Pote (160ml) + 2 Potes de Maionese da Casa (30ml). A janta completa com sobremesa!',
      app_modifier_group_ids: ['mg_formato', 'mg_refri_1', 'mg_molhos_solo', 'mg_retirar', 'mg_adicionais']
    },
    {
      app_item_id: 'combo_solo_tudao',
      item_name: 'Combo Solo Tudão',
      price: 4290,
      activity_price: 3999,
      status: 1,
      is_sold_separately: true,
      short_desc: '1 Mordidaço Tudão (o gigante da casa!) + 1 Bebida Gelada Lata/Água + 2 Potes de Maionese da Casa (30ml). Fartura máxima!',
      app_modifier_group_ids: ['mg_formato', 'mg_refri_1', 'mg_molhos_solo', 'mg_retirar', 'mg_adicionais']
    },
    {
      app_item_id: 'combo_casal',
      item_name: 'Combo Mordidaço Casal',
      price: 5990,
      activity_price: 5590,
      status: 1,
      is_sold_separately: true,
      short_desc: '2 Mordidaços em Dobro (escolha no Pão ou no Prato para cada um) + 2 Bebidas Geladas Lata/Água (escolha Coca, Del Valle ou Água) + 2 Potes de Molho Especial da Casa (30ml). A pedida perfeita para duas pessoas!',
      app_modifier_group_ids: ['mg_formato_dog1', 'mg_adicionais_dog1', 'mg_formato_dog2', 'mg_adicionais_dog2', 'mg_refri_1', 'mg_refri_2', 'mg_molhos_casal']
    },
    {
      app_item_id: 'combo_familia',
      item_name: 'Combo Família Mordidaço',
      price: 7490,
      activity_price: 6990,
      status: 1,
      is_sold_separately: true,
      short_desc: '2 Mordidaços em Dobro + 1 Mordidaço Clássico (escolha No Pão ou No Prato) + 1 Refrigerante 1,5L (Guaraná 1,5L incluso ou upgrade Coca 2,5L) + 3 Potes de Molho da Casa (30ml). Fartura garantida!',
      app_modifier_group_ids: ['mg_formato_dog1', 'mg_adicionais_dog1', 'mg_formato_dog2', 'mg_adicionais_dog2', 'mg_formato_dog3', 'mg_adicionais_dog3', 'mg_bebida_familia', 'mg_molhos_familia']
    },
    {
      app_item_id: 'combo_casal_vip',
      item_name: 'Combo Casal VIP (com Sobremesas)',
      price: 9690,
      status: 2,
      is_sold_separately: true,
      short_desc: '2 Mordidaços em Dobro + 2 Bebidas Geladas Lata/Água + 1 Tortinha de Limão (160ml) + 1 Escondidinho de Ninho com Nutella e Brownie (160ml) + 2 Potes de Maionese da Casa (30ml). A experiência completa a dois!',
      app_modifier_group_ids: ['mg_formato_dog1', 'mg_formato_dog2', 'mg_refri_1', 'mg_refri_2', 'mg_molhos_casal', 'mg_adicionais']
    },

    // 2. 6 HOT DOGS ARTESANAIS OFICIAIS (Com Escolha No Pão/No Prato, Molhos Cortesia, Retiradas e Adicionais)
    {
      app_item_id: 'dog_classico',
      item_name: 'Mordidaço Clássico',
      price: 2190,
      activity_price: 1890,
      status: 1,
      is_sold_separately: true,
      short_desc: 'Pão macio Bambini (70g/18cm), 1 salsicha Sadia, purê artesanal, maionese Hellmann\'s, ketchup, mostarda, milho, ervilha, vinagrete e batata palha.',
      app_modifier_group_ids: ['mg_formato', 'mg_molhos_solo', 'mg_retirar', 'mg_adicionais']
    },
    {
      app_item_id: 'dog_em_dobro',
      item_name: 'Mordidaço em Dobro',
      price: 2690,
      activity_price: 2190,
      status: 1,
      is_sold_separately: true,
      short_desc: 'O campeão de vendas! Pão macio Bambini (70g/18cm), 2 salsichas Sadia, o verdadeiro dobro de muçarela derretida, purê artesanal, maionese Hellmann\'s, vinagrete, milho, ervilha e batata palha.',
      app_modifier_group_ids: ['mg_formato', 'mg_molhos_solo', 'mg_retirar', 'mg_adicionais']
    },
    {
      app_item_id: 'dog_veg',
      item_name: 'Mordidaço Queijudo (VEG)',
      price: 3190,
      status: 1,
      is_sold_separately: true,
      short_desc: '🌱 Opção Vegetariana! Pão macio Bambini (70g/18cm), 2 palitos de queijo empanados crocantes puxa-puxa (Air Fryer sem óleo), purê artesanal, vinagrete, milho e batata palha.',
      app_modifier_group_ids: ['mg_formato', 'mg_molhos_solo', 'mg_retirar', 'mg_adicionais']
    },
    {
      app_item_id: 'dog_bacon',
      item_name: 'Mordidaço Bacon',
      price: 2890,
      activity_price: 2699,
      status: 1,
      is_sold_separately: true,
      short_desc: 'Pão macio Bambini (70g/18cm), 2 salsichas Sadia, bacon crocante em cubos, muçarela derretida, purê artesanal, maionese Hellmann\'s, vinagrete, milho, ervilha e batata palha.',
      app_modifier_group_ids: ['mg_formato', 'mg_molhos_solo', 'mg_retirar', 'mg_adicionais']
    },
    {
      app_item_id: 'dog_cremoso',
      item_name: 'Mordidaço Frango com Catupiry Original',
      price: 2990,
      activity_price: 2890,
      status: 1,
      is_sold_separately: true,
      short_desc: 'Pão macio Bambini (70g/18cm), 1 salsicha Sadia, frango desfiado temperado artesanal, Catupiry® Original cremoso legítimo, purê artesanal, maionese Hellmann\'s, milho, vinagrete e batata palha.',
      app_modifier_group_ids: ['mg_formato', 'mg_molhos_solo', 'mg_retirar', 'mg_adicionais']
    },
    {
      app_item_id: 'dog_tudao',
      item_name: 'Mordidaço Tudão',
      price: 3890,
      activity_price: 3790,
      status: 1,
      is_sold_separately: true,
      short_desc: 'O gigante da casa! Pão macio Bambini (70g/18cm), 1 salsicha Sadia, frango desfiado, Catupiry® Original, bacon em dobro, calabresa, muçarela dobro, purê artesanal e batata palha.',
      app_modifier_group_ids: ['mg_formato', 'mg_molhos_solo', 'mg_retirar', 'mg_adicionais']
    },

    // 2.5. LINHA KIDS & ENTRADAS NO POTE (250ML)
    {
      app_item_id: 'mordidinha_kids',
      item_name: 'Mordidinha Kids (Clássico no Pote 250ml)',
      price: 1290,
      status: 1,
      is_sold_separately: true,
      head_img: 'https://omordidaco.com.br/assets/produtos/kids_classico.jpg',
      short_desc: '👶 Perfeito para crianças ou petisco! Purê artesanal, salsicha Sadia em rodelinhas no molho caseiro, muçarela, milho e batata palha. Acompanha garfinho! (~180g).'
    },
    {
      app_item_id: 'mordidinha_bacon',
      item_name: 'Mordidinha Bacon & Queijo (Pote 250ml)',
      price: 1290,
      status: 1,
      is_sold_separately: true,
      head_img: 'https://omordidaco.com.br/assets/produtos/kids_bacon.jpg',
      short_desc: '🥓 Entradinha confort food! Purê artesanal, salsicha em rodelas no molho, muçarela derretida, cubinhos de bacon crocante e batata palha. Acompanha garfinho! (~185g).'
    },
    {
      app_item_id: 'mordidinha_cremoso',
      item_name: 'Mordidinha Cremoso - Frango c/ Catupiry (Pote 250ml)',
      price: 1290,
      status: 1,
      is_sold_separately: true,
      head_img: 'https://omordidaco.com.br/assets/produtos/kids_cremoso.jpg',
      short_desc: '🍗 Purê artesanal, salsicha em rodelas, frango desfiado temperado, legítimo Catupiry® Original cremoso, muçarela e batata palha. Acompanha garfinho! (~190g).'
    },

    // 3. SOBREMESAS ARTESANAIS NO POTE (170ML)
    {
      app_item_id: 'sobremesa_tortinha_limao',
      item_name: 'Tortinha de Limão no Pote (160ml)',
      price: 1290,
      status: 1,
      is_sold_separately: true,
      short_desc: 'Farofa crocante de biscoito maisena e manteiga, creme aveludado de limão fresco e raspas de limão verde. Acompanha colherzinha lacrada! (~161g).'
    },
    {
      app_item_id: 'sobremesa_escondidinho_nutella',
      item_name: 'Escondidinho de Ninho com Nutella e Brownie (160ml)',
      price: 2190,
      activity_price: 1590,
      status: 1,
      is_sold_separately: true,
      head_img: 'https://omordidaco.com.br/assets/produtos/escondidinho_nutella.jpg',
      short_desc: 'Brigadeiro cremoso de Leite Ninho® (leite condensado, creme de leite e manteiga), brownie artesanal nobre e Nutella® Ferrero pura. Acompanha colherzinha lacrada! (~155g).'
    },

    // 3. ADICIONAIS EXTRAS (Vendidos apenas como acompanhamento de lanches)
    { app_item_id: 'add_salsicha', item_name: '1 Salsicha Sadia Extra', price: 490, status: 1, is_sold_separately: false, head_img: 'https://omordidaco.com.br/assets/produtos/salsicha_extra.jpg', short_desc: 'Salsicha Sadia cozida no molho especial' },
    { app_item_id: 'add_catupiry', item_name: 'Catupiry Original Extra (40g)', price: 690, status: 1, is_sold_separately: false, head_img: 'https://omordidaco.com.br/assets/produtos/catupiry_extra.jpg', short_desc: 'Legítimo Catupiry cremoso' },
    { app_item_id: 'add_bacon', item_name: 'Bacon Crocante Extra em Cubos (40g)', price: 690, status: 1, is_sold_separately: false, head_img: 'https://omordidaco.com.br/assets/produtos/bacon_cubos.jpg', short_desc: 'Bacon em cubos douradinho e sequinho' },
    { app_item_id: 'add_calabresa', item_name: 'Calabresa Ralada Douradinha (40g)', price: 590, status: 1, is_sold_separately: false, head_img: 'https://omordidaco.com.br/assets/produtos/calabresa_ralada.jpg', short_desc: 'Calabresa fininha refogada' },
    { app_item_id: 'add_parmesao', item_name: 'Parmesão Ralado Fresco (20g)', price: 450, status: 1, is_sold_separately: false, head_img: 'https://omordidaco.com.br/assets/produtos/parmesao_extra.jpg', short_desc: 'Ralado na hora' },
    { app_item_id: 'add_pure', item_name: 'Purê de Batata Artesanal Extra (80g)', price: 490, status: 1, is_sold_separately: false, head_img: 'https://omordidaco.com.br/assets/produtos/pure_extra.png', short_desc: 'Purê de batata artesanal cremoso' },
    { app_item_id: 'add_milho', item_name: 'Milho Verde Extra', price: 350, status: 1, is_sold_separately: false, head_img: 'https://omordidaco.com.br/assets/produtos/milho_extra.jpg', short_desc: 'Milho verde selecionado' },
    { app_item_id: 'add_ervilha', item_name: 'Ervilha Extra', price: 350, status: 1, is_sold_separately: false, head_img: 'https://omordidaco.com.br/assets/produtos/ervilha_extra.jpg', short_desc: 'Ervilha fresca tenra' },
    { app_item_id: 'add_molho_ervas', item_name: 'Pote de Maionese de Ervas Frescas (30ml)', price: 450, status: 1, is_sold_separately: false, head_img: 'https://omordidaco.com.br/assets/produtos/maionese_verde_extra.webp', short_desc: 'Maionese temperada com ervas frescas em potinho de 30ml' },
    { app_item_id: 'add_molho_azeitona', item_name: 'Pote de Maionese de Azeitonas Azapa (30ml)', price: 450, status: 1, is_sold_separately: false, head_img: 'https://omordidaco.com.br/assets/produtos/maionese_azeitona_extra.webp', short_desc: 'Maionese temperada com azeitonas pretas Azapa em potinho de 30ml' },
    { app_item_id: 'add_batata_palha', item_name: 'Batata Palha Crocante Extra', price: 350, status: 1, is_sold_separately: false, head_img: 'https://omordidaco.com.br/assets/produtos/batata_palha-Extra.webp', short_desc: 'Batata palha fininha crocante' },

    // 4. BEBIDAS GELADAS
    { app_item_id: 'agua_mineral_sem_gas', item_name: 'Água Mineral Cristal Gold 510ml (sem gás)', price: 500, status: 1, is_sold_separately: true, head_img: 'https://omordidaco.com.br/assets/produtos/agua_sem_gas.jpg', short_desc: 'Garrafa 510ml gelada' },
    { app_item_id: 'agua_mineral_com_gas', item_name: 'Água Mineral Nestlé Pureza Vital 510ml (com gás)', price: 550, status: 1, is_sold_separately: true, head_img: 'https://omordidaco.com.br/assets/produtos/agua_com_gas.jpg', short_desc: 'Garrafa 510ml gelada' },
    { app_item_id: 'refri_coca_lata', item_name: 'Coca-Cola 350ml Lata (Normal ou Zero)', price: 790, status: 1, is_sold_separately: true, head_img: 'https://omordidaco.com.br/assets/produtos/coca-normal_lata.jpg', short_desc: 'Lata 350ml gelada. Escolha Normal (Original) ou Zero Açúcar.', app_modifier_group_ids: ['mg_versao_coca_lata'] },
    { app_item_id: 'suco_delvalle_goiaba', item_name: 'Suco Del Valle Goiaba 290ml (Lata)', price: 850, status: 1, is_sold_separately: true, head_img: 'https://omordidaco.com.br/assets/produtos/dell_valle_goiaba.jpg', short_desc: 'Lata 290ml gelada' },
    { app_item_id: 'suco_delvalle_pessego', item_name: 'Suco Del Valle Pêssego 290ml (Lata)', price: 850, status: 1, is_sold_separately: true, head_img: 'https://omordidaco.com.br/assets/produtos/dell_valle_pessego.jpg', short_desc: 'Lata 290ml gelada' },
    { app_item_id: 'suco_delvalle_limon', item_name: 'Refresco Del Valle Limon Tropical 290ml', price: 850, status: 1, is_sold_separately: true, head_img: 'https://omordidaco.com.br/assets/produtos/dell_valle_limonada.jpg', short_desc: 'Lata 290ml refrescante e gelada' },
    { app_item_id: 'cerveja_original_lata', item_name: 'Cerveja Original 350ml (Lata)', price: 990, status: 1, is_sold_separately: true, head_img: 'https://omordidaco.com.br/assets/produtos/original_lata.webp', short_desc: 'Lata 350ml trincando de gelada' },
    { app_item_id: 'cerveja_heineken_ln', item_name: 'Cerveja Heineken 330ml (Long Neck)', price: 1290, status: 1, is_sold_separately: true, head_img: 'https://omordidaco.com.br/assets/produtos/heineken_longneck.jpg', short_desc: 'Long Neck 330ml gelada' },
    { app_item_id: 'refri_guarana_1500ml', item_name: 'Guaraná Antarctica 1,5 Litros (Normal ou Zero)', price: 1490, status: 1, is_sold_separately: true, head_img: 'https://omordidaco.com.br/assets/produtos/guarana_15_litros.jpg', short_desc: 'Garrafa 1,5 Litros gelada. Escolha Tradicional ou Zero Açúcar/Diet.', app_modifier_group_ids: ['mg_versao_guarana_15'] },
    { app_item_id: 'refri_coca_2500ml', item_name: 'Coca-Cola 2,5 Litros (Normal ou Zero)', price: 2190, status: 1, is_sold_separately: true, head_img: 'https://omordidaco.com.br/assets/produtos/coca_cola_2_5_litros.webp', short_desc: 'Garrafa 2,5 Litros tamanho família gelada. Escolha Normal (Original) ou Zero Açúcar.', app_modifier_group_ids: ['mg_versao_coca_25'] }
  ];

  // Grupos de Modificadores (Formatos, Molhos Cortesia, Retiradas e Adicionais)
  const modifier_groups = [
    {
      app_modifier_group_id: 'mg_versao_coca_lata',
      modifier_group_name: 'Escolha a Versão da Coca-Cola (Obrigatório)',
      is_required: 1,
      quantity_min_permitted: 1,
      quantity_max_permitted: 1,
      buy_mode: 0,
      app_mg_items: [
        { app_item_id: 'mod_versao_coca_normal', price: 0 },
        { app_item_id: 'mod_versao_coca_zero', price: 0 }
      ]
    },
    {
      app_modifier_group_id: 'mg_versao_guarana_15',
      modifier_group_name: 'Escolha a Versão do Guaraná (Obrigatório)',
      is_required: 1,
      quantity_min_permitted: 1,
      quantity_max_permitted: 1,
      buy_mode: 0,
      app_mg_items: [
        { app_item_id: 'mod_versao_guarana_normal', price: 0 },
        { app_item_id: 'mod_versao_guarana_zero', price: 0 }
      ]
    },
    {
      app_modifier_group_id: 'mg_versao_coca_25',
      modifier_group_name: 'Escolha a Versão da Coca-Cola 2,5L (Obrigatório)',
      is_required: 1,
      quantity_min_permitted: 1,
      quantity_max_permitted: 1,
      buy_mode: 0,
      app_mg_items: [
        { app_item_id: 'mod_versao_coca_normal', price: 0 },
        { app_item_id: 'mod_versao_coca_zero', price: 0 }
      ]
    },
    {
      app_modifier_group_id: 'mg_formato',
      modifier_group_name: 'Escolha o Formato do Hot Dog',
      is_required: 1,
      quantity_min_permitted: 1,
      quantity_max_permitted: 1,
      buy_mode: 0,
      app_mg_items: [
        { app_item_id: 'mod_pao', price: 0 },
        { app_item_id: 'mod_prato', price: 200 }
      ]
    },
    {
      app_modifier_group_id: 'mg_molhos_solo',
      modifier_group_name: '🎁 Escolha os Molhos Cortesia (Obrigatório)',
      is_required: 1,
      quantity_min_permitted: 1,
      quantity_max_permitted: 1,
      buy_mode: 0,
      app_mg_items: [
        { app_item_id: 'mod_molho_solo_misto', price: 0 },
        { app_item_id: 'mod_molho_solo_verde', price: 0 },
        { app_item_id: 'mod_molho_solo_azeitona', price: 0 },
        { app_item_id: 'mod_molho_dispensar', price: 0 }
      ]
    },
    {
      app_modifier_group_id: 'mg_molhos_casal',
      modifier_group_name: '🎁 Escolha os Molhos Cortesia (Obrigatório)',
      is_required: 1,
      quantity_min_permitted: 1,
      quantity_max_permitted: 1,
      buy_mode: 0,
      app_mg_items: [
        { app_item_id: 'mod_molho_casal_misto', price: 0 },
        { app_item_id: 'mod_molho_casal_verde', price: 0 },
        { app_item_id: 'mod_molho_casal_azeitona', price: 0 },
        { app_item_id: 'mod_molho_dispensar', price: 0 }
      ]
    },
    {
      app_modifier_group_id: 'mg_molhos_familia',
      modifier_group_name: '🎁 Escolha os Molhos Cortesia (Obrigatório)',
      is_required: 1,
      quantity_min_permitted: 1,
      quantity_max_permitted: 1,
      buy_mode: 0,
      app_mg_items: [
        { app_item_id: 'mod_molho_familia_misto', price: 0 },
        { app_item_id: 'mod_molho_familia_verde', price: 0 },
        { app_item_id: 'mod_molho_familia_azeitona', price: 0 },
        { app_item_id: 'mod_molho_dispensar', price: 0 }
      ]
    },
    {
      app_modifier_group_id: 'mg_retirar',
      modifier_group_name: 'Deseja Retirar Algo deste Dog? (Opcional)',
      is_required: 2,
      quantity_min_permitted: 0,
      quantity_max_permitted: 8,
      buy_mode: 0,
      app_mg_items: [
        { app_item_id: 'ret_milho', price: 0 },
        { app_item_id: 'ret_ervilha', price: 0 },
        { app_item_id: 'ret_vinagrete', price: 0 },
        { app_item_id: 'ret_pure', price: 0 },
        { app_item_id: 'ret_palha', price: 0 },
        { app_item_id: 'ret_molho', price: 0 },
        { app_item_id: 'ret_ketchup', price: 0 },
        { app_item_id: 'ret_mostarda', price: 0 },
        { app_item_id: 'ret_parmesao', price: 0 }
      ]
    },
    {
      app_modifier_group_id: 'mg_adicionais',
      modifier_group_name: '🥫 Turbinar com Adicionais Extras? (Opcional)',
      is_required: 2,
      quantity_min_permitted: 0,
      quantity_max_permitted: 10,
      buy_mode: 0,
      app_mg_items: [
        { app_item_id: 'add_salsicha', price: 490 },
        { app_item_id: 'add_catupiry', price: 690 },
        { app_item_id: 'add_bacon', price: 690 },
        { app_item_id: 'add_calabresa', price: 590 },
        { app_item_id: 'add_parmesao', price: 450 },
        { app_item_id: 'add_pure', price: 490 },
        { app_item_id: 'add_milho', price: 350 },
        { app_item_id: 'add_ervilha', price: 350 },
        { app_item_id: 'add_molho_ervas', price: 450 },
        { app_item_id: 'add_molho_azeitona', price: 450 },
        { app_item_id: 'add_batata_palha', price: 350 }
      ]
    },
    {
      app_modifier_group_id: 'mg_adicionais_dog1',
      modifier_group_name: '🥫 1º Dog (Mordidaço em Dobro): Turbinar c/ Adicionais? (Opcional)',
      is_required: 2,
      quantity_min_permitted: 0,
      quantity_max_permitted: 10,
      buy_mode: 0,
      app_mg_items: [
        { app_item_id: 'add_salsicha_dog1', price: 490 },
        { app_item_id: 'add_catupiry_dog1', price: 690 },
        { app_item_id: 'add_bacon_dog1', price: 690 },
        { app_item_id: 'add_calabresa_dog1', price: 590 },
        { app_item_id: 'add_parmesao_dog1', price: 450 },
        { app_item_id: 'add_pure_dog1', price: 490 },
        { app_item_id: 'add_milho_dog1', price: 350 },
        { app_item_id: 'add_ervilha_dog1', price: 350 },
        { app_item_id: 'add_molho_ervas_dog1', price: 450 },
        { app_item_id: 'add_molho_azeitona_dog1', price: 450 },
        { app_item_id: 'add_batata_palha_dog1', price: 350 }
      ]
    },
    {
      app_modifier_group_id: 'mg_adicionais_dog2',
      modifier_group_name: '🥫 2º Dog (Mordidaço em Dobro): Turbinar c/ Adicionais? (Opcional)',
      is_required: 2,
      quantity_min_permitted: 0,
      quantity_max_permitted: 10,
      buy_mode: 0,
      app_mg_items: [
        { app_item_id: 'add_salsicha_dog2', price: 490 },
        { app_item_id: 'add_catupiry_dog2', price: 690 },
        { app_item_id: 'add_bacon_dog2', price: 690 },
        { app_item_id: 'add_calabresa_dog2', price: 590 },
        { app_item_id: 'add_parmesao_dog2', price: 450 },
        { app_item_id: 'add_pure_dog2', price: 490 },
        { app_item_id: 'add_milho_dog2', price: 350 },
        { app_item_id: 'add_ervilha_dog2', price: 350 },
        { app_item_id: 'add_molho_ervas_dog2', price: 450 },
        { app_item_id: 'add_molho_azeitona_dog2', price: 450 },
        { app_item_id: 'add_batata_palha_dog2', price: 350 }
      ]
    },
    {
      app_modifier_group_id: 'mg_adicionais_dog3',
      modifier_group_name: '🥫 3º Dog (Mordidaço Clássico): Turbinar c/ Adicionais? (Opcional)',
      is_required: 2,
      quantity_min_permitted: 0,
      quantity_max_permitted: 10,
      buy_mode: 0,
      app_mg_items: [
        { app_item_id: 'add_salsicha_dog3', price: 490 },
        { app_item_id: 'add_catupiry_dog3', price: 690 },
        { app_item_id: 'add_bacon_dog3', price: 690 },
        { app_item_id: 'add_calabresa_dog3', price: 590 },
        { app_item_id: 'add_parmesao_dog3', price: 450 },
        { app_item_id: 'add_pure_dog3', price: 490 },
        { app_item_id: 'add_milho_dog3', price: 350 },
        { app_item_id: 'add_ervilha_dog3', price: 350 },
        { app_item_id: 'add_molho_ervas_dog3', price: 450 },
        { app_item_id: 'add_molho_azeitona_dog3', price: 450 },
        { app_item_id: 'add_batata_palha_dog3', price: 350 }
      ]
    },
    {
      app_modifier_group_id: 'mg_formato_dog1',
      modifier_group_name: '1º Dog (Mordidaço em Dobro): Escolha o Formato',
      is_required: 1,
      quantity_min_permitted: 1,
      quantity_max_permitted: 1,
      buy_mode: 0,
      app_mg_items: [
        { app_item_id: 'mod_pao', price: 0 },
        { app_item_id: 'mod_prato', price: 200 }
      ]
    },
    {
      app_modifier_group_id: 'mg_formato_dog2',
      modifier_group_name: '2º Dog (Mordidaço em Dobro): Escolha o Formato',
      is_required: 1,
      quantity_min_permitted: 1,
      quantity_max_permitted: 1,
      buy_mode: 0,
      app_mg_items: [
        { app_item_id: 'mod_pao', price: 0 },
        { app_item_id: 'mod_prato', price: 200 }
      ]
    },
    {
      app_modifier_group_id: 'mg_formato_dog3',
      modifier_group_name: '3º Dog (Mordidaço Clássico): Escolha o Formato',
      is_required: 1,
      quantity_min_permitted: 1,
      quantity_max_permitted: 1,
      buy_mode: 0,
      app_mg_items: [
        { app_item_id: 'mod_pao', price: 0 },
        { app_item_id: 'mod_prato', price: 200 }
      ]
    },
    {
      app_modifier_group_id: 'mg_refri_1',
      modifier_group_name: '1º Bebida do Combo (Lata 350ml ou Água)',
      is_required: 1,
      quantity_min_permitted: 1,
      quantity_max_permitted: 1,
      buy_mode: 0,
      app_mg_items: [
        { app_item_id: 'mod_coca_lata', price: 0 },
        { app_item_id: 'mod_coca_zero_lata', price: 0 },
        { app_item_id: 'mod_delvalle_goiaba', price: 0 },
        { app_item_id: 'mod_delvalle_pessego', price: 0 },
        { app_item_id: 'mod_delvalle_limon', price: 0 },
        { app_item_id: 'mod_agua_mineral', price: 0 }
      ]
    },
    {
      app_modifier_group_id: 'mg_refri_2',
      modifier_group_name: '2º Bebida do Combo (Lata 350ml ou Água)',
      is_required: 1,
      quantity_min_permitted: 1,
      quantity_max_permitted: 1,
      buy_mode: 0,
      app_mg_items: [
        { app_item_id: 'mod_coca_lata', price: 0 },
        { app_item_id: 'mod_coca_zero_lata', price: 0 },
        { app_item_id: 'mod_delvalle_goiaba', price: 0 },
        { app_item_id: 'mod_delvalle_pessego', price: 0 },
        { app_item_id: 'mod_delvalle_limon', price: 0 },
        { app_item_id: 'mod_agua_mineral', price: 0 }
      ]
    },
    {
      app_modifier_group_id: 'mg_bebida_familia',
      modifier_group_name: 'Escolha a Bebida da Família',
      is_required: 1,
      quantity_min_permitted: 1,
      quantity_max_permitted: 1,
      buy_mode: 0,
      app_mg_items: [
        { app_item_id: 'mod_guarana_normal_1500ml', price: 0 },
        { app_item_id: 'mod_guarana_zero_1500ml', price: 0 },
        { app_item_id: 'mod_coca_2500ml', price: 300 },
        { app_item_id: 'mod_coca_zero_2500ml', price: 300 }
      ]
    }
  ];

  // Ordena os itens de cada categoria por preço estritamente crescente (do mais barato ao mais caro)
  categories.forEach(cat => {
    cat.app_item_ids.sort((idA, idB) => {
      const itemA = items.find(i => i.app_item_id === idA);
      const itemB = items.find(i => i.app_item_id === idB);
      return (itemA?.price || 0) - (itemB?.price || 0);
    });
  });

  // Ordena também o array principal de items na exata sequência de exibição das categorias
  const itensFinaisOrdenados = [];
  // 1. Modificadores internos
  items.filter(i => !i.is_sold_separately).forEach(i => itensFinaisOrdenados.push(i));
  // 2. Itens das categorias na ordem estrita crescente de app_item_ids
  categories.forEach(cat => {
    cat.app_item_ids.forEach(itemId => {
      const it = items.find(i => i.app_item_id === itemId);
      if (it && !itensFinaisOrdenados.includes(it)) {
        itensFinaisOrdenados.push(it);
      }
    });
  });

  const payload = {
    auth_token: token,
    menus,
    categories,
    items: itensFinaisOrdenados,
    modifier_groups
  };

  const res = await fetch(`${BASE_URL}/v3/item/item/upload`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  const data = await res.json();
  console.log('HTTP Status:', res.status);
  console.log('Resposta 99Food:', JSON.stringify(data, null, 2));
}

sincronizarCardapioCompleto();
