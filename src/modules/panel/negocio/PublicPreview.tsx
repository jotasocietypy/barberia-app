import { DAY_NAMES } from '@/core/constants';
import type { Business, ShopDayHours } from '@/core/types';
import { formatMinutes } from '@/lib/dates';
import { WEEK_ORDER } from '../equipo/hoursSummary';

interface PublicPreviewProps {
  business: Business;
  whatsapp: string;
  /** Horarios semanales ya guardados (7 elementos, por `getDay()`). */
  weekHours: ShopDayHours[];
}

/** «Así lo ven tus clientes». */
export function PublicPreview({ business: B, whatsapp, weekHours }: PublicPreviewProps) {
  const row = (a: string, b: string) => (
    <>
      <dt>{a}</dt>
      <dd>{b}</dd>
    </>
  );
  return (
    <section className="card pub">
      <h3>Así lo ven tus clientes</h3>
      <div id="bzP">
        <div className="pubN">{B.name || '—'}</div>
        <p>{B.tagline}</p>
        <dl className="tkL">
          {row('Dirección', B.address || '—')}
          {row('WhatsApp', '+' + whatsapp)}
          {row('Instagram', B.instagram ? '@' + B.instagram : '—')}
          <dt className="hd">Horarios (según los barberos)</dt>
          {WEEK_ORDER.map((d) => {
            const x = weekHours[d];
            return <FragmentRow key={d} label={DAY_NAMES[d]} text={x && x.on ? `${formatMinutes(x.open)} a ${formatMinutes(x.close)}` : 'Cerrado'} />;
          })}
        </dl>
      </div>
    </section>
  );
}

function FragmentRow({ label, text }: { label: string; text: string }) {
  return (
    <>
      <dt>{label}</dt>
      <dd>{text}</dd>
    </>
  );
}
