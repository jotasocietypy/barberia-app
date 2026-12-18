import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { AppProviders } from '@/modules/shared/AppProviders';
import { Header } from '@/modules/shared/Header';
import '@/styles/maqueta.css';
// Ajustes del panel sobre la maqueta (tarjetas parejas, calendario de la agenda).
import '@/modules/panel/panel.css';
// Entrada escalonada de la portada (activa). Para desescalar: quitar esta línea; stagger.css se conserva y la original sigue en maqueta.css.
import '@/modules/landing/stagger.css';

export const metadata: Metadata = {
  title: 'Turnos Barbería Filo',
  description: 'Reservá tu turno online: elegí servicios, barbero, día y horario.',
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1 };

// Fija el modo claro/oscuro antes de pintar, para que no parpadee.
const THEME_SCRIPT = `try{var t=JSON.parse(localStorage.getItem('filo.theme'));if(t!=='dark'&&t!=='light')t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';document.documentElement.dataset.mode=t}catch(e){}`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es" suppressHydrationWarning>
      <head>
        {/* La app tiene su propio modo día/noche: se le pide a Dark Reader que no la modifique (sus cambios en el HTML provocan avisos de hidratación). */}
        <meta name="darkreader-lock" />
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font -- fuentes globales del layout raíz; la configuración las cambia en vivo */}
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Oswald:wght@500;600;700&family=Inter:wght@400;500;600&display=swap"
        />
      </head>
      <body>
        <AppProviders>
          <Header />
          {children}
        </AppProviders>
      </body>
    </html>
  );
}
