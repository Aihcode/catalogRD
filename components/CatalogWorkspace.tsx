'use client';

import React, { useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertCircle,
  Check,
  Download,
  FileSpreadsheet,
  Loader2,
  RotateCcw,
  Search,
  Square,
} from 'lucide-react';
import {
  CATEGORY_OPTIONS,
  SUPERMARKETS,
  type CategoryFilterId,
  type ProductItem,
  type SupermarketId,
} from '@/lib/catalog';
import TopBar from './TopBar';
import ProductTable from './ProductTable';

type WorkspaceStatus = 'idle' | 'searching' | 'ready' | 'error';

interface ExcelProgressState {
  active: boolean;
  processedImages: number;
  totalProducts: number;
  embeddedImages: number;
  phase: 'images' | 'writing';
  readyFileId: string | null;
  readyFileName: string | null;
  readySizeBytes: number | null;
}

const SCOPE_OPTIONS = [
  { value: 20000, label: 'Catálogo completo (miles de productos)' },
  { value: 3000, label: 'Hasta 3,000 productos' },
  { value: 1000, label: 'Hasta 1,000 productos' },
  { value: 300, label: 'Muestra rápida (300 productos)' },
];

export default function CatalogWorkspace() {
  const [selectedStores, setSelectedStores] = useState<SupermarketId[]>([
    'nacional',
    'sirena',
  ]);
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilterId>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [maxProducts, setMaxProducts] = useState<number>(20000);

  const [status, setStatus] = useState<WorkspaceStatus>('idle');
  const [errorMessage, setErrorMessage] = useState('');

  const [searchId, setSearchId] = useState<string | null>(null);
  const [statusText, setStatusText] = useState('');
  const [liveUniqueCount, setLiveUniqueCount] = useState(0);
  const [liveDuplicatesRemoved, setLiveDuplicatesRemoved] = useState(0);
  const [liveRawScanned, setLiveRawScanned] = useState(0);
  const [isStopping, setIsStopping] = useState(false);

  const [products, setProducts] = useState<ProductItem[]>([]);
  const [duplicatesRemoved, setDuplicatesRemoved] = useState(0);

  const [excelState, setExcelState] = useState<ExcelProgressState>({
    active: false,
    processedImages: 0,
    totalProducts: 0,
    embeddedImages: 0,
    phase: 'images',
    readyFileId: null,
    readyFileName: null,
    readySizeBytes: null,
  });

  const activeSearchIdRef = useRef<string | null>(null);

  const toggleStore = (id: SupermarketId) => {
    setSelectedStores((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((s) => s !== id) : prev;
      }
      return [...prev, id];
    });
  };

  const statsSummary = useMemo(() => {
    const categories = new Set<string>();
    const brands = new Set<string>();
    let withImage = 0;

    for (const p of products) {
      categories.add(p.category);
      if (p.brand && p.brand !== 'Sin marca') brands.add(p.brand);
      if (p.imageUrl) withImage += 1;
    }

    return {
      categoriesCount: categories.size,
      brandsCount: brands.size,
      withImageCount: withImage,
    };
  }, [products]);

  const handleStartSearch = async () => {
    if (status === 'searching' || selectedStores.length === 0) return;

    setStatus('searching');
    setErrorMessage('');
    setIsStopping(false);
    setLiveUniqueCount(0);
    setLiveDuplicatesRemoved(0);
    setLiveRawScanned(0);
    setStatusText('Conectando con los catálogos web de supermercados...');
    setProducts([]);
    setDuplicatesRemoved(0);
    setSearchId(null);
    activeSearchIdRef.current = null;
    setExcelState({
      active: false,
      processedImages: 0,
      totalProducts: 0,
      embeddedImages: 0,
      phase: 'images',
      readyFileId: null,
      readyFileName: null,
      readySizeBytes: null,
    });

    try {
      const response = await fetch('/api/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          supermarkets: selectedStores,
          categoryFilter,
          searchTerm: searchTerm.trim(),
          maxProducts,
        }),
      });

      if (!response.ok || !response.body) {
        let msg = 'No se pudo iniciar la búsqueda web.';
        try {
          const errJson = (await response.json()) as { error?: string };
          if (errJson.error) msg = errJson.error;
        } catch {
          // ignore
        }
        throw new Error(msg);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let completed = false;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() || '';

        for (const rawEvent of events) {
          const dataLine = rawEvent
            .split('\n')
            .find((line) => line.startsWith('data: '));
          if (!dataLine) continue;

          const parsed = JSON.parse(dataLine.slice(6)) as {
            type: string;
            searchId?: string;
            statusText?: string;
            uniqueCount?: number;
            duplicatesRemoved?: number;
            rawScanned?: number;
            totalFound?: number;
            products?: ProductItem[];
            message?: string;
          };

          if (parsed.type === 'started' && parsed.searchId) {
            setSearchId(parsed.searchId);
            activeSearchIdRef.current = parsed.searchId;
          } else if (parsed.type === 'progress') {
            if (parsed.statusText) setStatusText(parsed.statusText);
            if (typeof parsed.uniqueCount === 'number') {
              setLiveUniqueCount(parsed.uniqueCount);
            }
            if (typeof parsed.duplicatesRemoved === 'number') {
              setLiveDuplicatesRemoved(parsed.duplicatesRemoved);
            }
            if (typeof parsed.rawScanned === 'number') {
              setLiveRawScanned(parsed.rawScanned);
            }
          } else if (parsed.type === 'complete') {
            completed = true;
            const finalProducts = parsed.products || [];
            setProducts(finalProducts);
            setDuplicatesRemoved(parsed.duplicatesRemoved || 0);
            setLiveUniqueCount(finalProducts.length);
            if (parsed.searchId) {
              setSearchId(parsed.searchId);
              activeSearchIdRef.current = parsed.searchId;
            }
            setStatus('ready');
          } else if (parsed.type === 'error') {
            throw new Error(parsed.message || 'Error durante la búsqueda web.');
          }
        }
      }

      if (!completed) {
        setStatus((prev) => (prev === 'searching' ? 'ready' : prev));
      }

      const resultsEl = document.getElementById('resultados');
      resultsEl?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Ocurrió un error al buscar productos en la web.'
      );
      setStatus('error');
    } finally {
      setIsStopping(false);
    }
  };

  const handleStopSearch = async () => {
    const activeId = activeSearchIdRef.current;
    if (!activeId || isStopping) return;
    setIsStopping(true);
    setStatusText('Finalizando y consolidando los productos encontrados...');
    try {
      await fetch('/api/search/stop', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ searchId: activeId }),
      });
    } catch {
      // ignore
    }
  };

  const triggerBrowserDownload = (fileId: string, fileName: string) => {
    const link = document.createElement('a');
    link.href = `/api/excel/download?id=${encodeURIComponent(fileId)}&name=${encodeURIComponent(fileName)}`;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const handleDownloadExcel = async () => {
    if (products.length === 0 || excelState.active) return;

    if (excelState.readyFileId && excelState.readyFileName) {
      triggerBrowserDownload(excelState.readyFileId, excelState.readyFileName);
      return;
    }

    setExcelState({
      active: true,
      processedImages: 0,
      totalProducts: products.length,
      embeddedImages: 0,
      phase: 'images',
      readyFileId: null,
      readyFileName: null,
      readySizeBytes: null,
    });
    setErrorMessage('');

    try {
      const response = await fetch('/api/excel/prepare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          searchId ? { searchId } : { products }
        ),
      });

      if (!response.ok || !response.body) {
        throw new Error('No se pudo preparar el archivo Excel.');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() || '';

        for (const rawEvent of events) {
          const dataLine = rawEvent
            .split('\n')
            .find((line) => line.startsWith('data: '));
          if (!dataLine) continue;

          const parsed = JSON.parse(dataLine.slice(6)) as {
            type: string;
            processedImages?: number;
            totalProducts?: number;
            embeddedImages?: number;
            phase?: 'images' | 'writing';
            fileId?: string;
            fileName?: string;
            sizeBytes?: number;
            message?: string;
          };

          if (parsed.type === 'progress') {
            setExcelState((prev) => ({
              ...prev,
              processedImages: parsed.processedImages ?? prev.processedImages,
              totalProducts: parsed.totalProducts ?? prev.totalProducts,
              embeddedImages: parsed.embeddedImages ?? prev.embeddedImages,
              phase: parsed.phase ?? prev.phase,
            }));
          } else if (parsed.type === 'ready' && parsed.fileId && parsed.fileName) {
            setExcelState({
              active: false,
              processedImages: parsed.totalProducts ?? products.length,
              totalProducts: parsed.totalProducts ?? products.length,
              embeddedImages: parsed.embeddedImages ?? 0,
              phase: 'writing',
              readyFileId: parsed.fileId,
              readyFileName: parsed.fileName,
              readySizeBytes: parsed.sizeBytes ?? null,
            });
            triggerBrowserDownload(parsed.fileId, parsed.fileName);
          } else if (parsed.type === 'error') {
            throw new Error(parsed.message || 'Error al construir el Excel.');
          }
        }
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Ocurrió un error al generar el archivo Excel.'
      );
      setExcelState((prev) => ({ ...prev, active: false }));
    }
  };

  const handleReset = () => {
    setStatus('idle');
    setProducts([]);
    setDuplicatesRemoved(0);
    setSearchId(null);
    setErrorMessage('');
    setExcelState({
      active: false,
      processedImages: 0,
      totalProducts: 0,
      embeddedImages: 0,
      phase: 'images',
      readyFileId: null,
      readyFileName: null,
      readySizeBytes: null,
    });
  };

  const excelPercent =
    excelState.totalProducts > 0
      ? Math.min(
          100,
          Math.round((excelState.processedImages / excelState.totalProducts) * 100)
        )
      : 0;

  return (
    <div className="min-h-screen bg-white text-slate-900">
      <TopBar
        hasResults={status === 'ready' && products.length > 0}
        isSearching={status === 'searching'}
        isPreparingExcel={excelState.active}
        onStartSearch={handleStartSearch}
        onDownloadExcel={handleDownloadExcel}
      />

      <main className="mx-auto max-w-7xl px-6 py-10 space-y-12">
        <section id="buscador" className="scroll-mt-20 space-y-8">
          <div className="max-w-3xl space-y-3">
            <p className="text-sm font-medium text-teal-700">
              Extractor de catálogos · República Dominicana
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 text-balance leading-[1.15]">
              Listado de productos de supermercados en República Dominicana
            </h1>
            <p className="text-base text-slate-600 leading-relaxed max-w-2xl">
              Consulta precios en pesos dominicanos (RD$), marcas, categorías e imágenes
              reales directamente desde la web. El sistema elimina productos duplicados
              automáticamente y genera un archivo Excel listo para descargar.
            </p>
          </div>

          <div
            id="supermercados"
            className="scroll-mt-20 rounded-xl border border-slate-200 bg-slate-50/60 p-6 space-y-6"
          >
            <div className="space-y-3">
              <span className="block text-sm font-semibold text-slate-900">
                1. Selecciona los supermercados a consultar
              </span>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {SUPERMARKETS.map((store) => {
                  const active = selectedStores.includes(store.id);
                  return (
                    <button
                      key={store.id}
                      type="button"
                      aria-pressed={active}
                      disabled={status === 'searching'}
                      onClick={() => toggleStore(store.id)}
                      className={`flex items-start justify-between gap-4 rounded-xl border p-4 text-left transition-colors cursor-pointer disabled:opacity-60 ${
                        active
                          ? 'border-teal-700 bg-white'
                          : 'border-slate-200 bg-white/60 hover:border-slate-300'
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="text-sm font-semibold text-slate-900">
                          {store.name}
                        </div>
                        <div className="text-xs text-slate-500">
                          {store.domain} · {store.description}
                        </div>
                      </div>
                      <span
                        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                          active
                            ? 'border-teal-700 bg-teal-700 text-white'
                            : 'border-slate-300 bg-white text-transparent'
                        }`}
                        aria-hidden="true"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
              <div className="md:col-span-4 space-y-1.5">
                <label
                  htmlFor="category-select"
                  className="block text-sm font-semibold text-slate-900"
                >
                  2. Categoría
                </label>
                <select
                  id="category-select"
                  value={categoryFilter}
                  disabled={status === 'searching'}
                  onChange={(e) => setCategoryFilter(e.target.value as CategoryFilterId)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-teal-700 focus:outline-none disabled:opacity-60"
                >
                  {CATEGORY_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-4 space-y-1.5">
                <label
                  htmlFor="scope-select"
                  className="block text-sm font-semibold text-slate-900"
                >
                  3. Alcance de búsqueda
                </label>
                <select
                  id="scope-select"
                  value={maxProducts}
                  disabled={status === 'searching'}
                  onChange={(e) => setMaxProducts(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-teal-700 focus:outline-none disabled:opacity-60"
                >
                  {SCOPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-4 space-y-1.5">
                <label
                  htmlFor="keyword-input"
                  className="block text-sm font-semibold text-slate-900"
                >
                  4. Filtro por palabra clave (opcional)
                </label>
                <input
                  id="keyword-input"
                  type="text"
                  value={searchTerm}
                  disabled={status === 'searching'}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Ej. arroz, leche, o vacío para todo"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-700 focus:outline-none disabled:opacity-60"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-5">
              <div className="text-xs text-slate-500">
                La búsqueda en la web inicia únicamente cuando haces clic en{' '}
                <strong className="font-semibold text-slate-700">
                  Buscar productos
                </strong>
                .
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {status === 'ready' && (
                  <button
                    type="button"
                    onClick={handleReset}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    <span>Nueva búsqueda</span>
                  </button>
                )}

                {status === 'searching' ? (
                  <button
                    type="button"
                    onClick={handleStopSearch}
                    disabled={isStopping}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-900 hover:bg-slate-100 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Square className="h-4 w-4 fill-current" aria-hidden="true" />
                    <span>
                      {isStopping
                        ? 'Deteniendo...'
                        : 'Detener y usar productos encontrados'}
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    data-testid="btn-buscar-productos"
                    onClick={handleStartSearch}
                    className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-6 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 cursor-pointer whitespace-nowrap"
                  >
                    <Search className="h-4 w-4" aria-hidden="true" />
                    <span>Buscar productos</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>

        {errorMessage && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-900"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-semibold">No se pudo completar la operación</p>
              <p className="text-red-800">{errorMessage}</p>
            </div>
          </div>
        )}

        {status === 'idle' && (
          <section
            id="resultados"
            className="scroll-mt-20 rounded-xl border border-slate-200 bg-white p-8"
          >
            <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
              <div className="space-y-2">
                <div className="font-mono text-xs font-medium text-teal-700">01</div>
                <h2 className="text-base font-semibold text-slate-900">
                  Búsqueda web bajo demanda
                </h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Al presionar Buscar productos, se consultan en vivo los catálogos de
                  Supermercados Nacional y La Sirena para extraer miles de artículos
                  actualizados.
                </p>
              </div>
              <div className="space-y-2">
                <div className="font-mono text-xs font-medium text-teal-700">02</div>
                <h2 className="text-base font-semibold text-slate-900">
                  Cero productos duplicados
                </h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Cada SKU y nombre normalizado (unidades, marcas y presentaciones) se
                  verifica para garantizar un listado único sin repeticiones.
                </p>
              </div>
              <div className="space-y-2">
                <div className="font-mono text-xs font-medium text-teal-700">03</div>
                <h2 className="text-base font-semibold text-slate-900">
                  Excel con imágenes incluidas
                </h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Al finalizar, verás el total exacto de productos encontrados y podrás
                  descargar un archivo .xlsx con la foto de cada producto, precio en RD$,
                  marca y categoría.
                </p>
              </div>
            </div>
          </section>
        )}

        {status === 'searching' && (
          <motion.section
            id="resultados"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18 }}
            className="scroll-mt-20 rounded-xl border border-slate-200 bg-white p-6 space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <Loader2
                  className="h-5 w-5 animate-spin text-teal-700 shrink-0"
                  aria-hidden="true"
                />
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Buscando productos en la web...
                  </h2>
                  <p className="text-sm text-slate-600">{statusText}</p>
                </div>
              </div>

              <div className="flex items-center gap-6 text-sm">
                <div>
                  <div className="text-xs text-slate-500">Productos únicos</div>
                  <div
                    data-testid="live-unique-count"
                    className="font-mono text-xl font-bold text-slate-900 tabular-nums"
                  >
                    {liveUniqueCount.toLocaleString('en-US')}
                  </div>
                </div>
                <div className="h-8 w-px bg-slate-200" aria-hidden="true" />
                <div>
                  <div className="text-xs text-slate-500">Duplicados filtrados</div>
                  <div className="font-mono text-xl font-semibold text-slate-700 tabular-nums">
                    {liveDuplicatesRemoved.toLocaleString('en-US')}
                  </div>
                </div>
                <div className="h-8 w-px bg-slate-200 hidden sm:block" aria-hidden="true" />
                <div className="hidden sm:block">
                  <div className="text-xs text-slate-500">Registros leídos</div>
                  <div className="font-mono text-xl font-semibold text-slate-500 tabular-nums">
                    {liveRawScanned.toLocaleString('en-US')}
                  </div>
                </div>
              </div>
            </div>

            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-teal-700 transition-all duration-300"
                style={{
                  width: `${
                    maxProducts < 20000
                      ? Math.max(8, Math.min(96, Math.round((liveUniqueCount / maxProducts) * 100)))
                      : Math.max(8, Math.min(92, Math.round((liveUniqueCount / 14000) * 100)))
                  }%`,
                }}
              />
            </div>
          </motion.section>
        )}

        {status === 'ready' && (
          <motion.section
            id="resultados"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18 }}
            className="scroll-mt-20 space-y-8"
          >
            <div
              id="exportacion"
              className="scroll-mt-20 rounded-xl border border-slate-200 bg-white p-6 space-y-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-6">
                <div className="space-y-1">
                  <p className="text-xs font-medium text-teal-700">
                    Búsqueda completada · Listado sin duplicados
                  </p>
                  <h2
                    data-testid="total-products-heading"
                    className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tabular-nums"
                  >
                    {products.length.toLocaleString('en-US')} productos encontrados
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    data-testid="btn-descargar-excel"
                    onClick={handleDownloadExcel}
                    disabled={excelState.active || products.length === 0}
                    className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-5 py-3 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 cursor-pointer whitespace-nowrap"
                  >
                    {excelState.active ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
                    )}
                    <span>
                      {excelState.active
                        ? 'Preparando Excel con imágenes...'
                        : 'Descargar Excel (.xlsx)'}
                    </span>
                  </button>
                </div>
              </div>

              {excelState.active && (
                <div className="space-y-2 border-t border-slate-100 pt-4">
                  <div className="flex items-center justify-between text-xs text-slate-600 tabular-nums">
                    <span>
                      {excelState.phase === 'images'
                        ? `Incrustando imágenes en Excel: ${excelState.processedImages.toLocaleString('en-US')} / ${excelState.totalProducts.toLocaleString('en-US')} productos (${excelState.embeddedImages.toLocaleString('en-US')} fotos listas)`
                        : 'Escribiendo libro Excel (.xlsx) final...'}
                    </span>
                    <span className="font-mono font-semibold">{excelPercent}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-teal-700 transition-all duration-200"
                      style={{ width: `${Math.max(4, excelPercent)}%` }}
                    />
                  </div>
                </div>
              )}

              {excelState.readyFileId && excelState.readyFileName && !excelState.active && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 text-sm text-slate-700">
                  <span className="tabular-nums">
                    Archivo listo con{' '}
                    <strong className="font-semibold text-slate-900">
                      {excelState.embeddedImages.toLocaleString('en-US')}
                    </strong>{' '}
                    imágenes incrustadas
                    {excelState.readySizeBytes
                      ? ` · ${(excelState.readySizeBytes / (1024 * 1024)).toFixed(2)} MB`
                      : ''}
                  </span>
                  <a
                    href={`/api/excel/download?id=${encodeURIComponent(excelState.readyFileId)}&name=${encodeURIComponent(excelState.readyFileName)}`}
                    download={excelState.readyFileName}
                    className="inline-flex items-center gap-1.5 font-medium text-teal-700 hover:text-teal-800 hover:underline underline-offset-4"
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    <span>Descargar archivo nuevamente</span>
                  </a>
                </div>
              )}

              <div className="grid grid-cols-2 gap-4 border-t border-slate-100 pt-5 sm:grid-cols-4">
                <div>
                  <div className="text-xs text-slate-500">Productos únicos</div>
                  <div className="mt-0.5 font-mono text-lg font-bold text-slate-900 tabular-nums">
                    {products.length.toLocaleString('en-US')}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Duplicados eliminados</div>
                  <div className="mt-0.5 font-mono text-lg font-semibold text-slate-800 tabular-nums">
                    {duplicatesRemoved.toLocaleString('en-US')}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Categorías</div>
                  <div className="mt-0.5 font-mono text-lg font-semibold text-slate-800 tabular-nums">
                    {statsSummary.categoriesCount.toLocaleString('en-US')}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Marcas identificadas</div>
                  <div className="mt-0.5 font-mono text-lg font-semibold text-slate-800 tabular-nums">
                    {statsSummary.brandsCount.toLocaleString('en-US')}
                  </div>
                </div>
              </div>
            </div>

            <ProductTable products={products} />
          </motion.section>
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white mt-16">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-6 text-xs text-slate-500">
          <span>CatálogoRD · Consulta en vivo de supermercados en República Dominicana</span>
          <span>Precios en RD$ · Datos extraídos directamente de catálogos públicos</span>
        </div>
      </footer>
    </div>
  );
}
