'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { getApi, type PublicApi } from '@/data';
import { ApiError, type PublicSite } from '@/core/types';
import { ensureFontLink, setThemeVars } from '@/lib/theme';
import { NavGuardProvider } from './NavGuard';
import { BookingProvider } from '@/modules/booking/BookingProvider';
import { SiteGate } from './SiteGate';

/* ───── Acceso a la capa de datos ───── */

const ApiContext = createContext<PublicApi | null>(null);

/** Datos de las páginas del cliente (la base real). En el panel se usa `usePanelApi`. */
export function useApi(): PublicApi {
  const api = useContext(ApiContext);
  if (!api) throw new Error('useApi debe usarse dentro de <AppProviders>');
  return api;
}

/* ───── Datos públicos de la barbería (se cargan una vez y se aplican colores/letras) ───── */

/** Por qué no se pudieron cargar los datos: la dirección no existe, la barbería está suspendida, o falló la conexión. */
export type SiteProblem = 'not_found' | 'unavailable' | 'connection';

export interface SiteState {
  /** null mientras carga (o si hubo un problema). */
  site: PublicSite | null;
  problem: SiteProblem | null;
  /** Vuelve a pedir los datos públicos (por ejemplo tras guardar en el panel). */
  reload: () => Promise<void>;
}

/** Exportado solo para que el panel lo reemplace por sus datos (`PanelDataProvider`). */
export const SiteContext = createContext<SiteState>({ site: null, problem: null, reload: async () => {} });

export function useSite(): SiteState {
  return useContext(SiteContext);
}

const problemOf = (e: unknown): SiteProblem =>
  e instanceof ApiError ? (e.code === 'not_found' ? 'not_found' : 'unavailable') : 'connection';

function SiteProvider({ children }: { children: ReactNode }) {
  const api = useApi();
  const [site, setSite] = useState<PublicSite | null>(null);
  const [problem, setProblem] = useState<SiteProblem | null>(null);

  const reload = useCallback(async () => {
    try {
      setSite(await api.getSite());
      setProblem(null);
    } catch (e) {
      setProblem(problemOf(e));
    }
  }, [api]);

  useEffect(() => {
    let alive = true;
    api.getSite().then(
      (s) => alive && setSite(s),
      (e) => alive && setProblem(problemOf(e)),
    );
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

  const value = useMemo(() => ({ site, problem, reload }), [site, problem, reload]);
  return <SiteContext.Provider value={value}>{children}</SiteContext.Provider>;
}

/** `header` va aparte para que siga a la vista aunque `SiteGate` reemplace la página por un aviso. */
export function AppProviders({ header, children }: { header: ReactNode; children: ReactNode }) {
  const api = useMemo(() => getApi(), []);
  return (
    <ApiContext.Provider value={api}>
      <SiteProvider>
        <NavGuardProvider>
          <BookingProvider>
            {header}
            <SiteGate>{children}</SiteGate>
          </BookingProvider>
        </NavGuardProvider>
      </SiteProvider>
    </ApiContext.Provider>
  );
}
