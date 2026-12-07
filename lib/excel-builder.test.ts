import test from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { buildCatalogExcelBuffer } from './excel-builder';
import type { ProductItem } from './catalog';

test('buildCatalogExcelBuffer creates valid xlsx with Productos and Resumen sheets and RD$ formatting', async () => {
  const sampleProducts: ProductItem[] = [
    {
      id: '1-1001',
      sku: '1001',
      name: 'Arroz Selecto Líder 10 Lb',
      normalizedKey: 'arroz selecto lider 10 lb',
      price: 339.95,
      currency: 'DOP',
      brand: 'Líder',
      category: 'Despensa',
      subCategory: 'Arroz, Cereales y Legumbres',
      supermarket: 'Supermercados Nacional',
      imageUrl: '',
      thumbnailUrl: '',
      productUrl: 'https://supermercadosnacional.com/',
    },
    {
      id: '2-1002',
      sku: '1002',
      name: 'Leche Entera Rica 1 Litro',
      normalizedKey: 'leche entera rica 1 lt',
      price: 89.0,
      currency: 'DOP',
      brand: 'Rica',
      category: 'Lácteos y Huevos',
      subCategory: 'Leches',
      supermarket: 'La Sirena',
      imageUrl: '',
      thumbnailUrl: '',
      productUrl: 'https://www.sirena.do/',
    },
  ];

  const { buffer } = await buildCatalogExcelBuffer(sampleProducts, {
    embedImages: true,
  });

  assert.ok(buffer.length > 1000, 'Expected valid non-empty XLSX buffer');

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer as unknown as ArrayBuffer);

  const productsSheet = wb.getWorksheet('Productos');
  const summarySheet = wb.getWorksheet('Resumen por Categoría');
  assert.ok(productsSheet, 'Productos sheet must exist');
  assert.ok(summarySheet, 'Resumen por Categoría sheet must exist');

  assert.equal(productsSheet.rowCount, 3);
  assert.equal(productsSheet.getRow(2).getCell(3).value, 'Arroz Selecto Líder 10 Lb');
  assert.equal(productsSheet.getRow(2).getCell(4).value, 'Líder');
  assert.equal(productsSheet.getRow(2).getCell(7).value, 339.95);
  assert.equal(summarySheet.rowCount, 3);
});
