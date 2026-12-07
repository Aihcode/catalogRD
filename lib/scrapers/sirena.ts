import type { CategoryFilterId, RawProduct } from '../catalog';

const SIRENA_API_BASE = 'https://www.sirena.do/api/catalog_system/pub';

interface SirenaCategoryNode {
  id: number;
  name: string;
  url: string;
  children?: SirenaCategoryNode[];
}

interface SirenaProductResponse {
  productId?: string;
  productName?: string;
  brand?: string;
  link?: string;
  categories?: string[];
  items?: Array<{
    itemId?: string;
    images?: Array<{ imageUrl?: string }>;
    sellers?: Array<{
      commertialOffer?: {
        Price?: number;
        ListPrice?: number;
        AvailableQuantity?: number;
      };
    }>;
  }>;
}

const SIRENA_CATEGORY_PATHS: Record<Exclude<CategoryFilterId, 'all'>, string[]> = {
  bebidas: ['supermercado/bebidas'],
  carnes: ['supermercado/carnes-pescados-y-mariscos'],
  congelados: ['supermercado/congelados'],
  belleza: ['supermercado/cuidado-personal', 'belleza'],
  despensa: ['supermercado/despensa', 'supermercado/galletas-y-dulces', 'supermercado/picadera'],
  frutas: ['supermercado/frutas-y-vegetales'],
  lacteos: ['supermercado/lacteos-y-huevos'],
  limpieza: ['supermercado/limpieza-y-desechables'],
  panaderia: ['supermercado/panaderia-y-reposteria', 'supermercado/listo-para-comer'],
  mascotas: ['supermercado/mascotas'],
  quesos: ['supermercado/quesos-y-embutidos'],
  licores: ['supermercado/vinos-licores-y-cervezas'],
  bebe: ['bebe'],
  hogar: ['hogar'],
};

function buildSirenaThumbUrl(imageUrl: string): string {
  if (!imageUrl) return '';
  return imageUrl.replace(/\/arquivos\/ids\/(\d+)\//, '/arquivos/ids/$1-96-96/');
}

function parseResourcesTotal(header: string | null): number {
  if (!header) return 0;
  const parts = header.split('/');
  const total = Number.parseInt(parts[1] || '0', 10);
  return Number.isFinite(total) ? total : 0;
}

function mapSirenaItems(items: SirenaProductResponse[]): RawProduct[] {
  const results: RawProduct[] = [];
  for (const prod of items) {
    const firstItem = prod.items?.[0];
    const offer = firstItem?.sellers?.[0]?.commertialOffer;
    const price = offer?.Price;
    if (!prod.productName || typeof price !== 'number' || price <= 0) continue;

    const rawImg = firstItem?.images?.[0]?.imageUrl || '';
    const link = prod.link
      ? prod.link.startsWith('http')
        ? prod.link
        : `https://www.sirena.do${prod.link}`
      : 'https://www.sirena.do/';

    results.push({
      sku: firstItem?.itemId || prod.productId || '',
      name: prod.productName,
      price,
      regularPrice: offer?.ListPrice,
      brand: prod.brand || '',
      categories: prod.categories || [],
      imageUrl: rawImg,
      thumbnailUrl: buildSirenaThumbUrl(rawImg),
      productUrl: link,
      supermarket: 'La Sirena',
    });
  }
  return results;
}

async function fetchSirenaRange(
  pathOrQuery: string,
  from: number,
  to: number,
  signal?: AbortSignal
): Promise<{ items: RawProduct[]; brands: string[]; total: number }> {
  const separator = pathOrQuery.includes('?') ? '&' : '?';
  const url = `${SIRENA_API_BASE}/products/search/${pathOrQuery}${separator}_from=${from}&_to=${to}`;
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (compatible; CatalogoRD/1.0)',
      Accept: 'application/json',
    },
    signal: signal ?? AbortSignal.timeout(15000),
  });

  if (!res.ok && res.status !== 206) {
    return { items: [], brands: [], total: 0 };
  }

  const total = parseResourcesTotal(res.headers.get('resources'));
  const json = (await res.json()) as SirenaProductResponse[];
  if (!Array.isArray(json)) return { items: [], brands: [], total: 0 };

  const items = mapSirenaItems(json);
  const brands = Array.from(
    new Set(items.map((i) => i.brand || '').filter(Boolean))
  );
  return { items, brands, total };
}

async function resolveLeafSubPaths(
  rootPath: string,
  signal?: AbortSignal
): Promise<string[]> {
  try {
    const res = await fetch(`${SIRENA_API_BASE}/category/tree/3`, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; CatalogoRD/1.0)' },
      signal: signal ?? AbortSignal.timeout(10000),
    });
    if (!res.ok) return [rootPath];
    const tree = (await res.json()) as SirenaCategoryNode[];

    const leaves: string[] = [];
    const targetSuffix = `/${rootPath}`;

    function visit(node: SirenaCategoryNode) {
      const nodePath = node.url.replace(/^https?:\/\/[^/]+/, '');
      if (nodePath === targetSuffix) {
        if (node.children && node.children.length > 0) {
          for (const child of node.children) {
            leaves.push(child.url.replace(/^https?:\/\/[^/]+\//, ''));
          }
        } else {
          leaves.push(rootPath);
        }
        return;
      }
      if (node.children) {
        for (const child of node.children) visit(child);
      }
    }

    for (const root of tree) visit(root);
    return leaves.length > 0 ? leaves : [rootPath];
  } catch {
    return [rootPath];
  }
}

export async function scrapeSirena(options: {
  categoryFilter: CategoryFilterId;
  searchTerm?: string;
  maxProducts?: number;
  signal?: AbortSignal;
  onBatch: (batch: RawProduct[], brands: string[], progressLabel: string) => void;
}): Promise<void> {
  const pageSize = 50;
  const maxTotal = options.maxProducts ?? 25000;
  let collected = 0;

  if (options.searchTerm?.trim()) {
    const encoded = encodeURIComponent(options.searchTerm.trim());
    const first = await fetchSirenaRange(
      `?ft=${encoded}`,
      0,
      pageSize - 1,
      options.signal
    );
    if (first.items.length > 0) {
      collected += first.items.length;
      options.onBatch(
        first.items,
        first.brands,
        `La Sirena · "${options.searchTerm.trim()}"`
      );
    }

    const cappedTotal = Math.min(first.total, 2500, maxTotal);
    for (let from = pageSize; from < cappedTotal; from += pageSize * 4) {
      if (options.signal?.aborted || collected >= maxTotal) break;
      const ranges: Array<[number, number]> = [];
      for (let k = 0; k < 4; k++) {
        const f = from + k * pageSize;
        if (f < cappedTotal) ranges.push([f, Math.min(f + pageSize - 1, cappedTotal - 1)]);
      }
      const results = await Promise.allSettled(
        ranges.map(([f, t]) =>
          fetchSirenaRange(`?ft=${encoded}`, f, t, options.signal)
        )
      );
      for (const r of results) {
        if (r.status === 'fulfilled' && r.value.items.length > 0) {
          collected += r.value.items.length;
          options.onBatch(
            r.value.items,
            r.value.brands,
            `La Sirena · "${options.searchTerm.trim()}"`
          );
        }
      }
    }
    return;
  }

  const rawPaths =
    options.categoryFilter === 'all'
      ? Object.values(SIRENA_CATEGORY_PATHS).flat()
      : SIRENA_CATEGORY_PATHS[options.categoryFilter] || [];

  const queue = [...rawPaths];
  const visitedPaths = new Set<string>();

  while (queue.length > 0 && !options.signal?.aborted && collected < maxTotal) {
    const pathSlug = queue.shift()!;
    if (visitedPaths.has(pathSlug)) continue;
    visitedPaths.add(pathSlug);

    let first: { items: RawProduct[]; brands: string[]; total: number };
    try {
      first = await fetchSirenaRange(pathSlug, 0, pageSize - 1, options.signal);
    } catch {
      continue;
    }

    // VTEX caps search results at 2,500 per path; split into child categories if exceeded
    if (first.total > 2450) {
      const children = await resolveLeafSubPaths(pathSlug, options.signal);
      if (children.length > 1 || children[0] !== pathSlug) {
        for (const child of children) {
          if (!visitedPaths.has(child)) queue.unshift(child);
        }
        continue;
      }
    }

    const label = pathSlug.split('/').pop()?.replace(/-/g, ' ') || pathSlug;
    if (first.items.length > 0) {
      collected += first.items.length;
      options.onBatch(first.items, first.brands, `La Sirena · ${label}`);
    }

    const cappedTotal = Math.min(first.total, 2500);
    const concurrency = 4;
    for (let from = pageSize; from < cappedTotal; from += pageSize * concurrency) {
      if (options.signal?.aborted || collected >= maxTotal) break;

      const ranges: Array<[number, number]> = [];
      for (let k = 0; k < concurrency; k++) {
        const f = from + k * pageSize;
        if (f < cappedTotal) {
          ranges.push([f, Math.min(f + pageSize - 1, cappedTotal - 1)]);
        }
      }

      const results = await Promise.allSettled(
        ranges.map(([f, t]) => fetchSirenaRange(pathSlug, f, t, options.signal))
      );

      for (const res of results) {
        if (res.status === 'fulfilled' && res.value.items.length > 0) {
          collected += res.value.items.length;
          options.onBatch(res.value.items, res.value.brands, `La Sirena · ${label}`);
        }
      }
    }
  }
}
