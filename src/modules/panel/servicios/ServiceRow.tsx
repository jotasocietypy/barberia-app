'use client';

import { DURATIONS } from '@/core/constants';
import type { Category, Service } from '@/core/types';
import { TrashIcon } from '@/modules/shared/icons';
import { PhotoStrip } from './PhotoStrip';

interface ServiceRowProps {
  service: Service;
  categories: Category[];
  armed: boolean;
  isNew: boolean;
  onPatch: (apply: (s: Service) => void) => void;
  onCategoryChange: (categoryId: string) => void;
  onDelete: () => void;
}

/** Fila editable de un servicio (`.svR`). */
export function ServiceRow({ service: s, categories, armed, isNew, onPatch, onCategoryChange, onDelete }: ServiceRowProps) {
  const durations = DURATIONS.includes(s.minutes) ? DURATIONS : [...DURATIONS, s.minutes].sort((a, b) => a - b);
  return (
    <div className={`svR${s.active ? '' : ' off'}${isNew ? ' new' : ''}`} data-s={s.id}>
      <input
        data-f="n"
        value={s.name}
        aria-label="Nombre del servicio"
        onChange={(e) => onPatch((x) => { x.name = e.target.value; })}
        onBlur={() => { if (!s.name.trim()) onPatch((x) => { x.name = 'Servicio sin nombre'; }); }}
      />
      <input data-f="d" value={s.description} aria-label="Descripción" placeholder="Descripción" onChange={(e) => onPatch((x) => { x.description = e.target.value; })} />
      <select data-f="cat" aria-label="Categoría" value={s.categoryId} onChange={(e) => onCategoryChange(e.target.value)}>
        <option value="">Sin categoría</option>
        {categories.map((c) => (
          <option key={c.id} value={c.id}>{c.name}</option>
        ))}
      </select>
      <select data-f="min" aria-label="Duración" value={s.minutes} onChange={(e) => { const v = Math.max(0, Math.round(+e.target.value || 0)); onPatch((x) => { x.minutes = v; }); }}>
        {durations.map((m) => (
          <option key={m} value={m}>{m} min</option>
        ))}
      </select>
      <input
        data-f="p"
        type="number"
        min={0}
        step={5000}
        value={s.price}
        aria-label="Precio"
        onChange={(e) => { const v = Math.max(0, Math.round(+e.target.value || 0)); onPatch((x) => { x.price = v; }); }}
      />
      <label className="chk">
        <input data-f="on" type="checkbox" checked={s.active} onChange={(e) => { const v = e.target.checked; onPatch((x) => { x.active = v; }); }} />
        Activo
      </label>
      <button type="button" className={`ib${armed ? ' arm' : ''}`} data-sdel title="Eliminar servicio" aria-label={`Eliminar ${s.name}`} onClick={onDelete}>
        {armed ? '¿Eliminar?' : <TrashIcon />}
      </button>
      <PhotoStrip
        photoIds={s.photoIds}
        altFor={(i) => `Foto ${i + 1} de ${s.name}`}
        uploadLabel={`Agregar fotos a ${s.name}`}
        showCount
        onAdd={(ids) => onPatch((x) => { x.photoIds.push(...ids); })}
        onRemove={(i) => onPatch((x) => { x.photoIds.splice(i, 1); })}
      />
    </div>
  );
}
