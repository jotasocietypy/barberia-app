'use client';

import { useState } from 'react';
import type { Business } from '@/core/types';

const DEFAULT_WHATSAPP = '595981000000';

interface BusinessFormProps {
  business: Business;
  whatsapp: string;
  onBusiness: (apply: (b: Business) => void) => void;
  onWhatsapp: (digits: string) => void;
}

const clean = (v: string) => v.replace(/\D/g, '') || DEFAULT_WHATSAPP;

/** «Información pública»: datos del negocio y WhatsApp. */
export function BusinessForm({ business: B, whatsapp, onBusiness, onWhatsapp }: BusinessFormProps) {
  // Texto tal como lo escribe la persona (puede estar vacío aunque se guarde el número de ejemplo).
  const [typed, setTyped] = useState<string | null>(null);
  const text = typed !== null && clean(typed) === whatsapp ? typed : whatsapp;

  return (
    <section className="card">
      <h3>Información pública</h3>
      <div className="aBody" style={{ padding: 0 }}>
        <div>
          <label htmlFor="bzN">Nombre del negocio</label>
          <input id="bzN" data-z="n" value={B.name} onChange={(e) => { const v = e.target.value; onBusiness((b) => { b.name = v; }); }} />
        </div>
        <div>
          <label htmlFor="bzSl">Frase de presentación</label>
          <input id="bzSl" data-z="sl" value={B.tagline} onChange={(e) => { const v = e.target.value; onBusiness((b) => { b.tagline = v; }); }} />
        </div>
        <div>
          <label htmlFor="bzDir">Dirección</label>
          <input id="bzDir" data-z="dir" value={B.address} onChange={(e) => { const v = e.target.value; onBusiness((b) => { b.address = v; }); }} />
        </div>
        <div>
          <label htmlFor="bzIg">Instagram</label>
          <input id="bzIg" data-z="ig" placeholder="usuario, sin @" value={B.instagram} onChange={(e) => { const v = e.target.value.replace(/^@+/, ''); onBusiness((b) => { b.instagram = v; }); }} />
        </div>
        <div>
          <label htmlFor="fShop">WhatsApp del negocio (con código de país, sin espacios ni +)</label>
          <input
            id="fShop"
            inputMode="numeric"
            placeholder="595981123456"
            value={text}
            onChange={(e) => { setTyped(e.target.value); onWhatsapp(clean(e.target.value)); }}
          />
          <p className="note">Ahí llegan las reservas. El número cargado de fábrica es de ejemplo.</p>
        </div>
      </div>
    </section>
  );
}
