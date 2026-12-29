import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { CodeForm } from '@/modules/auth/AccountForms';
import { AuthShell } from '@/modules/auth/AuthShell';
import { safeNext } from '@/server/auth/config';
import { getPanelAccess } from '@/server/auth/session';

export const metadata: Metadata = { title: 'Código de verificación', robots: { index: false, follow: false } };

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const { next } = await searchParams;
  const to = safeNext(Array.isArray(next) ? next[0] : next);
  const state = await getPanelAccess();
  if (state.status === 'ok') redirect(to);
  if (state.status !== 'needs_code') redirect('/ingresar');
  return (
    <AuthShell title="Panel" subtitle="Falta un paso: el código de tu app de verificación.">
      <CodeForm next={to} email={state.email} />
    </AuthShell>
  );
}
