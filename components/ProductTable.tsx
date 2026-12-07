'use client';

import React, { useMemo, useState } from 'react';
import { ArrowUpDown, ChevronLeft, ChevronRight, Search, X } from 'lucide-react';
import { formatDopPrice, type ProductItem } from '@/lib/catalog';
import ProductThumbnail from './ProductThumbnail';

interface ProductTableProps {
  products: ProductItem[];
  onFilteredProductsChange?: (filtered: ProductItem[]) => void;
}

type SortOption = 'default' | 'price-asc' | 'price-desc' | 'name-asc';

const PAGE_SIZE = 50;

export default function ProductTable({
  products,
}: ProductTableProps) {
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedBrand, setSelectedBrand] = useState('all');
  const [selectedStore, setSelectedStore] = useState('all');
  const [sortBy, setSortBy] = useState<SortOption>('default');
  const [page, setPage] = useState(1);

  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of products) {
      counts.set(p.category, (counts.get(p.category) || 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [products]);

  const brands = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of products) {
      if (p.brand && p.brand !== 'Sin marca') {
        counts.set(p.brand, (counts.get(p.brand) || 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 120);
  }, [products]);

  const stores = useMemo(() => {
    const set = new Set<string>();
    for (const p of products) {
      set.add(p.supermarket);
    }
    return Array.from(set).sort();
  }, [products]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = products.filter((p) => {
      if (selectedCategory !== 'all' && p.category !== selectedCategory) {
        return false;
      }
      if (selectedBrand !== 'all' && p.brand !== selectedBrand) {
        return false;
      }
      if (selectedStore !== 'all' && p.supermarket !== selectedStore) {
        return false;
      }
      if (q) {
        const hay = `${p.name} ${p.brand} ${p.category} ${p.sku}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortBy === 'price-asc') {
      return [...list].sort((a, b) => a.price - b.price);
    }
    if (sortBy === 'price-desc') {
      return [...list].sort((a, b) => b.price - a.price);
    }
    if (sortBy === 'name-asc') {
      return [...list].sort((a, b) => a.name.localeCompare(b.name, 'es'));
    }
    return list;
  }, [products, query, selectedCategory, selectedBrand, selectedStore, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);

  const pageItems = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, safePage]);

  const hasActiveFilters =
    query.trim() !== '' ||
    selectedCategory !== 'all' ||
    selectedBrand !== 'all' ||
    selectedStore !== 'all' ||
    sortBy !== 'default';

  const resetFilters = () => {
    setQuery('');
    setSelectedCategory('all');
    setSelectedBrand('all');
    setSelectedStore('all');
    setSortBy('default');
    setPage(1);
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12">
        <div className={stores.length > 1 ? 'lg:col-span-4' : 'lg:col-span-5'}>
          <label htmlFor="table-filter-query" className="sr-only">
            Filtrar productos encontrados
          </label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              id="table-filter-query"
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Filtrar por nombre, marca o SKU..."
              className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none"
            />
          </div>
        </div>

        <div className="lg:col-span-2">
          <label htmlFor="table-filter-category" className="sr-only">
            Filtrar por categoría
          </label>
          <select
            id="table-filter-category"
            value={selectedCategory}
            onChange={(e) => {
              setSelectedCategory(e.target.value);
              setPage(1);
            }}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-teal-600 focus:outline-none"
          >
            <option value="all">Categorías ({categories.length})</option>
            {categories.map(([cat, count]) => (
              <option key={cat} value={cat}>
                {cat} ({count.toLocaleString('en-US')})
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-2">
          <label htmlFor="table-filter-brand" className="sr-only">
            Filtrar por marca
          </label>
          <select
            id="table-filter-brand"
            value={selectedBrand}
            onChange={(e) => {
              setSelectedBrand(e.target.value);
              setPage(1);
            }}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-teal-600 focus:outline-none"
          >
            <option value="all">Todas las marcas</option>
            {brands.map(([brand, count]) => (
              <option key={brand} value={brand}>
                {brand} ({count})
              </option>
            ))}
          </select>
        </div>

        {stores.length > 1 && (
          <div className="lg:col-span-2">
            <label htmlFor="table-filter-store" className="sr-only">
              Filtrar por supermercado
            </label>
            <select
              id="table-filter-store"
              value={selectedStore}
              onChange={(e) => {
                setSelectedStore(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-teal-600 focus:outline-none"
            >
              <option value="all">Todos los supermercados</option>
              {stores.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className={stores.length > 1 ? 'lg:col-span-2' : 'lg:col-span-3'}>
          <label htmlFor="table-sort" className="sr-only">
            Ordenar productos
          </label>
          <div className="relative">
            <ArrowUpDown
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <select
              id="table-sort"
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value as SortOption);
                setPage(1);
              }}
              className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-8 pr-3 text-sm text-slate-800 focus:border-teal-600 focus:outline-none"
            >
              <option value="default">Orden original</option>
              <option value="price-asc">Precio: menor a mayor</option>
              <option value="price-desc">Precio: mayor a menor</option>
              <option value="name-asc">Nombre: A - Z</option>
            </select>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <span className="tabular-nums">
          Mostrando {pageItems.length.toLocaleString('en-US')} de{' '}
          {filtered.length.toLocaleString('en-US')} productos únicos
        </span>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center gap-1 font-medium text-teal-700 hover:text-teal-800 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Limpiar filtros</span>
          </button>
        )}
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full min-w-[780px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <th className="py-3 pl-4 pr-3 w-16">Imagen</th>
              <th className="py-3 px-3">Producto</th>
              <th className="py-3 px-3 w-36">Marca</th>
              <th className="py-3 px-3 w-52">Categoría</th>
              <th className="py-3 px-3 w-44">Supermercado</th>
              <th className="py-3 pl-3 pr-4 text-right w-32">Precio (RD$)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {pageItems.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-12 text-center text-sm text-slate-500">
                  No se encontraron productos que coincidan con los filtros actuales.
                </td>
              </tr>
            ) : (
              pageItems.map((product) => (
                <tr
                  key={product.id}
                  className="hover:bg-slate-50/80 transition-colors"
                >
                  <td className="py-2.5 pl-4 pr-3">
                    <ProductThumbnail
                      src={product.thumbnailUrl || product.imageUrl}
                      alt={product.name}
                    />
                  </td>
                  <td className="py-2.5 px-3">
                    <div className="font-medium text-slate-900 leading-snug">
                      {product.name}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500 font-mono tabular-nums">
                      SKU {product.sku}
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-slate-700">{product.brand}</td>
                  <td className="py-2.5 px-3">
                    <div className="text-slate-800">{product.category}</div>
                    {product.subCategory && product.subCategory !== product.category && (
                      <div className="text-xs text-slate-500">{product.subCategory}</div>
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-slate-600">{product.supermarket}</td>
                  <td className="py-2.5 pl-3 pr-4 text-right font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                    {formatDopPrice(product.price)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between pt-2">
          <span className="text-xs text-slate-500 tabular-nums">
            Página {safePage} de {totalPages.toLocaleString('en-US')}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={safePage <= 1}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer whitespace-nowrap"
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Anterior</span>
            </button>
            <button
              type="button"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={safePage >= totalPages}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer whitespace-nowrap"
            >
              <span>Siguiente</span>
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
