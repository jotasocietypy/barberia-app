import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { LoginPage } from '@/modules/auth/LoginPage';
import { safeNext } from '@/server/auth/config';
import { getPanelAccess } from '@/server/auth/session';

export const metadata: Metadata = {
  title: 'Ingresar al panel',
  robots: { index: false, follow: false },
};

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const { next } = await searchParams;
  const to = safeNext(Array.isArray(next) ? next[0] : next);
  const state = await getPanelAccess();
  // Con sesión y acceso, no hay nada que hacer acá: directo al panel.
  if (state.status === 'ok') redirect(to);
  if (state.status === 'needs_code') redirect(`/ingresar/codigo?next=${encodeURIComponent(to)}`);
  return (
    <LoginPage
      next={to}
      notConfigured={state.status === 'not_configured'}
      noAccessEmail={state.status === 'no_access' ? state.email : null}
    />
  );
}
