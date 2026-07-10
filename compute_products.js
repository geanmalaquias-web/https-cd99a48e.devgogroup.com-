// Standalone script that replicates the exact PRODUCTS-building logic from app.js
// (14 hardcoded seed products + all CATALOG_IMPORT_BATCHES from catalog-seed-data.js)
// so we can dump the *exact* current catalog to JSON and seed the database with it,
// with zero behavior drift from what's live today.

global.window = {};
const fs = require('fs');
eval(fs.readFileSync('catalog-seed-data.js', 'utf8'));

function categoriaFor(produto) {
  const p = produto.toLowerCase();
  if (p.includes('mala')) return 'Malas';
  if (p.includes('tote') || p.includes('mochila') || p.includes('bolsa') || p.includes('necessaire') || p.includes('lancheira')) return 'Têxteis';
  if (p.includes('garrafa') || p.includes('copo') || p.includes('taça') || p.includes('térmic')) return 'Térmicos';
  if (p.includes('capinha')) return 'Capinhas';
  return 'Outros';
}

const categorySeqCounters = {};
function nextCategorySeq(categoria) {
  categorySeqCounters[categoria] = (categorySeqCounters[categoria] || 0) + 1;
  return categorySeqCounters[categoria];
}

const COLOR_CODE_MAP = {
  'preto':1, 'branco':1, 'rosa':1, 'rosa claro':1, 'vinho':1, 'bordô':1,
  'lilás':1, 'roxo':1, 'azul':1, 'azul marinho':1, 'azul claro':1, 'verde':1,
  'vermelho':1, 'nude':1, 'bege':1, 'cinza':1, 'dourado':1, 'prateado':1,
  'laranja':1, 'amarelo':1, 'pink':1, 'marrom':1, 'off-white':1,
};
function detectColorFromText(text) {
  const t = text.toLowerCase();
  for (const cor of Object.keys(COLOR_CODE_MAP)) {
    if (t.includes(cor)) return cor;
  }
  return null;
}

const PRODUCTS = [
  { id:'p1',  produto:'Garrafa Fresh 650', estampa:'Brasão Grifinória', franquia:'Harry Potter', price:84.94 },
  { id:'p2',  produto:'Garrafa Fresh 950', estampa:'Mapa do Maroto',    franquia:'Harry Potter', price:90.61 },
  { id:'p3',  produto:'Copo Life 880',      estampa:'Pomo de Ouro',      franquia:'Harry Potter', price:107.10 },
  { id:'p4',  produto:'Capinha',            estampa:'Dobby',             franquia:'Harry Potter', price:26.41 },
  { id:'p5',  produto:'Tote Daily',         estampa:'Hogwarts',          franquia:'Harry Potter', price:124.10 },
  { id:'p6',  produto:'Necessaire Makeup',  estampa:'Brasão Corvinal',   franquia:'Harry Potter', price:61.77 },
  { id:'p7',  produto:'Garrafa Fresh 650', estampa:'Central Perk',      franquia:'Friends', price:84.94 },
  { id:'p8',  produto:'Copo Life 1170',     estampa:"Monica's Door",     franquia:'Friends', price:118.43 },
  { id:'p9',  produto:'Capinha',            estampa:'Logo Friends',      franquia:'Friends', price:26.41 },
  { id:'p10', produto:'Mala Joy',            estampa:'Central Perk',      franquia:'Friends', price:135.43 },
  { id:'p11', produto:'Bolsa Joy',           estampa:'Logo Friends',      franquia:'Friends', price:146.00 },
  { id:'p12', produto:'Garrafa Fresh 650', estampa:'',                  franquia:'Geral', price:73.61, linha:'Lisa', cor:'lilás' },
  { id:'p13', produto:'Copo Life 880',      estampa:'',                  franquia:'Geral', price:95.77, linha:'Lisa', cor:'preto' },
  { id:'p14', produto:'Tote Puffer',         estampa:'',                  franquia:'Geral', price:152.43, cor:'rosa' },
].map(p => {
  const categoria = categoriaFor(p.produto);
  const name = [p.produto, p.franquia, p.estampa].filter(Boolean).join(' - ');
  return { ...p, categoria, name, image: '', cor: p.cor || '', seq: nextCategorySeq(categoria), dedupKey: name.toLowerCase() + '|' };
});

const KNOWN_PRODUTO_KEYS = [
  'Garrafa Térmica Fresh 650', 'Garrafa Fresh 650', 'Garrafa Térmica Fresh 950', 'Garrafa Fresh 950',
  'Garrafa Mini 350', 'Garrafa Pro 750', 'Garrafa Flip Pro', 'Garrafa Magsafe', 'Garrafa Urban',
  'Copo Térmico Life 1170', 'Copo Life 1170', 'Copo Life 1,2', 'Copo Térmico Life 880', 'Copo Life 880', 'Copo Life 0,9',
  'Copo Vibe', 'Taça Térmica',
  'Tote Puffer', 'Tote Puff', 'Tote Daily', 'Tote Pop', 'Tote Mini',
  'Mala Trip', 'Mala Joy',
  'Mochila Executiva', 'Mochila Voyage', 'Mochila Fun', 'Mochila Pop',
  'Bolsa Térmica Fruit Pro', 'Bolsa de Garrafa', 'Bolsa Voyage', 'Bolsa Moove', 'Bolsa Joy',
  'Necessaire Makup', 'Necessaire Makeup', 'Necessaire Trip', 'Necessaire Puffer',
  'Lancheira Fruit', 'Capinha',
  'Garrafa Fresh', 'Garrafa Mini', 'Garrafa Pro', 'Copo Life',
];
const PRODUTO_ALIASES = {
  'Garrafa Térmica Fresh 650': 'Garrafa Fresh 650',
  'Garrafa Térmica Fresh 950': 'Garrafa Fresh 950',
  'Copo Térmico Life 1170': 'Copo Life 1170',
  'Copo Life 1,2': 'Copo Life 1170',
  'Copo Térmico Life 880': 'Copo Life 880',
  'Copo Life 0,9': 'Copo Life 880',
  'Necessaire Makup': 'Necessaire Makeup',
  'Tote Puff': 'Tote Puffer',
  'Garrafa Fresh': 'Garrafa Fresh 650',
  'Garrafa Mini': 'Garrafa Mini 350',
  'Garrafa Pro': 'Garrafa Pro 750',
  'Copo Life': 'Copo Life 880',
};
function matchProduto(str) {
  let normalized = str.trim().replace(/(\d+)\s*(ml|l|kg|g)\s*$/i, '$1').trim();
  normalized = normalized.replace(/\s*\+\s*ebook\s*$/i, '').trim();
  normalized = normalized.replace(/^(Garrafa|Copo)\s+T[ée]rmic[ao]\s+/i, '$1 ');
  const lower = normalized.toLowerCase();
  for (const key of KNOWN_PRODUTO_KEYS) {
    if (lower.startsWith(key.toLowerCase())) return PRODUTO_ALIASES[key] || key;
  }
  return null;
}

const FRANQUIA_KEYWORDS = [
  { franquia: 'Harry Potter', keywords: ['harry potter','hogwarts','grifinória','sonserina','corvinal','lufa-lufa','dobby','maroto','pomo'] },
  { franquia: 'Friends', keywords: ['friends','central perk','monica'] },
];
function detectFranquiaFromText(text) {
  const t = text.toLowerCase();
  for (const f of FRANQUIA_KEYWORDS) if (f.keywords.some(k => t.includes(k))) return f.franquia;
  return null;
}
function franquiaFromUrl(url) {
  const m = String(url || '').match(/\/collections\/([^/?]+)/);
  if (!m) return null;
  return m[1].split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
}

const PRICE_TABLE = [
  { key: 'Garrafa Fresh 650', price: 84.94 }, { key: 'Garrafa Fresh 950', price: 90.61 },
  { key: 'Garrafa Mini 350', price: 73.61 }, { key: 'Garrafa Pro 750', price: 112.77 },
  { key: 'Garrafa Flip Pro', price: 132.67 },
  { key: 'Garrafa Magsafe', price: 146.77 }, { key: 'Garrafa Urban', price: 61.77 },
  { key: 'Copo Life 1170', price: 118.43 }, { key: 'Copo Life 880', price: 107.10 },
  { key: 'Copo Vibe', price: 78.77 }, { key: 'Taça Térmica', price: 118.43 },
  { key: 'Tote Puffer', price: 152.43 }, { key: 'Tote Daily', price: 124.10 },
  { key: 'Tote Pop', price: 112.77 }, { key: 'Tote Mini', price: 124.10 },
  { key: 'Mala Trip', price: 282.70 }, { key: 'Mala Joy', price: 135.43 },
  { key: 'Mochila Executiva', price: 152.43 }, { key: 'Mochila Voyage', price: 220.43 },
  { key: 'Mochila Fun', price: 186.43 }, { key: 'Mochila Pop', price: 112.77 },
  { key: 'Bolsa Térmica Fruit Pro', price: 133.27 }, { key: 'Bolsa de Garrafa', price: 109.00 },
  { key: 'Bolsa Voyage', price: 246.00 }, { key: 'Bolsa Moove', price: 118.43 }, { key: 'Bolsa Joy', price: 146.00 },
  { key: 'Necessaire Makeup', price: 61.77 }, { key: 'Necessaire Trip', price: 44.77 }, { key: 'Necessaire Puffer', price: 33.94 },
  { key: 'Lancheira Fruit', price: 130.33 }, { key: 'Capinha', price: 26.41 },
];
const PRICE_TABLE_LISOS = [
  { key: 'Garrafa Fresh 650', price: 73.61 }, { key: 'Garrafa Fresh 950', price: 79.28 },
  { key: 'Garrafa Mini 350', price: 62.28 }, { key: 'Garrafa Pro 750', price: 101.43 },
  { key: 'Garrafa Flip Pro', price: 115.42 },
  { key: 'Garrafa Magsafe', price: 129.77 }, { key: 'Garrafa Urban', price: 50.94 },
  { key: 'Copo Life 1170', price: 107.10 }, { key: 'Copo Life 880', price: 95.77 },
  { key: 'Copo Vibe', price: 67.43 }, { key: 'Taça Térmica', price: 118.43 },
  { key: 'Tote Puffer', price: 152.43 }, { key: 'Tote Daily', price: 112.77 },
  { key: 'Tote Pop', price: 101.43 }, { key: 'Tote Mini', price: 107.10 },
  { key: 'Mala Trip', price: 270.11 }, { key: 'Mala Joy', price: 124.10 },
  { key: 'Mochila Executiva', price: 135.43 }, { key: 'Mochila Voyage', price: 209.10 },
  { key: 'Mochila Fun', price: 186.43 }, { key: 'Mochila Pop', price: 101.43 },
  { key: 'Bolsa Térmica Fruit Pro', price: 133.27 }, { key: 'Bolsa de Garrafa', price: 109.00 },
  { key: 'Bolsa Voyage', price: 246.00 }, { key: 'Bolsa Moove', price: 101.43 }, { key: 'Bolsa Joy', price: 146.00 },
  { key: 'Necessaire Makeup', price: 61.77 }, { key: 'Necessaire Trip', price: 39.61 }, { key: 'Necessaire Puffer', price: 33.94 },
  { key: 'Lancheira Fruit', price: 113.28 }, { key: 'Capinha', price: 26.41 },
];
function getPrice(produto, table) {
  const clean = produto.toLowerCase();
  for (const entry of table) if (clean.includes(entry.key.toLowerCase())) return entry.price;
  return null;
}

function parseName(name) {
  const parts = name.split(' - ').map(s => s.trim()).filter(Boolean);
  if (parts.length >= 3) {
    const matched = matchProduto(parts[0]);
    return { produto: matched || parts[0].replace(/\s*\+\s*ebook\s*$/i, '').trim(), colecao: parts[1], estampa: parts.slice(2).join(' - ') };
  }
  if (parts.length === 2) {
    const knownFranquias = FRANQUIA_KEYWORDS.map(f => f.franquia.toLowerCase());
    if (knownFranquias.includes(parts[0].toLowerCase())) return { produto: 'Capinha', colecao: parts[0], estampa: parts[1] };
    const matched = matchProduto(parts[0]);
    return { produto: matched || parts[0].replace(/\s*\+\s*ebook\s*$/i, '').trim(), colecao: '', estampa: parts[1] };
  }
  const matched = matchProduto(name);
  return { produto: matched || 'Capinha', colecao: 'Geral', estampa: '' };
}

function stripBrindeSuffix(str) {
  return String(str || '')
    .replace(/\s*\(?\+\s*e-?book\)?\s*/gi, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function runImport(rows, linha, franquiaOverride) {
  let added = 0, skipped = 0;
  const table = linha === 'Lisa' ? PRICE_TABLE_LISOS : PRICE_TABLE;
  for (const rawRow of rows) {
    const row = {};
    Object.keys(rawRow).forEach(k => { row[k.toLowerCase().trim()] = rawRow[k]; });
    const name = stripBrindeSuffix(row['name']);
    if (!name) { skipped++; continue; }
    const image = String(row['image'] || '').trim();
    const isFormatA = !!row['web_scraper_start_url'];
    const parsed = parseName(name);
    let franquia = franquiaOverride || null;
    if (!franquia && isFormatA) franquia = franquiaFromUrl(row['web_scraper_start_url']);
    if (!franquia) franquia = detectFranquiaFromText(name) || parsed.colecao || 'Geral';
    let produtoFinal = PRODUTO_ALIASES[parsed.produto] || parsed.produto;
    const isKnownProduto = produtoFinal === 'Capinha' || KNOWN_PRODUTO_KEYS.some((k) => (PRODUTO_ALIASES[k] || k) === produtoFinal);
    if (!isKnownProduto && /iphone|galaxy|infiniteair|antiimpacto|slimair|impactoslim/i.test(image)) {
      produtoFinal = 'Capinha';
    }
    let price = null;
    if (row['price'] !== undefined && row['price'] !== '') {
      const parsedPrice = parseFloat(String(row['price']).replace(',', '.'));
      if (!isNaN(parsedPrice) && parsedPrice > 0) price = parsedPrice;
    }
    if (!price) price = getPrice(produtoFinal, table);
    if (!price) price = 0;
    const dedupKey = name.toLowerCase() + '|' + image;
    if (PRODUCTS.some(p => p.dedupKey === dedupKey)) { skipped++; continue; }
    const corFromName = detectColorFromText(name);
    const categoriaImportada = categoriaFor(produtoFinal);
    PRODUCTS.push({
      id: 'imp_' + Math.random().toString(36).slice(2, 9),
      produto: produtoFinal,
      colecao: parsed.colecao || franquia,
      estampa: parsed.estampa,
      franquia,
      categoria: categoriaImportada,
      price,
      cor: corFromName || '',
      seq: nextCategorySeq(categoriaImportada),
      name, image, dedupKey, linha,
    });
    added++;
  }
  return { added, skipped };
}

if (window.CATALOG_IMPORT_BATCHES) {
  window.CATALOG_IMPORT_BATCHES.forEach((batch) => {
    runImport(batch.rows, batch.linha, batch.franquia);
  });
}

console.error('TOTAL PRODUCTS:', PRODUCTS.length);
fs.writeFileSync('computed_products.json', JSON.stringify(PRODUCTS));
