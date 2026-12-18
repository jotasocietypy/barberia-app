import type { Business, ShopDayHours } from '@/core/types';
import { formatMinutes } from '@/lib/dates';
import { InstagramIcon, WhatsappIcon } from './icons';

interface FooterContentProps {
  business: Business;
  /** WhatsApp de la barbería (con código de país). */
  whatsapp: string;
  /** Horario de hoy. */
  today: ShopDayHours;
}

/** Contenido del pie de página (`.ftIn`). Se usa en las páginas públicas y en la vista previa de «Mi negocio». */
export function FooterContent({ business: B, whatsapp, today }: FooterContentProps) {
  const ig = (B.instagram || '').trim().replace(/^@+/, '');
  const num = String(whatsapp).replace(/\D/g, '');
  const info: [string, string][] = [];
  if (B.footerShowAddress && B.address.trim()) info.push(['Dirección', B.address.trim()]);
  if (B.footerShowToday) info.push(['Hoy', today.on ? `Abierto de ${formatMinutes(today.open)} a ${formatMinutes(today.close)}` : 'Cerrado']);
  const showIg = B.footerShowInstagram && !!ig;
  const showWa = B.footerShowWhatsapp && !!num;
  const extra = (B.footerText || '').trim();

  return (
    <div className="ftIn">
      <b className="ftN">{B.name.trim() || 'Barbería'}</b>
      {info.length > 0 && (
        <dl>
          {info.map(([a, b]) => (
            <div key={a}>
              <dt>{a}</dt>
              <dd>{b}</dd>
            </div>
          ))}
        </dl>
      )}
      {(showIg || showWa) && (
        <div className="ftSoc">
          {showIg && (
            <a className="soc sIg" href={`https://www.instagram.com/${encodeURIComponent(ig)}/`} target="_blank" rel="noopener" aria-label={`Instagram de ${B.name}: @${ig}`}>
              <InstagramIcon />
              <span>@{ig}</span>
            </a>
          )}
          {showWa && (
            <a className="soc sWa" href={`https://wa.me/${num}?text=${encodeURIComponent(`Hola ${B.name || ''}! Quería hacer una consulta.`)}`} target="_blank" rel="noopener" aria-label={`Escribir por WhatsApp a ${B.name}`}>
              <WhatsappIcon aria-hidden="true" />
              <span>WhatsApp</span>
            </a>
          )}
        </div>
      )}
      {extra && <p>{extra}</p>}
    </div>
  );
}

/** `<footer class="ft">` con los datos públicos cargados (null mientras carga). */
export function SiteFooter({ site }: { site: { business: Business; shopWhatsapp: string; weekHours: ShopDayHours[] } | null }) {
  if (!site) return <footer className="ft" />;
  return (
    <footer className="ft">
      <FooterContent business={site.business} whatsapp={site.shopWhatsapp} today={site.weekHours[new Date().getDay()]} />
    </footer>
  );
}
