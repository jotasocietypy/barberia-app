'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ApiError, type AdminSnapshot, type DateKey, type Modules, type MovementType, type PanelAccess, type Permission } from '@/core/types';
import { useSite } from '@/modules/shared/AppProviders';
import { usePanelApi } from '@/modules/panel/PanelDataProvider';
import { useNavGuard } from '@/modules/shared/NavGuard';

export type TabId = 'resumen' | 'agenda' | 'caja' | 'equipo' | 'servicios' | 'reportes' | 'negocio' | 'config' | 'cuenta';

export interface TabDef {
  id: TabId;
  label: string;
  heading: string;
  needsCash?: boolean;
  /** Se muestra si la cuenta tiene alguno de estos permisos (los da la base según el rol). Vacío = todos. */
  perms: Permission[];
}

export const TABS: TabDef[] = [
  { id: 'resumen', label: 'Resumen', heading: 'Resumen del día', perms: ['agenda.view_all'] },
  { id: 'agenda', label: 'Agenda', heading: 'Agenda', perms: ['agenda.view_all', 'agenda.view_own'] },
  { id: 'caja', label: 'Caja', heading: 'Caja', needsCash: true, perms: ['cash.view_all'] },
  { id: 'equipo', label: 'Equipo', heading: 'Equipo', perms: ['team.manage'] },
  { id: 'servicios', label: 'Servicios', heading: 'Servicios', perms: ['catalog.manage'] },
  { id: 'reportes', label: 'Reportes', heading: 'Reportes', needsCash: true, perms: ['reports.view'] },
  { id: 'negocio', label: 'Mi negocio', heading: 'Mi negocio', perms: ['business.manage'] },
  { id: 'config', label: 'Configuración', heading: 'Configuración', perms: ['business.manage'] },
  { id: 'cuenta', label: 'Mi cuenta', heading: 'Mi cuenta', perms: [] },
];

/** Pestañas donde se edita (en modo soporte de solo lectura se ven, pero bloqueadas). */
export const EDIT_TABS: TabId[] = ['equipo', 'servicios', 'negocio', 'config'];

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
  /** Cuenta que ingresó: rol y permisos (sin token). */
  access: PanelAccess;
  /** ¿La cuenta tiene este permiso? Solo para mostrar u ocultar: la base controla de verdad. */
  can: (perm: Permission) => boolean;
  /** Pestañas que le corresponden a la cuenta (vacío si la barbería está suspendida). */
  visibleTabs: TabDef[];
  /**
   * Solo ve lo propio (barbero): id de su barbero en los datos del panel, o null si no se encontró.
   * `undefined` = ve a todo el equipo.
   */
  ownBarberId: string | null | undefined;
  /** Modo soporte sin la edición activada: se ve todo, no se cambia nada. */
  readOnly: boolean;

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

export function PanelProvider({ access, children }: { access: PanelAccess; children: ReactNode }) {
  const api = usePanelApi();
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
  const readOnly = access.isSupport && !access.supportEditUntil;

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

  const can = useCallback((perm: Permission) => access.permissions.includes(perm), [access]);
  const visibleTabs = useMemo(
    () =>
      // Suspendida: solo "Mi cuenta" no alcanza para trabajar, así que no se muestra ninguna (el panel lo avisa).
      !access.tenantUsable && !access.isSupport
        ? []
        : TABS.filter(
            (t) =>
              (!t.needsCash || modules.cash) &&
              // El soporte ve todas las pestañas (en solo lectura); el resto, según sus permisos.
              (access.isSupport || t.perms.length === 0 || t.perms.some((p) => access.permissions.includes(p))),
          ),
    [access, modules.cash],
  );

  // Si la pestaña recordada no le corresponde (módulo no contratado o rol sin permiso), se abre la primera que sí.
  const tab: TabId = visibleTabs.some((x) => x.id === storedTab) ? storedTab : (visibleTabs[0]?.id ?? 'resumen');

  // Puente hasta el paso 5: las pantallas todavía leen datos de prueba (con sus propios ids), así que el
  // barbero de la cuenta se busca por nombre. Con la base real se usa `access.barberId` directamente.
  const ownBarberId = useMemo(() => {
    if (access.permissions.includes('agenda.view_all')) return undefined;
    const name = access.barberName?.trim().toLowerCase();
    if (!name) return null;
    return saved?.team.find((b) => b.name.trim().toLowerCase() === name)?.id ?? null;
  }, [access, saved]);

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
      if (readOnly) return; // modo soporte de solo lectura: no se edita nada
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
    [markDirty, readOnly],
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
      access, can, visibleTabs, ownBarberId, readOnly,
      tab, setTab, modules, draft, saved, edit, dirty, save, discard, saveMessage,
      subtitle, setSubtitle, refreshKey, bump, movementPreset, openMovement, closeMovement,
    }),
    [access, can, visibleTabs, ownBarberId, readOnly, tab, setTab, modules, draft, saved, edit, dirty, save, discard, saveMessage, subtitle, refreshKey, bump, movementPreset, openMovement, closeMovement],
  );

  return <PanelContext.Provider value={value}>{children}</PanelContext.Provider>;
}
