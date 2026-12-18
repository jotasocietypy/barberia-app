'use client';

import Link from 'next/link';
import { createContext, useCallback, useContext, useMemo, useState, type ComponentProps, type MouseEvent } from 'react';

/**
 * Aviso de "cambios sin guardar" del panel. Las pantallas con cambios pendientes llaman a `setDirty(true)`;
 * los enlaces del encabezado (`GuardedLink`) frenan la navegación y dejan el destino en `pendingHref`,
 * para que el panel muestre su ventana "Cambios sin guardar".
 */
interface NavGuardState {
  dirty: boolean;
  setDirty: (dirty: boolean) => void;
  /** Destino que se intentó abrir con cambios pendientes (o null). */
  pendingHref: string | null;
  setPendingHref: (href: string | null) => void;
}

const NavGuardContext = createContext<NavGuardState | null>(null);

export function NavGuardProvider({ children }: { children: React.ReactNode }) {
  const [dirty, setDirtyState] = useState(false);
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  const setDirty = useCallback((v: boolean) => setDirtyState(v), []);
  const value = useMemo(() => ({ dirty, setDirty, pendingHref, setPendingHref }), [dirty, setDirty, pendingHref]);
  return <NavGuardContext.Provider value={value}>{children}</NavGuardContext.Provider>;
}

export function useNavGuard(): NavGuardState {
  const ctx = useContext(NavGuardContext);
  if (!ctx) throw new Error('useNavGuard debe usarse dentro de <AppProviders>');
  return ctx;
}

/** `next/link` que respeta el aviso de cambios sin guardar. */
export function GuardedLink({ href, onClick, ...rest }: ComponentProps<typeof Link>) {
  const guard = useNavGuard();
  return (
    <Link
      href={href}
      onClick={(e: MouseEvent<HTMLAnchorElement>) => {
        onClick?.(e);
        if (e.defaultPrevented) return;
        if (guard.dirty) {
          e.preventDefault();
          guard.setPendingHref(typeof href === 'string' ? href : (href.pathname ?? '/'));
        }
      }}
      {...rest}
    />
  );
}
