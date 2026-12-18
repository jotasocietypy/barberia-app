'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Service } from '@/core/types';
import { usePanel, usePanelSubtitle } from '../PanelProvider';
import { CategoryGroup, NO_CATEGORY } from './CategoryGroup';
import { NewServiceModal } from './NewServiceModal';

const ARM_MS = 3000;

export function ServiciosPane() {
  const { draft, edit } = usePanel();
  const [open, setOpen] = useState<Set<string>>(() => new Set());
  const [armedService, setArmedService] = useState<string | null>(null);
  const [armedCategory, setArmedCategory] = useState<string | null>(null);
  const [modal, setModal] = useState<{ preset: string } | null>(null);
  const [newId, setNewId] = useState<string | null>(null);
  const serviceTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const categoryTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const scrollTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const focusCategory = useRef<string | null>(null);

  usePanelSubtitle('Categorías, precios, duración, fotos y qué se ofrece online');

  useEffect(
    () => () => {
      clearTimeout(serviceTimer.current);
      clearTimeout(categoryTimer.current);
      clearTimeout(scrollTimer.current);
    },
    [],
  );

  const catCount = draft?.categories.length ?? 0;
  useEffect(() => {
    const id = focusCategory.current;
    if (!id) return;
    const input = document.querySelector<HTMLInputElement>(`[data-c="${id}"] input`);
    if (!input) return;
    focusCategory.current = null;
    input.focus();
    input.select();
    input.scrollIntoView({ block: 'center' });
  }, [catCount]);

  const openGroup = useCallback((key: string) => setOpen((cur) => new Set(cur).add(key)), []);

  if (!draft) return <p className="note">Cargando…</p>;

  const live = draft.services;
  const catOk = (s: Service) => !!s.categoryId && draft.categories.some((c) => c.id === s.categoryId);

  const toggle = (key: string) =>
    setOpen((cur) => {
      const next = new Set(cur);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const patchService = (id: string, apply: (s: Service) => void) =>
    edit((d) => {
      const s = d.services.find((x) => x.id === id);
      if (s) apply(s);
    });

  const deleteService = (id: string) => {
    clearTimeout(serviceTimer.current);
    if (armedService === id) {
      setArmedService(null);
      edit((d) => { d.services = d.services.filter((s) => s.id !== id); });
    } else {
      setArmedService(id);
      serviceTimer.current = setTimeout(() => setArmedService(null), ARM_MS);
    }
  };

  const deleteCategory = (id: string) => {
    clearTimeout(categoryTimer.current);
    if (armedCategory === id) {
      setArmedCategory(null);
      edit((d) => {
        d.categories = d.categories.filter((c) => c.id !== id);
        d.services.forEach((s) => { if (s.categoryId === id) s.categoryId = ''; });
      });
    } else {
      setArmedCategory(id);
      categoryTimer.current = setTimeout(() => setArmedCategory(null), ARM_MS);
    }
  };

  const addCategory = () => {
    const id = 'c' + Date.now();
    edit((d) => { d.categories.push({ id, name: 'Nueva categoría' }); });
    openGroup(id);
    focusCategory.current = id;
  };

  const addService = (sv: Service) => {
    edit((d) => { d.services.push(sv); });
    openGroup(sv.categoryId || NO_CATEGORY);
    setModal(null);
    setNewId(sv.id);
    clearTimeout(scrollTimer.current);
    scrollTimer.current = setTimeout(() => {
      const row = document.querySelector(`[data-s="${sv.id}"]`);
      row?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }, 320);
  };

  const renderGroup = (c: { id: string; name: string } | null, list: Service[]) => {
    const key = c ? c.id : NO_CATEGORY;
    return (
      <CategoryGroup
        key={key}
        category={c}
        services={list}
        allCategories={draft.categories}
        open={open.has(key)}
        armedServiceId={armedService}
        armedCategoryId={armedCategory}
        newServiceId={newId}
        onToggle={() => toggle(key)}
        onRename={(name) => edit((d) => { const x = d.categories.find((k) => k.id === key); if (x) x.name = name; })}
        onNameBlur={() => { if (c && !c.name.trim()) edit((d) => { const x = d.categories.find((k) => k.id === key); if (x) x.name = 'Categoría sin nombre'; }); }}
        onDeleteCategory={() => deleteCategory(key)}
        onAddService={() => setModal({ preset: key })}
        onPatchService={patchService}
        onServiceCategory={(id, categoryId) => {
          patchService(id, (s) => { s.categoryId = categoryId; });
          openGroup(categoryId || NO_CATEGORY);
        }}
        onDeleteService={deleteService}
      />
    );
  };

  return (
    <>
      <div className="pTop" style={{ gap: 8, flexWrap: 'wrap' }}>
        <button className="btn ghost" data-act="addC" type="button" onClick={addCategory}>+ Agregar categoría</button>
        <button className="btn" data-act="addS" type="button" onClick={() => setModal({ preset: '' })}>+ Agregar servicio</button>
      </div>
      <div className="svT" id="svT">
        {draft.categories.map((c) => renderGroup(c, live.filter((s) => s.categoryId === c.id)))}
        {renderGroup(null, live.filter((s) => !catOk(s)))}
      </div>
      <p className="note">Los servicios de una categoría se muestran juntos en un desplegable; los que no tienen categoría aparecen sueltos. Los inactivos no se ofrecen a los clientes. Nada cambia en la página de reservas hasta que tocás Guardar.</p>
      <NewServiceModal
        open={modal !== null}
        presetCategory={modal?.preset ?? ''}
        categories={draft.categories}
        onClose={() => setModal(null)}
        onAdd={addService}
      />
    </>
  );
}
