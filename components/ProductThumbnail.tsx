'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import { Package } from 'lucide-react';

interface ProductThumbnailProps {
  src: string;
  alt: string;
}

export default function ProductThumbnail({ src, alt }: ProductThumbnailProps) {
  const [hasError, setHasError] = useState(false);

  if (!src || hasError) {
    return (
      <div
        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-400"
        aria-label={`Sin imagen para ${alt}`}
      >
        <Package className="h-5 w-5" aria-hidden="true" />
      </div>
    );
  }

  return (
    <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-white">
      <Image
        src={src}
        alt={alt}
        fill
        sizes="48px"
        referrerPolicy="no-referrer"
        className="object-contain p-1"
        onError={() => setHasError(true)}
      />
    </div>
  );
}
