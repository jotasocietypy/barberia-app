'use client';

import type { Category, Service } from '@/core/types';
import { money } from '@/lib/format';
import { ChevronDownIcon } from '@/modules/shared/icons';

interface ServicePickerProps {
  categories: Category[];
  services: Service[];
  selectedIds: string[];
  /** null = ninguno tocado todavía: se abren los que tienen algo elegido, o el primero. */
  openCategories: string[] | null;
  onToggleService: (id: string) => void;
  onOpenCategories: (ids: string[]) => void;
}

function ServiceOption({ service, selected, onToggle }: { service: Service; selected: boolean; onToggle: (id: string) => void }) {
  return (
    <button type="button" className={`opt svc${selected ? ' sel' : ''}`} data-s={service.id} aria-pressed={selected} onClick={() => onToggle(service.id)}>
      <span>
        <b>{service.name}</b>
        <small>
          {service.description}
          {service.description ? ' · ' : ''}
          {service.minutes} min
        </small>
      </span>
      <span className="price">{money(service.price)}</span>
    </button>
  );
}

/** Servicios agrupados en desplegables por categoría, más los que van sueltos. */
export function ServicePicker({ categories, services, selectedIds, openCategories, onToggleService, onOpenCategories }: ServicePickerProps) {
  const byCategory = (id: string) => services.filter((s) => s.categoryId === id);
  const filled = categories.filter((c) => byCategory(c.id).length > 0);
  const loose = services.filter((s) => !s.categoryId || !categories.some((c) => c.id === s.categoryId));

  const defaultOpen = (): string[] => {
    const withSelection = filled.filter((c) => byCategory(c.id).some((s) => selectedIds.includes(s.id)));
    return (withSelection.length ? withSelection : filled.slice(0, 1)).map((c) => c.id);
  };
  const open = new Set(openCategories ?? defaultOpen());

  const toggleCategory = (id: string) => {
    const next = new Set(open);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onOpenCategories([...next]);
  };

  return (
    <div className="accs" id="svcs">
      {filled.map((c) => {
        const list = byCategory(c.id);
        const chosen = list.filter((s) => selectedIds.includes(s.id)).length;
        const isOpen = open.has(c.id);
        return (
          <div key={c.id} className={`acc${isOpen ? ' open' : ''}${chosen ? ' has' : ''}`}>
            <button className="accH" type="button" data-acc={c.id} aria-expanded={isOpen} onClick={() => toggleCategory(c.id)}>
              <span>
                <b>{c.name}</b>
                <small>
                  {list.length} {list.length === 1 ? 'servicio' : 'servicios'} · desde {money(Math.min(...list.map((s) => s.price)))}
                </small>
              </span>
              {chosen > 0 && (
                <span className="accN">
                  {chosen} {chosen === 1 ? 'elegido' : 'elegidos'}
                </span>
              )}
              <span className="chev" aria-hidden="true">
                <ChevronDownIcon />
              </span>
            </button>
            <div className="accB">
              <div className="accI">
                <div className="accC">
                  {list.map((s) => (
                    <ServiceOption key={s.id} service={s} selected={selectedIds.includes(s.id)} onToggle={onToggleService} />
                  ))}
                </div>
              </div>
            </div>
          </div>
        );
      })}
      {loose.length > 0 && (
        <div className="loose">
          {loose.map((s) => (
            <ServiceOption key={s.id} service={s} selected={selectedIds.includes(s.id)} onToggle={onToggleService} />
          ))}
        </div>
      )}
    </div>
  );
}
