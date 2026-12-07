import crypto from 'node:crypto';
import { NextRequest } from 'next/server';
import {
  CATEGORY_OPTIONS,
  ProductDeduplicator,
  extractBrand,
  type CategoryFilterId,
  type SupermarketId,
} from '@/lib/catalog';
import { scrapeNacional } from '@/lib/scrapers/nacional';
import { scrapeSirena } from '@/lib/scrapers/sirena';
import { saveSearchSession } from '@/lib/search-store';

export const maxDuration = 300;
export const dynamic = 'force-dynamic';

const VALID_SUPERMARKETS = new Set<SupermarketId>(['nacional', 'sirena']);
const VALID_CATEGORIES = new Set<CategoryFilterId>(
  CATEGORY_OPTIONS.map((c) => c.id)
);

const activeControllers = globalThis as unknown as {
  __catalogRdAbortControllers?: Map<string, AbortController>;
};

function getControllerMap(): Map<string, AbortController> {
  if (!activeControllers.__catalogRdAbortControllers) {
    activeControllers.__catalogRdAbortControllers = new Map();
  }
  return activeControllers.__catalogRdAbortControllers;
}

export async function POST(req: NextRequest) {
  let body: {
    supermarkets?: unknown;
    categoryFilter?: unknown;
    searchTerm?: unknown;
    maxProducts?: unknown;
  };

  try {
    body = await req.json();
  } catch {
    return new Response(
      JSON.stringify({ error: 'Solicitud JSON inválida.' }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }
    );
  }

  const supermarkets = Array.isArray(body.supermarkets)
    ? body.supermarkets.filter((s): s is SupermarketId =>
        VALID_SUPERMARKETS.has(s as SupermarketId)
      )
    : [];

  if (supermarkets.length === 0) {
    return new Response(
      JSON.stringify({ error: 'Selecciona al menos un supermercado válido.' }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }
    );
  }

  const categoryFilter: CategoryFilterId = VALID_CATEGORIES.has(
    body.categoryFilter as CategoryFilterId
  )
    ? (body.categoryFilter as CategoryFilterId)
    : 'all';

  const searchTerm =
    typeof body.searchTerm === 'string'
      ? body.searchTerm.trim().slice(0, 80)
      : '';

  const requestedMax =
    typeof body.maxProducts === 'number' && Number.isFinite(body.maxProducts)
      ? Math.max(50, Math.min(25000, Math.floor(body.maxProducts)))
      : 20000;

  const searchId = crypto.randomBytes(12).toString('hex');
  const controller = new AbortController();
  getControllerMap().set(searchId, controller);

  const onClientAbort = () => controller.abort();
  req.signal.addEventListener('abort', onClientAbort);

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(streamController) {
      const send = (payload: Record<string, unknown>) => {
        try {
          streamController.enqueue(
            encoder.encode(`data: ${JSON.stringify(payload)}\n\n`)
          );
        } catch {
          // Stream already closed
        }
      };

      const dedup = new ProductDeduplicator();
      const discoveredBrands = new Set<string>();
      let rawScanned = 0;
      let lastEmitAt = 0;

      send({
        type: 'started',
        searchId,
        supermarkets,
        categoryFilter,
      });

      const handleBatch = (
        batch: Parameters<ProductDeduplicator['addBatch']>[0],
        brands: string[],
        progressLabel: string
      ) => {
        if (dedup.count >= requestedMax) {
          controller.abort();
          return;
        }
        rawScanned += batch.length;
        for (const b of brands) {
          if (b) discoveredBrands.add(b);
        }
        dedup.addBrands(brands);
        dedup.addBatch(batch);

        if (dedup.count >= requestedMax) {
          controller.abort();
        }

        const now = Date.now();
        if (now - lastEmitAt >= 250) {
          lastEmitAt = now;
          send({
            type: 'progress',
            statusText: progressLabel,
            uniqueCount: Math.min(dedup.count, requestedMax),
            duplicatesRemoved: dedup.duplicatesRemoved,
            rawScanned,
          });
        }
      };

      try {
        const tasks: Array<Promise<void>> = [];

        const perStoreCap = Math.ceil(requestedMax / supermarkets.length) + 50;

        if (supermarkets.includes('sirena')) {
          tasks.push(
            scrapeSirena({
              categoryFilter,
              searchTerm,
              maxProducts: perStoreCap,
              signal: controller.signal,
              onBatch: handleBatch,
            })
          );
        }

        if (supermarkets.includes('nacional')) {
          tasks.push(
            scrapeNacional({
              categoryFilter,
              searchTerm,
              maxProducts: perStoreCap,
              signal: controller.signal,
              onBatch: handleBatch,
            })
          );
        }

        await Promise.allSettled(tasks);

        // Final brand enrichment pass for any Nacional products whose brand appeared in Sirena/aggregations
        let products = dedup.getProducts().slice(0, requestedMax);
        products = products.map((p) => {
          if (p.brand === 'Sin marca') {
            const enriched = extractBrand(p.name, '', discoveredBrands);
            if (enriched !== 'Sin marca') {
              return { ...p, brand: enriched };
            }
          }
          return p;
        });

        await saveSearchSession({
          id: searchId,
          createdAt: Date.now(),
          products,
          duplicatesRemoved: dedup.duplicatesRemoved,
          supermarkets,
        });

        send({
          type: 'complete',
          searchId,
          totalFound: products.length,
          duplicatesRemoved: dedup.duplicatesRemoved,
          rawScanned,
          products,
        });
      } catch (err) {
        send({
          type: 'error',
          message:
            err instanceof Error
              ? err.message
              : 'Ocurrió un error al consultar los supermercados.',
        });
      } finally {
        req.signal.removeEventListener('abort', onClientAbort);
        getControllerMap().delete(searchId);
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
