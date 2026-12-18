'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ApiError, type AdminSnapshot, type DateKey, type Modules, type MovementType } from '@/core/types';
import { useApi, useSite } from '@/modules/shared/AppProviders';
import { useNavGuard } from '@/modules/shared/NavGuard';

export type TabId = 'resumen' | 'agenda' | 'caja' | 'equipo' | 'servicios' | 'reportes' | 'negocio' | 'config';

export const TABS: { id: TabId; label: string; heading: string; needsCash?: boolean }[] = [
  { id: 'resumen', label: 'Resumen', heading: 'Resumen del día' },
  { id: 'agenda', label: 'Agenda', heading: 'Agenda' },
  { id: 'caja', label: 'Caja', heading: 'Caja', needsCash: true },
  { id: 'equipo', label: 'Equipo', heading: 'Equipo' },
  { id: 'servicios', label: 'Servicios', heading: 'Servicios' },
  { id: 'reportes', label: 'Reportes', heading: 'Reportes', needsCash: true },
  { id: 'negocio', label: 'Mi negocio', heading: 'Mi negocio' },
  { id: 'config', label: 'Configuración', heading: 'Configuración' },
];

/** Datos con los que se abre la ventana "Registrar movimiento". */
export interface MovementPreset {
  type?: MovementType;
  amount?: number | '';
  concept?: string;
  barberId?: string;
  appointmentId?: string | null;
  /** Día de la caja donde se registra. Por defecto: el de la pestaña Caja si está abierta, o hoy. */
  date?: DateKey;
}

interface PanelState {
  tab: TabId;
  setTab: (tab: TabId) => void;
  modules: Modules;

  /** Copia editable (null mientras carga). Equipo, Servicios, Mi negocio y Configuración trabajan sobre ella. */
  draft: AdminSnapshot | null;
  /** Lo último guardado (null mientras carga). */
  saved: AdminSnapshot | null;
  /** Edita la copia: `mutator` recibe un clon que puede modificar a mano. Marca cambios sin guardar. */
  edit: (mutator: (draft: AdminSnapshot) => void) => void;
  dirty: boolean;
  save: () => Promise<boolean>;
  discard: () => void;
  saveMessage: string;

  /** Texto de la línea bajo el título (la maqueta lo llama `pDate`). */
  subtitle: string;
  setSubtitle: (text: string) => void;

  /** Sube cuando algo cambia en turnos/caja: las pestañas lo usan como dependencia para volver a pedir datos. */
  refreshKey: number;
  bump: () => void;

  movementPreset: MovementPreset | null;
  /** Abre la ventana de movimiento de caja (desde Resumen, Agenda → cobrar, o Caja). */
  openMovement: (preset?: MovementPreset) => void;
  closeMovement: () => void;
}

const PanelContext = createContext<PanelState | null>(null);

export function usePanel(): PanelState {
  const ctx = useContext(PanelContext);
  if (!ctx) throw new Error('usePanel debe usarse dentro de <PanelProvider>');
  return ctx;
}

/** Fija el texto bajo el título mientras la pestaña está abierta. */
export function usePanelSubtitle(text: string): void {
  const { setSubtitle } = usePanel();
  useEffect(() => {
    setSubtitle(text);
  }, [text, setSubtitle]);
}

const TAB_KEY = 'filo.tab';
const DEFAULT_MODULES: Modules = { cash: true };
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

export function PanelProvider({ children }: { children: ReactNode }) {
  const api = useApi();
  const { reload } = useSite();
  const { setDirty: setGuardDirty } = useNavGuard();

  const [storedTab, setTabState] = useState<TabId>('resumen');
  const [saved, setSaved] = useState<AdminSnapshot | null>(null);
  const [draft, setDraft] = useState<AdminSnapshot | null>(null);
  const [dirty, setDirtyState] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [movementPreset, setMovementPreset] = useState<MovementPreset | null>(null);
  const okTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // Carga inicial: copia guardada + copia editable.
  useEffect(() => {
    let alive = true;
    api.getAdmin().then((s) => {
      if (!alive) return;
      setSaved(s);
      setDraft(clone(s));
    });
    return () => {
      alive = false;
    };
  }, [api]);

  // Pestaña recordada.
  useEffect(() => {
    try {
      const t = JSON.parse(localStorage.getItem(TAB_KEY) ?? 'null') as TabId | null;
      // Lectura de localStorage tras montar (no se puede en el render sin romper la hidratación).
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (t && TABS.some((x) => x.id === t)) setTabState(t);
    } catch {
      /* se queda en Resumen */
    }
  }, []);

  const modules = saved?.modules ?? DEFAULT_MODULES;

  // Si la pestaña recordada pertenece a un módulo que no está contratado, se muestra Resumen.
  const tab: TabId = TABS.find((x) => x.id === storedTab)?.needsCash && !modules.cash ? 'resumen' : storedTab;

  const setTab = useCallback((t: TabId) => {
    setTabState(t);
    try {
      localStorage.setItem(TAB_KEY, JSON.stringify(t));
    } catch {
      /* ignorar */
    }
  }, []);

  const markDirty = useCallback(
    (v: boolean) => {
      setDirtyState(v);
      setGuardDirty(v);
    },
    [setGuardDirty],
  );

  const edit = useCallback(
    (mutator: (d: AdminSnapshot) => void) => {
      setDraft((cur) => {
        if (!cur) return cur;
        const next = clone(cur);
        mutator(next);
        return next;
      });
      clearTimeout(okTimer.current);
      setSaveMessage('');
      markDirty(true);
    },
    [markDirty],
  );

  const save = useCallback(async () => {
    if (!draft) return false;
    try {
      await api.saveAdmin(draft);
    } catch (e) {
      setSaveMessage(
        e instanceof ApiError && e.code === 'storage_full'
          ? 'No se pudo guardar: este navegador no tiene lugar. Probá quitando alguna foto.'
          : 'No se pudo guardar. Probá de nuevo.',
      );
      return false;
    }
    setSaved(clone(draft));
    markDirty(false);
    await reload();
    setSaveMessage('Cambios guardados ✓');
    clearTimeout(okTimer.current);
    okTimer.current = setTimeout(() => setSaveMessage(''), 2200);
    return true;
  }, [api, draft, markDirty, reload]);

  const discard = useCallback(() => {
    setDraft(saved ? clone(saved) : null);
    clearTimeout(okTimer.current);
    setSaveMessage('');
    markDirty(false);
  }, [saved, markDirty]);

  // Al salir del panel se limpia el aviso; al recargar con cambios, el navegador pregunta.
  useEffect(() => () => setGuardDirty(false), [setGuardDirty]);
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);

  const bump = useCallback(() => setRefreshKey((k) => k + 1), []);
  const openMovement = useCallback((p?: MovementPreset) => setMovementPreset(p ?? {}), []);
  const closeMovement = useCallback(() => setMovementPreset(null), []);

  const value = useMemo<PanelState>(
    () => ({
      tab, setTab, modules, draft, saved, edit, dirty, save, discard, saveMessage,
      subtitle, setSubtitle, refreshKey, bump, movementPreset, openMovement, closeMovement,
    }),
    [tab, setTab, modules, draft, saved, edit, dirty, save, discard, saveMessage, subtitle, refreshKey, bump, movementPreset, openMovement, closeMovement],
  );

  return <PanelContext.Provider value={value}>{children}</PanelContext.Provider>;
}
