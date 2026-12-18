'use client';

import { useEffect, useState } from 'react';
import type { Service } from '@/core/types';
import { PHOTO_FOCUS } from '@/core/constants';
import { useApi } from '@/modules/shared/AppProviders';

const FALLBACK_SRC = '/img/corte.jpg';

interface Tile {
  name: string;
  src: string;
  focus: string;
}

interface Shown {
  key: string;
  tiles: Tile[];
  /** Cantidad de fotos mostradas (máx. 5), define la clase `nX` de la grilla. */
  count: number;
}

const prefersReducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Panel de fotos de los servicios elegidos (o el corte clásico si no hay ninguno).
 * Al cambiar la selección, la grilla anterior se desvanece encima de la nueva (`.ph.ov`).
 */
export function ServicePhotos({ selected }: { selected: Service[] }) {
  const api = useApi();
  const hasSelection = selected.length > 0;

  const tiles: Tile[] = hasSelection
    ? selected.map((s) => {
        const id = s.photoIds[0];
        const src = api.imageSrc(id);
        return { name: s.name, src: src || FALLBACK_SRC, focus: src ? PHOTO_FOCUS[(id || '').slice(2)] || '50% 50%' : PHOTO_FOCUS.corte };
      })
    : [{ name: '', src: FALLBACK_SRC, focus: PHOTO_FOCUS.corte }];
  const key = tiles.map((t) => t.src.length + t.src.slice(-24) + t.name).join('|');
  const count = Math.min(tiles.length, 5);

  const [shown, setShown] = useState<Shown>({ key, tiles, count });
  const [overlay, setOverlay] = useState<(Shown & { id: number }) | null>(null);
  if (shown.key !== key) {
    setOverlay(prefersReducedMotion() ? null : { ...shown, id: (overlay?.id ?? 0) + 1 });
    setShown({ key, tiles, count });
  }

  useEffect(() => {
    if (!overlay) return;
    const t = setTimeout(() => setOverlay(null), 700);
    return () => clearTimeout(t);
  }, [overlay]);

  const renderTiles = (list: Tile[], showCaption: boolean) =>
    list.map((t, i) => (
      <div className="tile" key={i}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={t.src} alt={t.name || 'Corte clásico'} decoding="async" style={{ objectPosition: t.focus }} />
        {showCaption && <span>{t.name}</span>}
      </div>
    ));

  return (
    <div className={`ph n${count}`} id="ph" role="img" aria-label={hasSelection ? 'Fotos de: ' + selected.map((s) => s.name).join(', ') : 'Corte clásico'}>
      {renderTiles(tiles, hasSelection)}
      {overlay && (
        <div key={overlay.id} className={`ph ov n${overlay.count}`} aria-hidden="true" onAnimationEnd={() => setOverlay(null)}>
          {renderTiles(overlay.tiles, overlay.tiles.some((t) => t.name))}
        </div>
      )}
    </div>
  );
}
