export type SupermarketId = 'nacional' | 'sirena';

export type CategoryFilterId =
  | 'all'
  | 'despensa'
  | 'bebidas'
  | 'lacteos'
  | 'carnes'
  | 'frutas'
  | 'quesos'
  | 'panaderia'
  | 'congelados'
  | 'licores'
  | 'limpieza'
  | 'belleza'
  | 'bebe'
  | 'mascotas'
  | 'hogar';

export interface SupermarketDefinition {
  id: SupermarketId;
  name: string;
  shortName: string;
  domain: string;
  description: string;
}

export const SUPERMARKETS: SupermarketDefinition[] = [
  {
    id: 'nacional',
    name: 'Supermercados Nacional',
    shortName: 'Nacional',
    domain: 'supermercadosnacional.com',
    description: 'Catálogo oficial con precios en RD$, marcas y categorías de supermercado.',
  },
  {
    id: 'sirena',
    name: 'La Sirena',
    shortName: 'La Sirena',
    domain: 'www.sirena.do',
    description: 'Catálogo completo de supermercado Grupo Ramos con precios y marcas verificadas.',
  },
];

export interface CategoryOption {
  id: CategoryFilterId;
  label: string;
}

export const CATEGORY_OPTIONS: CategoryOption[] = [
  { id: 'all', label: 'Todas las categorías' },
  { id: 'despensa', label: 'Despensa' },
  { id: 'bebidas', label: 'Bebidas' },
  { id: 'lacteos', label: 'Lácteos y Huevos' },
  { id: 'carnes', label: 'Carnes, Pescados y Mariscos' },
  { id: 'frutas', label: 'Frutas y Vegetales' },
  { id: 'quesos', label: 'Quesos y Embutidos' },
  { id: 'panaderia', label: 'Panadería y Repostería' },
  { id: 'congelados', label: 'Congelados' },
  { id: 'licores', label: 'Vinos, Licores y Cervezas' },
  { id: 'limpieza', label: 'Limpieza y Desechables' },
  { id: 'belleza', label: 'Salud y Belleza' },
  { id: 'bebe', label: 'Bebé' },
  { id: 'mascotas', label: 'Mascotas' },
  { id: 'hogar', label: 'Hogar y Otros' },
];

export interface RawProduct {
  sku: string;
  name: string;
  price: number;
  regularPrice?: number;
  brand?: string;
  categories: string[];
  imageUrl: string;
  thumbnailUrl?: string;
  productUrl?: string;
  supermarket: string;
}

export interface ProductItem {
  id: string;
  sku: string;
  name: string;
  normalizedKey: string;
  price: number;
  regularPrice?: number;
  currency: 'DOP';
  brand: string;
  category: string;
  subCategory: string;
  supermarket: string;
  imageUrl: string;
  thumbnailUrl: string;
  productUrl: string;
}

export const ALLOWED_IMAGE_HOSTS = new Set([
  'supermercadosnacional.com',
  'www.supermercadosnacional.com',
  'gruporamos.vteximg.com.br',
  'gruporamos.vtexassets.com',
  'www.sirena.do',
  'sirena.do',
]);

export function isAllowedImageUrl(rawUrl: string): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    return ALLOWED_IMAGE_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export function normalizeText(input: string): string {
  return input
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

const UNIT_REPLACEMENTS: Array<[RegExp, string]> = [
  [/(\d+(?:[.,]\d+)?)\s*(libras?|lbs?)\b/g, '$1 lb'],
  [/(\d+(?:[.,]\d+)?)\s*(onzas?|onz|oz)\b/g, '$1 onz'],
  [/(\d+(?:[.,]\d+)?)\s*(kilogramos?|kilos?|kgs?|kg)\b/g, '$1 kg'],
  [/(\d+(?:[.,]\d+)?)\s*(gramos?|grs?|g)\b/g, '$1 gr'],
  [/(\d+(?:[.,]\d+)?)\s*(mililitros?|mls?|ml)\b/g, '$1 ml'],
  [/(\d+(?:[.,]\d+)?)\s*(litros?|lts?|lt|l)\b/g, '$1 lt'],
  [/(\d+(?:[.,]\d+)?)\s*(unidades?|unidad|unds?|uds?|und|u)\b/g, '$1 und'],
  [/(\d+(?:[.,]\d+)?)\s*(paquetes?|paqs?|paq)\b/g, '$1 paq'],
];

export function normalizeProductKey(name: string): string {
  let clean = normalizeText(name)
    .replace(/['"`´’.,/\\()[\]{}:;!?+&*-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  for (const [pattern, replacement] of UNIT_REPLACEMENTS) {
    clean = clean.replace(pattern, replacement);
  }

  return clean.replace(/\s+/g, ' ').trim();
}

const INVALID_BRAND_VALUES = new Set([
  '',
  'sin marca',
  'sin marca especificada',
  'generico',
  'genérico',
  'n/a',
  'na',
  'null',
  'none',
  'otros',
  'otro',
  'nacional',
]);

export const DR_SUPERMARKET_BRANDS: string[] = [
  'El Granjerito',
  'Granjerito',
  'Terra Verde',
  'Food Club',
  'Full Circle',
  'La Famosa',
  'Dos Pinos',
  'Coca-Cola',
  'Coca Cola',
  'Country Club',
  'Kola Real',
  'Red Rock',
  'Malta Morena',
  'Head & Shoulders',
  'San Pellegrino',
  'Santa Clara',
  'La Costeña',
  'La Española',
  'La Lechera',
  'La Sirena',
  'San Jorge',
  'Monte Blanco',
  'Del Monte',
  'Old El Paso',
  'Nature Valley',
  'Snack Factory',
  'Alacta Plus',
  'M&M',
  'Líder',
  'Lider',
  'Rica',
  'Induveca',
  'Sosúa',
  'Sosua',
  'Goya',
  'Bisonó',
  'Bisono',
  'Campos',
  'Mazorca',
  'Baldom',
  'Nestlé',
  'Nestle',
  'Maggi',
  'Carnation',
  'Crisol',
  'Diamante',
  'Colgate',
  'Pampers',
  'Huggies',
  "Kellogg's",
  'Kelloggs',
  'Pepsi',
  'Sprite',
  'Fanta',
  'Presidente',
  'Brugal',
  'Barceló',
  'Barcelo',
  'Bermúdez',
  'Bermudez',
  'Bimbo',
  'Oreo',
  'Kraft',
  'Heinz',
  "Hellmann's",
  'Hellmanns',
  'Knorr',
  'Yoplait',
  'Danone',
  'Activia',
  'Parmalat',
  'Milex',
  'Listín',
  'Chef',
  'Modelo',
  'Corona',
  'Heineken',
  'Saba',
  'Always',
  'Gillette',
  'Dove',
  'Pantene',
  'Suavitel',
  'Fab',
  'Ace',
  'Ariel',
  'Mistolin',
  'Clorox',
  'Bounty',
  'Charmin',
  'Scott',
  'Kleenex',
  'Pedigree',
  'Whiskas',
  'Dog Chow',
  'Cat Chow',
  'Rummo',
  'Barilla',
  'Gullón',
  'Gullon',
  'Roland',
  'Mutti',
  'Califia',
  'Daiya',
  'Pringles',
  'Doritos',
  "Lay's",
  'Lays',
  'Quaker',
  'Gerber',
  'Enfamil',
  'Similac',
  'Nido',
  'Milo',
  'Nesquik',
  'Nescafé',
  'Nescafe',
  'Santo Domingo',
  'Café Santo Domingo',
  'Induban',
  'Bustelo',
  'Molinos Modernos',
  'Hatuey',
  'Guarapo',
  'Dasani',
  'Planeta Azul',
  'Crystal',
  'Frito Lay',
  'Cheetos',
  'Tostitos',
  'Ritz',
  'Clubs Social',
  'Club Social',
  'Cheez Whiz',
  'Philadelphia',
  'Velveeta',
  'Jif',
  'Skippy',
  'Nutella',
  'Ferrero',
  'Hershey',
  'Snickers',
  'Twix',
  'Gatorade',
  'Powerade',
  'Red Bull',
  'Monster',
  'Jumex',
  'Petit',
  'Motts',
  'Ocean Spray',
  'Schweppes',
  'Canada Dry',
  'Smirnoff',
  'Absolut',
  'Johnnie Walker',
  'Chivas Regal',
  'Concha y Toro',
  'Casillero del Diablo',
  'Frontera',
  'Gato Negro',
  'Downy',
  'Tide',
  'Gain',
  'Palmolive',
  'Protex',
  'Rexona',
  'Nivea',
  'Garnier',
  "L'Oréal",
  'Loreal',
  'Johnson',
  'Johnsons',
  'Listerine',
  'Oral-B',
  'Sensodyne',
  'Kotex',
  'Nosotras',
  'Ziploc',
  'Reynolds',
  'Glad',
  'Lysol',
  'Fabuloso',
  'Axion',
  'Brillante',
  'Mavesa',
  'Caserio',
  'Checo',
  'Don Pedro',
  'El Pozo',
  'Campofrío',
  'Campofrio',
  'Oscar Mayer',
  'Nath',
  'Paws',
  "Crav'n",
  'Culinary Tours',
  'La Panera',
  'Cape Covelle',
];

const BRAND_CANONICAL_MAP: Record<string, string> = {
  lider: 'Líder',
  'coca cola': 'Coca-Cola',
  'coca-cola': 'Coca-Cola',
  kelloggs: "Kellogg's",
  "kellogg's": "Kellogg's",
  hellmanns: "Hellmann's",
  "hellmann's": "Hellmann's",
  lays: "Lay's",
  "lay's": "Lay's",
  nestle: 'Nestlé',
  nestlé: 'Nestlé',
  nescafe: 'Nescafé',
  nescafé: 'Nescafé',
  sosua: 'Sosúa',
  sosúa: 'Sosúa',
  bisono: 'Bisonó',
  bisonó: 'Bisonó',
  barcelo: 'Barceló',
  barceló: 'Barceló',
  bermudez: 'Bermúdez',
  bermúdez: 'Bermúdez',
  gullon: 'Gullón',
  gullón: 'Gullón',
  loreal: "L'Oréal",
  "l'oréal": "L'Oréal",
  campofrio: 'Campofrío',
  campofrío: 'Campofrío',
  'cafe santo domingo': 'Café Santo Domingo',
  'café santo domingo': 'Café Santo Domingo',
};

function toDisplayBrand(raw: string): string {
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  const key = normalizeText(cleaned);
  if (BRAND_CANONICAL_MAP[key]) return BRAND_CANONICAL_MAP[key];

  // If all uppercase (e.g. "FOOD CLUB"), convert to Title Case while keeping short acronyms
  if (cleaned === cleaned.toUpperCase() && cleaned.length > 3) {
    return cleaned
      .toLowerCase()
      .split(' ')
      .map((w) => (w.length > 0 ? w[0].toUpperCase() + w.slice(1) : w))
      .join(' ');
  }
  return cleaned;
}

export function extractBrand(
  name: string,
  rawBrand?: string,
  knownBrands?: Iterable<string>
): string {
  if (rawBrand) {
    const trimmed = rawBrand.trim();
    if (!INVALID_BRAND_VALUES.has(normalizeText(trimmed))) {
      return toDisplayBrand(trimmed);
    }
  }

  const normalizedName = ` ${normalizeText(name).replace(/[^a-z0-9ñ&' ]/g, ' ')} `;
  const candidates = new Set<string>(DR_SUPERMARKET_BRANDS);
  if (knownBrands) {
    for (const b of knownBrands) {
      if (b && !INVALID_BRAND_VALUES.has(normalizeText(b))) {
        candidates.add(b.trim());
      }
    }
  }

  const sorted = Array.from(candidates).sort((a, b) => b.length - a.length);
  for (const brand of sorted) {
    const normBrand = normalizeText(brand).replace(/[^a-z0-9ñ&' ]/g, ' ').trim();
    if (normBrand.length < 3) continue;
    if (normalizedName.includes(` ${normBrand} `)) {
      return toDisplayBrand(brand);
    }
  }

  return 'Sin marca';
}

const VIRTUAL_CATEGORY_NAMES = new Set([
  'supermercado',
  'ofertas',
  'nuestras marcas',
  'exclusivo online - ofertas de la semana',
  'exclusivo online - la cava',
  'dieta y nutricion',
  'thanksgiving',
  'tus favoritos en tamano grande',
  'nacional',
  'default category',
]);

const TOP_CATEGORY_RULES: Array<[RegExp, string]> = [
  [/\b(carnes|pescados|mariscos|aves|res|cerdo|pollo)\b/, 'Carnes, Pescados y Mariscos'],
  [/\b(frutas|vegetales|viveres|hortalizas|verduras)\b/, 'Frutas y Vegetales'],
  [/\b(lacteos|huevos|leche|leches|yogurt|mantequilla)\b/, 'Lácteos y Huevos'],
  [/\b(quesos|embutidos|jamon|salchicha|salami)\b/, 'Quesos y Embutidos'],
  [/\b(panaderia|reposteria|panes|bizcochos)\b/, 'Panadería y Repostería'],
  [/\b(congelados|helados)\b/, 'Congelados'],
  [/\b(cervezas|vinos|licores|ron|whisky|destilados)\b/, 'Vinos, Licores y Cervezas'],
  [/\b(bebidas|jugos|refrescos|agua|sodas|energizantes|te|cafe)\b/, 'Bebidas'],
  [/\b(limpieza|desechables|detergente|desinfectante|papel)\b/, 'Limpieza y Desechables'],
  [/\b(salud|belleza|cuidado personal|higiene|farmacia)\b/, 'Salud y Belleza'],
  [/\b(bebe|panales|formula)\b/, 'Bebé'],
  [/\b(mascotas|perros|gatos)\b/, 'Mascotas'],
  [/\b(hogar|complementos|electrodomesticos|cocina)\b/, 'Hogar y Otros'],
  [/\b(despensa|arroz|aceites|pastas|conservas|condimentos|galletas|picadera|dulces|azucar|cereales|desayuno)\b/, 'Despensa'],
];

export function normalizeCategoryPair(rawCategories: string[]): {
  category: string;
  subCategory: string;
} {
  const parts: string[] = [];

  for (const entry of rawCategories) {
    if (!entry) continue;
    const segments = entry
      .split('/')
      .map((s) => s.trim())
      .filter(Boolean);
    for (const seg of segments) {
      const norm = normalizeText(seg);
      if (!VIRTUAL_CATEGORY_NAMES.has(norm) && !parts.includes(seg)) {
        parts.push(seg);
      }
    }
  }

  if (parts.length === 0) {
    return { category: 'Despensa', subCategory: 'General' };
  }

  const firstNorm = normalizeText(parts[0]);
  const joinedNorm = normalizeText(parts.join(' '));
  let matchedTop = '';

  for (const [regex, canonical] of TOP_CATEGORY_RULES) {
    if (regex.test(firstNorm)) {
      matchedTop = canonical;
      break;
    }
  }
  if (!matchedTop) {
    for (const [regex, canonical] of TOP_CATEGORY_RULES) {
      if (regex.test(joinedNorm)) {
        matchedTop = canonical;
        break;
      }
    }
  }

  const top = matchedTop || parts[0];
  const sub =
    parts.find((p) => normalizeText(p) !== normalizeText(top)) ||
    parts[parts.length - 1] ||
    'General';

  return {
    category: top,
    subCategory: sub,
  };
}

export function categoryMatchesFilter(
  category: string,
  filterId: CategoryFilterId
): boolean {
  if (filterId === 'all') return true;
  const norm = normalizeText(category);
  switch (filterId) {
    case 'despensa':
      return norm.includes('despensa') || norm.includes('galletas') || norm.includes('picadera');
    case 'bebidas':
      return norm.includes('bebidas');
    case 'lacteos':
      return norm.includes('lacteos') || norm.includes('huevos');
    case 'carnes':
      return norm.includes('carnes') || norm.includes('pescados');
    case 'frutas':
      return norm.includes('frutas') || norm.includes('vegetales');
    case 'quesos':
      return norm.includes('quesos') || norm.includes('embutidos');
    case 'panaderia':
      return norm.includes('panaderia') || norm.includes('reposteria');
    case 'congelados':
      return norm.includes('congelados');
    case 'licores':
      return norm.includes('vinos') || norm.includes('licores') || norm.includes('cervezas');
    case 'limpieza':
      return norm.includes('limpieza') || norm.includes('desechables');
    case 'belleza':
      return norm.includes('belleza') || norm.includes('cuidado personal') || norm.includes('salud');
    case 'bebe':
      return norm.includes('bebe');
    case 'mascotas':
      return norm.includes('mascotas');
    case 'hogar':
      return norm.includes('hogar');
    default:
      return true;
  }
}

export class ProductDeduplicator {
  private readonly byNormalizedKey = new Map<string, ProductItem>();
  private readonly seenStoreSkus = new Set<string>();
  private readonly dynamicBrands = new Set<string>();
  public duplicatesRemoved = 0;

  constructor(knownBrands?: Iterable<string>) {
    if (knownBrands) {
      for (const b of knownBrands) {
        if (b && !INVALID_BRAND_VALUES.has(normalizeText(b))) {
          this.dynamicBrands.add(b.trim());
        }
      }
    }
  }

  addBrands(brands: Iterable<string>): void {
    for (const b of brands) {
      if (b && !INVALID_BRAND_VALUES.has(normalizeText(b))) {
        this.dynamicBrands.add(b.trim());
      }
    }
  }

  addBatch(rawProducts: RawProduct[]): void {
    for (const raw of rawProducts) {
      if (raw.brand && !INVALID_BRAND_VALUES.has(normalizeText(raw.brand))) {
        this.dynamicBrands.add(raw.brand.trim());
      }
    }

    for (const raw of rawProducts) {
      const cleanName = raw.name?.trim();
      if (
        !cleanName ||
        typeof raw.price !== 'number' ||
        !Number.isFinite(raw.price) ||
        raw.price <= 0
      ) {
        continue;
      }

      const storeSkuKey = `${normalizeText(raw.supermarket)}::${raw.sku.trim()}`;
      if (raw.sku && this.seenStoreSkus.has(storeSkuKey)) {
        this.duplicatesRemoved += 1;
        continue;
      }
      if (raw.sku) {
        this.seenStoreSkus.add(storeSkuKey);
      }

      const normalizedKey = normalizeProductKey(cleanName);
      if (!normalizedKey) continue;

      const brand = extractBrand(cleanName, raw.brand, this.dynamicBrands);
      const { category, subCategory } = normalizeCategoryPair(raw.categories);
      const safeImageUrl = isAllowedImageUrl(raw.imageUrl) ? raw.imageUrl : '';
      const safeThumbUrl = isAllowedImageUrl(raw.thumbnailUrl || '')
        ? (raw.thumbnailUrl as string)
        : safeImageUrl;

      const existing = this.byNormalizedKey.get(normalizedKey);
      if (existing) {
        this.duplicatesRemoved += 1;

        if (existing.brand === 'Sin marca' && brand !== 'Sin marca') {
          existing.brand = brand;
        }
        if (!existing.imageUrl && safeImageUrl) {
          existing.imageUrl = safeImageUrl;
          existing.thumbnailUrl = safeThumbUrl;
        }
        if (raw.price < existing.price) {
          existing.price = Math.round(raw.price * 100) / 100;
        }
        if (!existing.supermarket.includes(raw.supermarket)) {
          existing.supermarket = `${existing.supermarket} · ${raw.supermarket}`;
        }
        continue;
      }

      this.byNormalizedKey.set(normalizedKey, {
        id: `${this.byNormalizedKey.size + 1}-${raw.sku || normalizedKey.slice(0, 12)}`,
        sku: raw.sku || `RD-${this.byNormalizedKey.size + 1}`,
        name: cleanName,
        normalizedKey,
        price: Math.round(raw.price * 100) / 100,
        regularPrice:
          raw.regularPrice && raw.regularPrice > raw.price
            ? Math.round(raw.regularPrice * 100) / 100
            : undefined,
        currency: 'DOP',
        brand,
        category,
        subCategory,
        supermarket: raw.supermarket,
        imageUrl: safeImageUrl,
        thumbnailUrl: safeThumbUrl,
        productUrl: raw.productUrl || '',
      });
    }
  }

  get count(): number {
    return this.byNormalizedKey.size;
  }

  getProducts(): ProductItem[] {
    return Array.from(this.byNormalizedKey.values());
  }
}

export function deduplicateProducts(
  rawProducts: RawProduct[],
  knownBrands?: Iterable<string>
): { unique: ProductItem[]; duplicatesRemoved: number } {
  const dedup = new ProductDeduplicator(knownBrands);
  dedup.addBatch(rawProducts);
  return {
    unique: dedup.getProducts(),
    duplicatesRemoved: dedup.duplicatesRemoved,
  };
}

export function formatDopPrice(price: number): string {
  return `RD$ ${price.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}
