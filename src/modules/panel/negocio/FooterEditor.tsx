'use client';

import type { Business, ShopDayHours } from '@/core/types';
import { FooterContent } from '@/modules/shared/SiteFooter';

interface FooterEditorProps {
  business: Business;
  whatsapp: string;
  today: ShopDayHours;
  onBusiness: (apply: (b: Business) => void) => void;
}

type Flag = 'footerShowAddress' | 'footerShowToday' | 'footerShowInstagram' | 'footerShowWhatsapp';
const FLAGS: [string, Flag, string][] = [
  ['fDir', 'footerShowAddress', 'Dirección'],
  ['fHoy', 'footerShowToday', 'Horario de hoy'],
  ['fIg', 'footerShowInstagram', 'Instagram'],
  ['fWa', 'footerShowWhatsapp', 'WhatsApp'],
];

/** Casillas, texto adicional y vista previa en vivo del pie de página. */
export function FooterEditor({ business: B, whatsapp, today, onBusiness }: FooterEditorProps) {
  return (
    <section className="card">
      <h3>Pie de página</h3>
      <p className="note" style={{ marginTop: 0 }}>
        Lo que se ve al final de la página de reservas. La dirección, el Instagram y el WhatsApp se cargan en «Información pública»; el horario sale de los días y horarios del equipo.
      </p>
      <div className="ftChk">
        {FLAGS.map(([z, key, label]) => (
          <label className="chk" key={key}>
            <input type="checkbox" data-zc={z} checked={B[key]} onChange={(e) => { const v = e.target.checked; onBusiness((b) => { b[key] = v; }); }} />
            {label}
          </label>
        ))}
      </div>
      <div>
        <label htmlFor="bzFx">Texto adicional</label>
        <input id="bzFx" data-z="fx" placeholder="Ej.: Aceptamos efectivo, tarjeta y transferencia" value={B.footerText} onChange={(e) => { const v = e.target.value; onBusiness((b) => { b.footerText = v; }); }} />
      </div>
      <p className="note">Vista previa</p>
      <div className="ftPrev" id="ftP">
        <div className="ft">
          <FooterContent business={B} whatsapp={whatsapp} today={today} />
        </div>
      </div>
    </section>
  );
}
