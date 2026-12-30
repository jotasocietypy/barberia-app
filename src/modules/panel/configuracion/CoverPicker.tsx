'use client';

import type { ChangeEvent } from 'react';
import { BUILTIN_PHOTOS } from '@/core/constants';
import type { AdminSnapshot } from '@/core/types';
import { usePanelApi } from '@/modules/panel/PanelDataProvider';
import { uploadImages } from '../servicios/uploadImages';

interface CoverPickerProps {
  draft: AdminSnapshot;
  onEnabled: (on: boolean) => void;
  onPick: (index: number, photoId: string) => void;
}

/** Fotos subidas disponibles: las de los servicios y las ya usadas en la portada. */
function uploadedOptions(draft: AdminSnapshot): [string, string][] {
  const used = new Map<string, string>();
  draft.services.forEach((s) => s.photoIds.forEach((id) => { if (!id.startsWith('b:') && !used.has(id)) used.set(id, s.name); }));
  draft.config.coverPhotoIds.forEach((id) => { if (id && !id.startsWith('b:') && !used.has(id)) used.set(id, 'Foto subida'); });
  return [...used];
}

export function CoverPicker({ draft, onEnabled, onPick }: CoverPickerProps) {
  const api = usePanelApi();
  const { coverEnabled, coverPhotoIds } = draft.config;
  const uploaded = uploadedOptions(draft);

  const onUpload = async (e: ChangeEvent<HTMLInputElement>, i: number) => {
    const input = e.target;
    const files = Array.from(input.files ?? []);
    input.value = '';
    const ids = await uploadImages(api, files);
    if (ids.length) onPick(i, ids[0]);
  };

  return (
    <section className="card cvCard">
      <h3>Fotos de inicio</h3>
      <label className="chk">
        <input type="checkbox" id="cfCovOn" checked={coverEnabled} onChange={(e) => onEnabled(e.target.checked)} />
        Mostrar fotos en la portada
      </label>
      <div className={`covG${coverEnabled ? '' : ' off'}`} id="cfCov">
        {coverPhotoIds.map((id, i) => (
          <div className="cov" key={i} data-i={i}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={api.imageSrc(id) || api.imageSrc('b:corte')} alt={`Foto ${i + 1} de la portada`} />
            <select data-cv aria-label={`Foto ${i + 1} de la portada`} value={id} onChange={(e) => onPick(i, e.target.value)}>
              <optgroup label="Incluidas">
                {BUILTIN_PHOTOS.map(([k, n]) => (
                  <option key={k} value={`b:${k}`}>{n}</option>
                ))}
              </optgroup>
              {uploaded.length > 0 && (
                <optgroup label="Subidas por vos">
                  {uploaded.map(([pid, n], k) => (
                    <option key={pid} value={pid}>{n} · {k + 1}</option>
                  ))}
                </optgroup>
              )}
            </select>
            <label className="addPh">
              Subir otra
              <input type="file" accept="image/*" data-cu aria-label={`Subir foto ${i + 1} de la portada`} onChange={(e) => void onUpload(e, i)} />
            </label>
          </div>
        ))}
      </div>
      <p className="note">Elegí entre las fotos incluidas y las que subiste en Servicios, o subí una nueva.</p>
    </section>
  );
}
