'use client';

import type { MouseEvent } from 'react';
import type { Category, Service } from '@/core/types';
import { ChevronDownIcon, TrashIcon } from '@/modules/shared/icons';
import { ServiceRow } from './ServiceRow';

/** Clave del grupo "Sin categoría". */
export const NO_CATEGORY = '_';

interface CategoryGroupProps {
  /** null = grupo "Sin categoría". */
  category: Category | null;
  services: Service[];
  allCategories: Category[];
  open: boolean;
  armedServiceId: string | null;
  armedCategoryId: string | null;
  newServiceId: string | null;
  onToggle: () => void;
  onRename: (name: string) => void;
  onNameBlur: () => void;
  onDeleteCategory: () => void;
  onAddService: () => void;
  onPatchService: (id: string, apply: (s: Service) => void) => void;
  onServiceCategory: (id: string, categoryId: string) => void;
  onDeleteService: (id: string) => void;
}

const HEADER = ['Servicio', 'Descripción', 'Categoría', 'Duración', 'Precio', 'Estado', ''];

function countText(list: Service[]): string {
  const n = list.length;
  const off = list.filter((s) => !s.active).length;
  return n + (n === 1 ? ' servicio' : ' servicios') + (off ? ` · ${off}${off === 1 ? ' inactivo' : ' inactivos'}` : '');
}

/** Categoría plegable (acordeón) con sus servicios. */
export function CategoryGroup(p: CategoryGroupProps) {
  const { category: c, services: list, open } = p;
  const key = c ? c.id : NO_CATEGORY;
  const name = c ? c.name : 'Sin categoría';

  const onHeaderClick = (e: MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('input,[data-cdel]')) return;
    p.onToggle();
  };

  return (
    <div className={`svG${open ? ' open' : ''}`} data-g={key} data-c={c ? c.id : undefined}>
      <div className="svGH" data-tg onClick={onHeaderClick}>
        {c ? (
          <>
            <input data-cf="n" value={c.name} aria-label="Nombre de la categoría" onChange={(e) => p.onRename(e.target.value)} onBlur={p.onNameBlur} />
            <span className="note">{countText(list)}</span>
            <button type="button" className={`ib${p.armedCategoryId === c.id ? ' arm' : ''}`} data-cdel title="Eliminar categoría" aria-label="Eliminar categoría" onClick={p.onDeleteCategory}>
              {p.armedCategoryId === c.id ? '¿Eliminar?' : <TrashIcon />}
            </button>
          </>
        ) : (
          <>
            <b>Sin categoría</b>
            <span className="note">{countText(list)} · se muestran sueltos</span>
          </>
        )}
        <button type="button" className="svTg" aria-expanded={open} aria-label={`Mostrar u ocultar los servicios de ${name}`}>
          <span aria-hidden="true">
            <ChevronDownIcon />
          </span>
        </button>
      </div>
      <div className="accB">
        <div className="accI">
          <div className="svGB">
            {list.length ? (
              <>
                <div className="svR hd">
                  {HEADER.map((h, i) => (
                    <span key={i}>{h}</span>
                  ))}
                </div>
                {list.map((s) => (
                  <ServiceRow
                    key={s.id}
                    service={s}
                    categories={p.allCategories}
                    armed={p.armedServiceId === s.id}
                    isNew={p.newServiceId === s.id}
                    onPatch={(apply) => p.onPatchService(s.id, apply)}
                    onCategoryChange={(cid) => p.onServiceCategory(s.id, cid)}
                    onDelete={() => p.onDeleteService(s.id)}
                  />
                ))}
              </>
            ) : (
              <p className="note">{c ? 'Todavía no hay servicios en esta categoría.' : 'Todos los servicios tienen categoría.'}</p>
            )}
            <button type="button" className="addIn" data-addin={key} onClick={p.onAddService}>
              + Agregar servicio{c ? ' a ' + c.name : ' sin categoría'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
