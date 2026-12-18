'use client';

import { useEffect, useRef, useState } from 'react';
import { DURATIONS } from '@/core/constants';
import type { Category, Service } from '@/core/types';
import { Modal } from '@/modules/shared/Modal';
import { NO_CATEGORY } from './CategoryGroup';
import { PhotoStrip } from './PhotoStrip';

interface NewServiceModalProps {
  open: boolean;
  /** Categoría preseleccionada: id, NO_CATEGORY ('_') o '' para ninguna. */
  presetCategory: string;
  categories: Category[];
  onClose: () => void;
  onAdd: (service: Service) => void;
}

export function NewServiceModal({ open, presetCategory, categories, onClose, onAdd }: NewServiceModalProps) {
  return (
    <Modal open={open} onClose={onClose} id="mSvc" labelledBy="nsT">
      <Form presetCategory={presetCategory} categories={categories} onClose={onClose} onAdd={onAdd} />
    </Modal>
  );
}

function Form({ presetCategory, categories, onClose, onAdd }: Omit<NewServiceModalProps, 'open'>) {
  const valid = presetCategory === NO_CATEGORY || categories.some((c) => c.id === presetCategory);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState(valid ? presetCategory : '');
  const [minutes, setMinutes] = useState(30);
  const [price, setPrice] = useState('');
  const [active, setActive] = useState(true);
  const [photos, setPhotos] = useState<string[]>([]);
  const [errName, setErrName] = useState('');
  const [errCat, setErrCat] = useState('');
  const [errPrice, setErrPrice] = useState('');
  const nameRef = useRef<HTMLInputElement>(null);
  const catRef = useRef<HTMLSelectElement>(null);
  const priceRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    nameRef.current?.focus();
  }, []);

  const submit = () => {
    const n = name.trim();
    const pv = price.trim();
    const p = Math.round(+pv);
    const priceOk = pv !== '' && p >= 0;
    setErrName(n ? '' : 'Poné el nombre del servicio');
    setErrCat(category ? '' : 'Elegí una categoría, o «Sin categoría»');
    setErrPrice(priceOk ? '' : 'Poné el precio');
    if (!n) return nameRef.current?.focus();
    if (!category) return catRef.current?.focus();
    if (!priceOk) return priceRef.current?.focus();
    onAdd({
      id: 'sv' + Date.now(),
      name: n,
      description: description.trim(),
      minutes,
      price: p,
      categoryId: category === NO_CATEGORY ? '' : category,
      photoIds: photos.slice(),
      active,
    });
  };

  return (
    <div className="ticket aForm">
      <div className="top">
        <h3 id="nsT">Nuevo servicio</h3>
        <div>Completá los datos y elegí en qué categoría va</div>
      </div>
      <div className="aBody">
        <div>
          <label htmlFor="nsN">Nombre</label>
          <input id="nsN" ref={nameRef} autoComplete="off" placeholder="Ej.: Corte + lavado" value={name} onChange={(e) => { setName(e.target.value); setErrName(''); }} />
          <div className="err" id="ensN">{errName}</div>
        </div>
        <div>
          <label htmlFor="nsD">
            Descripción <span className="note">(opcional)</span>
          </label>
          <input id="nsD" autoComplete="off" placeholder="Ej.: Con lavado y peinado" value={description} onChange={(e) => setDescription(e.target.value)} />
        </div>
        <div>
          <label htmlFor="nsC">Categoría</label>
          <select id="nsC" ref={catRef} value={category} onChange={(e) => { setCategory(e.target.value); setErrCat(''); }}>
            <option value="" disabled>Elegí una categoría…</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
            <option value={NO_CATEGORY}>Sin categoría</option>
          </select>
          <div className="err" id="ensC">{errCat}</div>
        </div>
        <div className="row2">
          <div>
            <label htmlFor="nsM">Duración</label>
            <select id="nsM" value={minutes} onChange={(e) => setMinutes(+e.target.value)}>
              {DURATIONS.map((m) => (
                <option key={m} value={m}>{m} min</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="nsP">Precio (Gs.)</label>
            <input id="nsP" ref={priceRef} type="number" inputMode="numeric" min={0} step={5000} placeholder="Ej.: 50000" value={price} onChange={(e) => { setPrice(e.target.value); setErrPrice(''); }} />
            <div className="err" id="ensP">{errPrice}</div>
          </div>
        </div>
        <div>
          <label>
            Fotos <span className="note">(opcional)</span>
          </label>
          <PhotoStrip
            photoIds={photos}
            altFor={(i) => `Foto ${i + 1}`}
            onAdd={(ids) => setPhotos((cur) => [...cur, ...ids])}
            onRemove={(i) => setPhotos((cur) => cur.filter((_, k) => k !== i))}
          />
        </div>
        <label className="chk">
          <input type="checkbox" id="nsOn" checked={active} onChange={(e) => setActive(e.target.checked)} />
          Activo: se ofrece a los clientes
        </label>
      </div>
      <div className="act">
        <button className="btn" id="nsOk" type="button" onClick={submit}>Agregar servicio</button>
        <button className="btn ghost" id="nsX" type="button" onClick={onClose}>Cancelar</button>
      </div>
    </div>
  );
}
