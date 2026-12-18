'use client';

import { usePathname } from 'next/navigation';
import { LOGO_PATH, LOGO_TRANSFORM } from '@/modules/logo-path';
import { useSite } from './AppProviders';
import { GuardedLink } from './NavGuard';
import { ThemeToggle } from './ThemeToggle';

export function Header() {
  const pathname = usePathname();
  const { site } = useSite();
  const onPanel = pathname.startsWith('/panel');
  const onLanding = pathname === '/';
  const name = site?.business.name.trim() || 'Barbería';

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
        <GuardedLink href="/panel" id="nPanel" className={onPanel ? 'on' : undefined}>
          Panel del dueño
        </GuardedLink>
        <ThemeToggle />
      </nav>
    </header>
  );
}
