'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { getApi, type ApiClient } from '@/data';
import type { PublicSite } from '@/core/types';
import { ensureFontLink, setThemeVars } from '@/lib/theme';
import { NavGuardProvider } from './NavGuard';
import { BookingProvider } from '@/modules/booking/BookingProvider';

/* ───── Acceso a la capa de datos ───── */

const ApiContext = createContext<ApiClient | null>(null);

export function useApi(): ApiClient {
  const api = useContext(ApiContext);
  if (!api) throw new Error('useApi debe usarse dentro de <AppProviders>');
  return api;
}

/* ───── Datos públicos de la barbería (se cargan una vez y se aplican colores/letras) ───── */

interface SiteState {
  /** null mientras carga. */
  site: PublicSite | null;
  /** Vuelve a pedir los datos públicos (por ejemplo tras guardar en el panel). */
  reload: () => Promise<void>;
}

const SiteContext = createContext<SiteState>({ site: null, reload: async () => {} });

export function useSite(): SiteState {
  return useContext(SiteContext);
}

function SiteProvider({ children }: { children: ReactNode }) {
  const api = useApi();
  const [site, setSite] = useState<PublicSite | null>(null);

  const reload = useCallback(async () => {
    setSite(await api.getSite());
  }, [api]);

  useEffect(() => {
    let alive = true;
    api.getSite().then((s) => alive && setSite(s));
    return () => {
      alive = false;
    };
  }, [api]);

  // Colores, tipografías y modo de la pantalla de bienvenida guardados.
  useEffect(() => {
    if (!site) return;
    ensureFontLink('fCfg', setThemeVars(document.documentElement.style, site.config));
    document.body.classList.toggle('lday', site.config.landingMode === 'light');
  }, [site]);

  const value = useMemo(() => ({ site, reload }), [site, reload]);
  return <SiteContext.Provider value={value}>{children}</SiteContext.Provider>;
}

export function AppProviders({ children }: { children: ReactNode }) {
  const api = useMemo(() => getApi(), []);
  return (
    <ApiContext.Provider value={api}>
      <SiteProvider>
        <NavGuardProvider>
          <BookingProvider>{children}</BookingProvider>
        </NavGuardProvider>
      </SiteProvider>
    </ApiContext.Provider>
  );
}
