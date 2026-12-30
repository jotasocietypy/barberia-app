'use client';

import type { ChangeEvent } from 'react';
import { usePanelApi } from '@/modules/panel/PanelDataProvider';
import { uploadImages } from './uploadImages';

interface PhotoStripProps {
  photoIds: string[];
  /** Texto alternativo de la foto número `i` (desde 0). */
  altFor: (i: number) => string;
  /** Etiqueta accesible del selector de archivos (opcional). */
  uploadLabel?: string;
  /** Muestra "N fotos" / "Sin fotos" al final. */
  showCount?: boolean;
  onAdd: (ids: string[]) => void;
  onRemove: (index: number) => void;
}

/** Miniaturas de fotos con "×" y botón "+ Agregar fotos" (`.svPh`). */
export function PhotoStrip({ photoIds, altFor, uploadLabel, showCount, onAdd, onRemove }: PhotoStripProps) {
  const api = usePanelApi();

  const onFiles = async (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const files = Array.from(input.files ?? []);
    input.value = '';
    const ids = await uploadImages(api, files);
    if (ids.length) onAdd(ids);
  };

  return (
    <div className="svPh">
      {photoIds.map((id, i) => (
        <span className="th" key={`${id}-${i}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={api.imageSrc(id)} alt={altFor(i)} />
          <button type="button" aria-label={`Quitar foto ${i + 1}`} onClick={() => onRemove(i)}>×</button>
        </span>
      ))}
      <label className="addPh">
        + Agregar fotos
        <input type="file" accept="image/*" multiple aria-label={uploadLabel} onChange={onFiles} />
      </label>
      {showCount && <small>{photoIds.length ? photoIds.length + (photoIds.length === 1 ? ' foto' : ' fotos') : 'Sin fotos'}</small>}
    </div>
  );
}
