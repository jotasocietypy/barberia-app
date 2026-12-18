'use client';

import { useSyncExternalStore } from 'react';
import { THEME_STORAGE_KEY } from '@/lib/theme';
import { MoonIcon, SunIcon } from './icons';

type Mode = 'light' | 'dark';

// El modo vive en <html data-mode> (lo fija un script del layout antes de pintar): se lee como fuente externa.
const subscribe = (onChange: () => void) => {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-mode'] });
  return () => observer.disconnect();
};
const getSnapshot = (): Mode => (document.documentElement.dataset.mode === 'dark' ? 'dark' : 'light');
const getServerSnapshot = (): Mode | null => null;

/** Cambia el modo claro/oscuro de toda la página. */
export function ThemeToggle() {
  const mode = useSyncExternalStore<Mode | null>(subscribe, getSnapshot, getServerSnapshot);

  const toggle = () => {
    const next: Mode = mode === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.mode = next;
    try {
      localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(next));
    } catch {
      /* sin almacenamiento: el cambio vale solo para esta visita */
    }
  };

  const label = mode === 'dark' ? 'Cambiar a modo día' : 'Cambiar a modo noche';
  return (
    <button type="button" className="thm" id="thm" aria-label={label} title={label} onClick={toggle}>
      {mode === 'dark' ? <SunIcon /> : <MoonIcon />}
    </button>
  );
}
