'use client';

import { useSyncExternalStore } from 'react';
import { usePathname } from 'next/navigation';
import { hasStaffMark } from '@/lib/staff-mark';
import { LOGO_PATH, LOGO_TRANSFORM } from '@/modules/logo-path';
import { useSite } from './AppProviders';
import { GuardedLink } from './NavGuard';
import { ThemeToggle } from './ThemeToggle';

// La marca del equipo se lee del navegador; en el servidor (y al hidratar) se asume que no está.
const noSubscribe = () => () => {};
const readStaffMark = () => hasStaffMark(document.cookie);
const noStaffMark = () => false;

export function Header() {
  const pathname = usePathname();
  const { site } = useSite();
  // La pantalla de ingreso es la puerta del panel: marca la misma pestaña.
  const onPanel = pathname.startsWith('/panel') || pathname.startsWith('/ingresar') || pathname.startsWith('/cuenta');
  const onLanding = pathname === '/';
  const name = site?.business.name.trim() || 'Barbería';
  // "Panel" solo para el equipo: en el panel y el ingreso, o en un dispositivo donde alguien ya ingresó.
  // Los clientes no lo ven; el equipo entra por /panel o por "Acceso para el equipo" del pie de página.
  const staff = useSyncExternalStore(noSubscribe, readStaffMark, noStaffMark);
  const showPanel = onPanel || staff;

  return (
    <header>
      <GuardedLink className="brand" href="/" aria-label="Ir al inicio">
        <svg viewBox="0 0 32 32" aria-hidden="true">
          <rect x="1" y="1" width="30" height="30" rx="7" style={{ fill: 'var(--or)' }} />
          <path transform={LOGO_TRANSFORM} d={LOGO_PATH} style={{ fill: 'var(--orInk)' }} fillRule="evenodd" />
        </svg>
        <span id="bName">{name}</span>
      </GuardedLink>
      <nav>
        <GuardedLink href="/reservar" id="nReservar" className={!onPanel && !onLanding ? 'on' : undefined}>
          Reservar
        </GuardedLink>
        {showPanel ? (
          <GuardedLink href="/panel" id="nPanel" className={onPanel ? 'on' : undefined}>
            Panel
          </GuardedLink>
        ) : null}
        <ThemeToggle />
      </nav>
    </header>
  );
}
