import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeProductKey,
  extractBrand,
  normalizeCategoryPair,
  deduplicateProducts,
  isAllowedImageUrl,
  formatDopPrice,
  type RawProduct,
} from './catalog';

test('normalizeProductKey standardizes accents, punctuation, and unit formats', () => {
  assert.equal(
    normalizeProductKey('Arroz Selecto Campos 10 Lb'),
    normalizeProductKey('Arroz Selecto Campos 10 Libras')
  );
  assert.equal(
    normalizeProductKey('Leche Evaporada Carnation 315g'),
    normalizeProductKey('Leche Evaporada Carnation 315 Gr.')
  );
  assert.equal(
    normalizeProductKey('Refresco Coca-Cola Regular 2L'),
    normalizeProductKey('Refresco Coca Cola Regular 2 Litros')
  );
});

test('extractBrand prioritizes valid rawBrand and infers known Dominican brands', () => {
  assert.equal(extractBrand('Leche Entera Rica 1 Litro', 'RICA'), 'Rica');
  assert.equal(
    extractBrand('Salami Super Especial Induveca 1.5 Lb', 'SIN MARCA'),
    'Induveca'
  );
  assert.equal(
    extractBrand('Galletas De Pretzel Snack Factory 7.2 Onz', ''),
    'Snack Factory'
  );
  assert.equal(extractBrand('Plátano Verde Fresco Und', ''), 'Sin marca');
});

test('normalizeCategoryPair maps Nacional and Sirena category paths cleanly', () => {
  assert.deepEqual(
    normalizeCategoryPair(['/Supermercado/Lácteos y Huevos/Leches/', '/Supermercado/']),
    { category: 'Lácteos y Huevos', subCategory: 'Leches' }
  );
  assert.deepEqual(
    normalizeCategoryPair(['Ofertas', 'Despensa', 'Arroz, Cereales y Legumbres']),
    { category: 'Despensa', subCategory: 'Arroz, Cereales y Legumbres' }
  );
});

test('deduplicateProducts removes exact SKU and normalized cross-store duplicates', () => {
  const raw: RawProduct[] = [
    {
      sku: '1001',
      name: 'Arroz Selecto Campos 10 Lb',
      price: 345,
      brand: 'Campos',
      categories: ['Despensa', 'Arroz'],
      imageUrl: 'https://supermercadosnacional.com/media/arroz.jpg',
      supermarket: 'Supermercados Nacional',
    },
    {
      sku: '1001',
      name: 'Arroz Selecto Campos 10 Lb',
      price: 345,
      brand: 'Campos',
      categories: ['Ofertas'],
      imageUrl: 'https://supermercadosnacional.com/media/arroz.jpg',
      supermarket: 'Supermercados Nacional',
    },
    {
      sku: '9988',
      name: 'Arroz Selecto Campos 10 Libras',
      price: 335,
      brand: '',
      categories: ['/Supermercado/Despensa/Arroz/'],
      imageUrl: 'https://gruporamos.vteximg.com.br/arquivos/arroz.jpg',
      supermarket: 'La Sirena',
    },
    {
      sku: '1002',
      name: 'Aceite Crisol Maíz 64 Onz',
      price: 499.95,
      brand: '',
      categories: ['Despensa', 'Aceites'],
      imageUrl: 'https://supermercadosnacional.com/media/aceite.jpg',
      supermarket: 'Supermercados Nacional',
    },
  ];

  const result = deduplicateProducts(raw);
  assert.equal(result.unique.length, 2);
  assert.equal(result.duplicatesRemoved, 2);

  const arroz = result.unique[0];
  assert.equal(arroz.price, 335);
  assert.equal(arroz.brand, 'Campos');
  assert.equal(arroz.supermarket, 'Supermercados Nacional · La Sirena');

  const aceite = result.unique[1];
  assert.equal(aceite.brand, 'Crisol');
});

test('isAllowedImageUrl blocks non-https and non-allowlisted domains', () => {
  assert.equal(
    isAllowedImageUrl('https://supermercadosnacional.com/media/catalog/product/1.jpg'),
    true
  );
  assert.equal(
    isAllowedImageUrl('https://gruporamos.vteximg.com.br/arquivos/ids/123/img.webp'),
    true
  );
  assert.equal(isAllowedImageUrl('http://127.0.0.1:8080/secret.jpg'), false);
  assert.equal(isAllowedImageUrl('https://169.254.169.254/latest/meta-data'), false);
  assert.equal(isAllowedImageUrl('javascript:alert(1)'), false);
});

test('formatDopPrice formats Dominican peso values consistently', () => {
  assert.equal(formatDopPrice(1249.9), 'RD$ 1,249.90');
  assert.equal(formatDopPrice(26), 'RD$ 26.00');
});
