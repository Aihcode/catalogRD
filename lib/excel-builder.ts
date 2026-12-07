import ExcelJS from 'exceljs';
import sharp from 'sharp';
import { isAllowedImageUrl, type ProductItem } from './catalog';

export interface ExcelBuildProgress {
  processedImages: number;
  totalProducts: number;
  embeddedImages: number;
  phase: 'images' | 'writing';
}

async function fetchAndNormalizeImage(url: string): Promise<Buffer | null> {
  if (!isAllowedImageUrl(url)) return null;
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; CatalogoRD/1.0)',
        Accept: 'image/*',
      },
      signal: AbortSignal.timeout(4500),
    });
    if (!res.ok) return null;

    const arrayBuf = await res.arrayBuffer();
    if (arrayBuf.byteLength < 64 || arrayBuf.byteLength > 5_000_000) return null;

    const normalized = await sharp(Buffer.from(arrayBuf))
      .resize(56, 56, {
        fit: 'contain',
        background: { r: 255, g: 255, b: 255, alpha: 1 },
      })
      .jpeg({ quality: 72, mozjpeg: true })
      .toBuffer();

    return normalized;
  } catch {
    return null;
  }
}

export async function buildCatalogExcelBuffer(
  products: ProductItem[],
  options?: {
    onProgress?: (progress: ExcelBuildProgress) => void;
    concurrency?: number;
    embedImages?: boolean;
  }
): Promise<{ buffer: Buffer; embeddedCount: number }> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'CatálogoRD';
  workbook.created = new Date();
  workbook.title = 'Catálogo de Productos - Supermercados de República Dominicana';

  const sheet = workbook.addWorksheet('Productos', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  sheet.columns = [
    { header: '#', key: 'index', width: 8 },
    { header: 'Imagen', key: 'image', width: 11 },
    { header: 'Producto', key: 'name', width: 46 },
    { header: 'Marca', key: 'brand', width: 20 },
    { header: 'Categoría', key: 'category', width: 24 },
    { header: 'Subcategoría', key: 'subCategory', width: 24 },
    { header: 'Precio (RD$)', key: 'price', width: 15 },
    { header: 'Supermercado', key: 'supermarket', width: 26 },
    { header: 'SKU', key: 'sku', width: 15 },
    { header: 'URL Imagen', key: 'imageUrl', width: 42 },
  ];

  // Style header row
  const headerRow = sheet.getRow(1);
  headerRow.height = 28;
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF0F766E' },
    };
    cell.alignment = { vertical: 'middle', horizontal: 'left' };
    cell.border = {
      bottom: { style: 'thin', color: { argb: 'FF115E59' } },
    };
  });
  headerRow.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' };
  headerRow.getCell(2).alignment = { vertical: 'middle', horizontal: 'center' };
  headerRow.getCell(7).alignment = { vertical: 'middle', horizontal: 'right' };

  sheet.autoFilter = 'A1:J1';

  const shouldEmbedImages = options?.embedImages !== false;
  const imageCache = new Map<string, number>();
  let embeddedCount = 0;

  // Add all product rows first
  for (let i = 0; i < products.length; i++) {
    const p = products[i];
    const row = sheet.addRow({
      index: i + 1,
      image: '',
      name: p.name,
      brand: p.brand,
      category: p.category,
      subCategory: p.subCategory,
      price: p.price,
      supermarket: p.supermarket,
      sku: p.sku,
      imageUrl: p.imageUrl || 'Sin imagen',
    });

    row.height = shouldEmbedImages ? 48 : 22;
    row.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' };
    row.getCell(2).alignment = { vertical: 'middle', horizontal: 'center' };
    row.getCell(3).alignment = { vertical: 'middle', wrapText: true };
    row.getCell(4).alignment = { vertical: 'middle' };
    row.getCell(5).alignment = { vertical: 'middle' };
    row.getCell(6).alignment = { vertical: 'middle' };
    row.getCell(7).alignment = { vertical: 'middle', horizontal: 'right' };
    row.getCell(7).numFmt = '"RD$ "#,##0.00';
    row.getCell(8).alignment = { vertical: 'middle' };
    row.getCell(9).alignment = { vertical: 'middle' };
    row.getCell(10).alignment = { vertical: 'middle' };

    if (i % 2 === 1) {
      row.eachCell((cell) => {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFF8FAFC' },
        };
      });
    }
  }

  // Fetch & embed product images concurrently
  if (shouldEmbedImages && products.length > 0) {
    const concurrency = options?.concurrency ?? 28;
    let cursor = 0;
    let processed = 0;

    async function worker() {
      while (cursor < products.length) {
        const idx = cursor++;
        const product = products[idx];
        const targetUrl = product.thumbnailUrl || product.imageUrl;

        if (targetUrl) {
          let imageId = imageCache.get(targetUrl);
          if (imageId === undefined) {
            const imgBuffer = await fetchAndNormalizeImage(targetUrl);
            if (imgBuffer) {
              imageId = workbook.addImage({
                buffer: imgBuffer as unknown as ExcelJS.Buffer,
                extension: 'jpeg',
              });
              imageCache.set(targetUrl, imageId);
            }
          }

          if (imageId !== undefined) {
            // Row is 0-indexed in exceljs addImage anchor (row 0 = header, row 1 = first product)
            sheet.addImage(imageId, {
              tl: { col: 1.12, row: idx + 1 + 0.08 },
              ext: { width: 50, height: 50 },
              editAs: 'oneCell',
            });
            embeddedCount += 1;
          } else {
            sheet.getRow(idx + 2).getCell(2).value = 'Sin foto';
          }
        } else {
          sheet.getRow(idx + 2).getCell(2).value = 'Sin foto';
        }

        processed += 1;
        if (processed % 25 === 0 || processed === products.length) {
          options?.onProgress?.({
            processedImages: processed,
            totalProducts: products.length,
            embeddedImages: embeddedCount,
            phase: 'images',
          });
        }
      }
    }

    const workers = Array.from(
      { length: Math.min(concurrency, products.length) },
      () => worker()
    );
    await Promise.all(workers);
  }

  options?.onProgress?.({
    processedImages: products.length,
    totalProducts: products.length,
    embeddedImages: embeddedCount,
    phase: 'writing',
  });

  // Add Summary Worksheet ("Resumen")
  const summarySheet = workbook.addWorksheet('Resumen por Categoría');
  summarySheet.columns = [
    { header: 'Categoría', key: 'category', width: 32 },
    { header: 'Cantidad de Productos', key: 'count', width: 22 },
    { header: 'Precio Mínimo (RD$)', key: 'min', width: 20 },
    { header: 'Precio Promedio (RD$)', key: 'avg', width: 22 },
    { header: 'Precio Máximo (RD$)', key: 'max', width: 20 },
  ];

  const sumHeader = summarySheet.getRow(1);
  sumHeader.height = 26;
  sumHeader.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF0F172A' },
    };
    cell.alignment = { vertical: 'middle', horizontal: 'left' };
  });

  const statsMap = new Map<
    string,
    { count: number; sum: number; min: number; max: number }
  >();
  for (const p of products) {
    const curr = statsMap.get(p.category) || {
      count: 0,
      sum: 0,
      min: Number.POSITIVE_INFINITY,
      max: 0,
    };
    curr.count += 1;
    curr.sum += p.price;
    if (p.price < curr.min) curr.min = p.price;
    if (p.price > curr.max) curr.max = p.price;
    statsMap.set(p.category, curr);
  }

  const sortedStats = Array.from(statsMap.entries()).sort(
    (a, b) => b[1].count - a[1].count
  );
  for (const [cat, stat] of sortedStats) {
    const r = summarySheet.addRow({
      category: cat,
      count: stat.count,
      min: stat.min,
      avg: Math.round((stat.sum / stat.count) * 100) / 100,
      max: stat.max,
    });
    r.getCell(2).numFmt = '#,##0';
    r.getCell(3).numFmt = '"RD$ "#,##0.00';
    r.getCell(4).numFmt = '"RD$ "#,##0.00';
    r.getCell(5).numFmt = '"RD$ "#,##0.00';
  }

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return {
    buffer: Buffer.from(arrayBuffer),
    embeddedCount,
  };
}
