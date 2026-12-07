'use client';

import React from 'react';
import { Download, Search } from 'lucide-react';

interface TopBarProps {
  hasResults: boolean;
  isSearching: boolean;
  isPreparingExcel: boolean;
  onStartSearch: () => void;
  onDownloadExcel: () => void;
}

export default function TopBar({
  hasResults,
  isSearching,
  isPreparingExcel,
  onStartSearch,
  onDownloadExcel,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-3.5">
        <a
          href="#buscador"
          className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
        >
          CatálogoRD
        </a>

        <nav
          aria-label="Navegación principal"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600"
        >
          <a
            href="#buscador"
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Buscador
          </a>
          <a
            href="#supermercados"
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Supermercados
          </a>
          <a
            href="#resultados"
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Resultados
          </a>
          <a
            href="#exportacion"
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Exportar Excel
          </a>
        </nav>

        <div className="flex items-center shrink-0">
          {hasResults && !isSearching ? (
            <button
              type="button"
              onClick={onDownloadExcel}
              disabled={isPreparingExcel}
              className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 cursor-pointer"
            >
              <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{isPreparingExcel ? 'Generando Excel...' : 'Descargar Excel'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onStartSearch}
              disabled={isSearching}
              className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 cursor-pointer"
            >
              <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{isSearching ? 'Buscando...' : 'Buscar productos'}</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
