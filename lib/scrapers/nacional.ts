import type { CategoryFilterId, RawProduct } from '../catalog';

const NACIONAL_GRAPHQL = 'https://supermercadosnacional.com/graphql';

const NACIONAL_CATEGORY_MAP: Record<Exclude<CategoryFilterId, 'all'>, Array<{ id: string; label: string }>> = {
  carnes: [{ id: '3', label: 'Carnes, Pescados y Mariscos' }],
  frutas: [{ id: '4', label: 'Frutas y Vegetales' }],
  lacteos: [{ id: '5', label: 'Lácteos y Huevos' }],
  quesos: [{ id: '6', label: 'Quesos y Embutidos' }],
  panaderia: [{ id: '7', label: 'Panadería y Repostería' }],
  congelados: [{ id: '9', label: 'Congelados' }],
  despensa: [{ id: '10', label: 'Despensa' }],
  bebidas: [{ id: '11', label: 'Bebidas' }],
  licores: [{ id: '12', label: 'Vinos, Licores y Cervezas' }],
  limpieza: [{ id: '13', label: 'Limpieza y Desechables' }],
  belleza: [{ id: '14', label: 'Salud y Belleza' }],
  bebe: [{ id: '15', label: 'Bebé' }],
  mascotas: [{ id: '16', label: 'Mascotas' }],
  hogar: [{ id: '17', label: 'Complementos del Hogar' }],
};

interface NacionalGraphqlResponse {
  data?: {
    products?: {
      total_count: number;
      aggregations?: Array<{
        attribute_code: string;
        options?: Array<{ label: string; value: string }>;
      }>;
      items?: Array<{
        sku?: string;
        name?: string;
        brand_text?: string;
        url_key?: string;
        price_range?: {
          minimum_price?: {
            final_price?: { value?: number };
            regular_price?: { value?: number };
          };
        };
        small_image?: { url?: string };
        categories?: Array<{ name?: string }>;
      }>;
    };
  };
}

function buildNacionalThumbUrl(url: string): string {
  if (!url) return '';
  try {
    const u = new URL(url);
    u.searchParams.set('optimize', 'medium');
    u.searchParams.set('bg-color', '255,255,255');
    u.searchParams.set('fit', 'bounds');
    u.searchParams.set('height', '160');
    u.searchParams.set('width', '160');
    u.searchParams.set('format', 'jpeg');
    return u.toString();
  } catch {
    return url;
  }
}

async function queryNacionalPage(params: {
  categoryId?: string;
  search?: string;
  page: number;
  pageSize: number;
  signal?: AbortSignal;
}): Promise<NacionalGraphqlResponse> {
  const filterClause = params.categoryId
    ? `filter: { category_id: { eq: "${params.categoryId}" } }`
    : 'filter: {}';
  const searchClause = params.search
    ? `, search: ${JSON.stringify(params.search)}`
    : '';

  const query = `{
    products(${filterClause}${searchClause}, pageSize: ${params.pageSize}, currentPage: ${params.page}) {
      total_count
      aggregations {
        attribute_code
        options { label value }
      }
      items {
        sku
        name
        brand_text
        url_key
        price_range {
          minimum_price {
            final_price { value }
            regular_price { value }
          }
        }
        small_image { url }
        categories { name }
      }
    }
  }`;

  const res = await fetch(NACIONAL_GRAPHQL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'User-Agent': 'Mozilla/5.0 (compatible; CatalogoRD/1.0)',
    },
    body: JSON.stringify({ query }),
    signal: params.signal ?? AbortSignal.timeout(15000),
  });

  if (!res.ok) {
    throw new Error(`Supermercados Nacional respondió con estado ${res.status}`);
  }
  return (await res.json()) as NacionalGraphqlResponse;
}

export async function scrapeNacional(options: {
  categoryFilter: CategoryFilterId;
  searchTerm?: string;
  maxProducts?: number;
  signal?: AbortSignal;
  onBatch: (batch: RawProduct[], brands: string[], progressLabel: string) => void;
}): Promise<void> {
  const pageSize = 100;
  const maxTotal = options.maxProducts ?? 25000;
  let collected = 0;

  const categoriesToFetch =
    options.searchTerm?.trim()
      ? [{ id: '', label: `Búsqueda "${options.searchTerm.trim()}"` }]
      : options.categoryFilter === 'all'
        ? Object.values(NACIONAL_CATEGORY_MAP).flat()
        : NACIONAL_CATEGORY_MAP[options.categoryFilter] || [];

  for (const cat of categoriesToFetch) {
    if (options.signal?.aborted || collected >= maxTotal) break;

    let firstPage: NacionalGraphqlResponse;
    try {
      firstPage = await queryNacionalPage({
        categoryId: cat.id || undefined,
        search: options.searchTerm?.trim() || undefined,
        page: 1,
        pageSize,
        signal: options.signal,
      });
    } catch {
      continue;
    }

    const totalCount = firstPage.data?.products?.total_count ?? 0;
    const brandOptions =
      firstPage.data?.products?.aggregations
        ?.find((a) => a.attribute_code === 'brand')
        ?.options?.map((o) => o.label)
        .filter(Boolean) ?? [];

    const parseItems = (data: NacionalGraphqlResponse): RawProduct[] => {
      const items = data.data?.products?.items ?? [];
      const parsed: RawProduct[] = [];
      for (const item of items) {
        const price = item.price_range?.minimum_price?.final_price?.value;
        const regular = item.price_range?.minimum_price?.regular_price?.value;
        if (!item.name || typeof price !== 'number' || price <= 0) continue;

        const img = item.small_image?.url || '';
        parsed.push({
          sku: item.sku || '',
          name: item.name,
          price,
          regularPrice: regular,
          brand: item.brand_text || '',
          categories: (item.categories || [])
            .map((c) => c.name || '')
            .filter(Boolean),
          imageUrl: img,
          thumbnailUrl: buildNacionalThumbUrl(img),
          productUrl: item.url_key
            ? `https://supermercadosnacional.com/${item.url_key}.html`
            : 'https://supermercadosnacional.com/',
          supermarket: 'Supermercados Nacional',
        });
      }
      return parsed;
    };

    const page1Products = parseItems(firstPage);
    if (page1Products.length > 0) {
      collected += page1Products.length;
      options.onBatch(
        page1Products,
        brandOptions,
        `Supermercados Nacional · ${cat.label}`
      );
    }

    const totalPages = Math.min(Math.ceil(totalCount / pageSize), 95);
    const concurrency = 4;

    for (let p = 2; p <= totalPages; p += concurrency) {
      if (options.signal?.aborted || collected >= maxTotal) break;

      const batchPages: number[] = [];
      for (let offset = 0; offset < concurrency && p + offset <= totalPages; offset++) {
        batchPages.push(p + offset);
      }

      const results = await Promise.allSettled(
        batchPages.map((pageNum) =>
          queryNacionalPage({
            categoryId: cat.id || undefined,
            search: options.searchTerm?.trim() || undefined,
            page: pageNum,
            pageSize,
            signal: options.signal,
          })
        )
      );

      for (const res of results) {
        if (res.status === 'fulfilled') {
          const items = parseItems(res.value);
          if (items.length > 0) {
            collected += items.length;
            options.onBatch(
              items,
              brandOptions,
              `Supermercados Nacional · ${cat.label}`
            );
          }
        }
      }
    }
  }
}
