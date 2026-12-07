import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import { NextRequest } from 'next/server';
import { buildCatalogExcelBuffer } from '@/lib/excel-builder';
import { isAllowedImageUrl, type ProductItem } from '@/lib/catalog';
import {
  ensureExcelDir,
  getSafeExcelFile,
  loadSearchSession,
} from '@/lib/search-store';

export const maxDuration = 300;
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  let body: {
    searchId?: unknown;
    selectedIds?: unknown;
    products?: unknown;
  };

  try {
    body = await req.json();
  } catch {
    return new Response(
      JSON.stringify({ error: 'Solicitud JSON inválida.' }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }
    );
  }

  let products: ProductItem[] = [];

  if (typeof body.searchId === 'string') {
    const session = await loadSearchSession(body.searchId);
    if (session) {
      products = session.products;
    }
  }

  if (products.length === 0 && Array.isArray(body.products)) {
    products = body.products
      .filter(
        (p): p is ProductItem =>
          Boolean(p) &&
          typeof p === 'object' &&
          typeof (p as ProductItem).name === 'string' &&
          typeof (p as ProductItem).price === 'number'
      )
      .map((p) => ({
        ...p,
        imageUrl: isAllowedImageUrl(p.imageUrl) ? p.imageUrl : '',
        thumbnailUrl: isAllowedImageUrl(p.thumbnailUrl) ? p.thumbnailUrl : '',
      }));
  }

  if (Array.isArray(body.selectedIds) && body.selectedIds.length > 0) {
    const idSet = new Set(
      body.selectedIds.filter((id): id is string => typeof id === 'string')
    );
    products = products.filter((p) => idSet.has(p.id));
  }

  if (products.length === 0) {
    return new Response(
      JSON.stringify({ error: 'No hay productos disponibles para exportar.' }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }
    );
  }

  const fileId = crypto.randomBytes(12).toString('hex');
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(streamController) {
      const send = (payload: Record<string, unknown>) => {
        try {
          streamController.enqueue(
            encoder.encode(`data: ${JSON.stringify(payload)}\n\n`)
          );
        } catch {
          // ignore
        }
      };

      try {
        send({
          type: 'progress',
          processedImages: 0,
          totalProducts: products.length,
          embeddedImages: 0,
          phase: 'images',
        });

        let lastSent = 0;
        const { buffer, embeddedCount } = await buildCatalogExcelBuffer(
          products,
          {
            concurrency: 32,
            embedImages: true,
            onProgress: (p) => {
              const now = Date.now();
              if (
                now - lastSent >= 200 ||
                p.processedImages === p.totalProducts ||
                p.phase === 'writing'
              ) {
                lastSent = now;
                send({ type: 'progress', ...p });
              }
            },
          }
        );

        await ensureExcelDir();
        const filePath = getSafeExcelFile(fileId);
        await fs.writeFile(filePath, buffer);

        send({
          type: 'ready',
          fileId,
          fileName: `catalogo-supermercados-rd-${products.length}-productos.xlsx`,
          totalProducts: products.length,
          embeddedImages: embeddedCount,
          sizeBytes: buffer.byteLength,
        });
      } catch (err) {
        send({
          type: 'error',
          message:
            err instanceof Error
              ? err.message
              : 'No se pudo generar el archivo Excel.',
        });
      } finally {
        try {
          streamController.close();
        } catch {
          // ignore
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  });
}
