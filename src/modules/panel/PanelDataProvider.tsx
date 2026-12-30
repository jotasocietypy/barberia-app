'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { PublicSite } from '@/core/types';
import type { ApiClient } from '@/data';
import { getPanelApi } from '@/data/panel';
import { SiteContext, type SiteState } from '@/modules/shared/AppProviders';

const PanelApiContext = createContext<ApiClient | null>(null);

export function usePanelApi(): ApiClient {
  const api = useContext(PanelApiContext);
  if (!api) throw new Error('usePanelApi debe usarse dentro de <PanelDataProvider>');
  return api;
}

/**
 * Datos de las pantallas del panel. Hoy son los de prueba, con sus propios servicios y barberos: por eso acá
 * adentro `useSite` también devuelve los de prueba y no los de la base (los ids no coinciden).
 * No toca los colores de la página, que son los de la barbería real.
 */
export function PanelDataProvider({ children }: { children: ReactNode }) {
  const api = useMemo(() => getPanelApi(), []);
  const [site, setSite] = useState<PublicSite | null>(null);
  const reload = useCallback(async () => setSite(await api.getSite()), [api]);
  useEffect(() => {
    let alive = true;
    api.getSite().then((s) => alive && setSite(s));
    return () => {
      alive = false;
    };
  }, [api]);
  const value = useMemo<SiteState>(() => ({ site, problem: null, reload }), [site, reload]);
  return (
    <PanelApiContext.Provider value={api}>
      <SiteContext.Provider value={value}>{children}</SiteContext.Provider>
    </PanelApiContext.Provider>
  );
}
