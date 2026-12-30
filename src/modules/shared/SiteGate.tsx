'use client';

import type { ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { useSite, type SiteProblem } from './AppProviders';

const TEXT: Record<SiteProblem, { title: string; text: string }> = {
  not_found: { title: 'No encontramos esta barbería', text: 'Revisá que la dirección esté bien escrita.' },
  unavailable: { title: 'Página no disponible', text: 'Las reservas online de esta barbería no están disponibles en este momento.' },
  connection: { title: 'Problema de conexión', text: 'No pudimos cargar la página. Revisá tu conexión y probá de nuevo.' },
};

/** Si no hay datos de la barbería, las páginas públicas muestran por qué. El ingreso y el panel siguen accesibles. */
export function SiteGate({ children }: { children: ReactNode }) {
  const { site, problem, reload } = useSite();
  const pathname = usePathname();
  if (site || !problem || /^\/(panel|ingresar|cuenta)(\/|$)/.test(pathname)) return children;
  const { title, text } = TEXT[problem];
  return (
    <section>
      <div className="hero">
        <h1>{title}</h1>
        <p role="alert">{text}</p>
      </div>
      {problem === 'connection' && (
        <main>
          <button className="btn" type="button" onClick={() => void reload()}>
            Reintentar
          </button>
        </main>
      )}
    </section>
  );
}
