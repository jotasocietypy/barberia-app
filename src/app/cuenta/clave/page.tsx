import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { NewPasswordForm } from '@/modules/auth/AccountForms';
import { AuthShell } from '@/modules/auth/AuthShell';
import { currentUser } from '@/server/auth/session';

export const metadata: Metadata = { title: 'Elegir contraseña', robots: { index: false, follow: false } };

export default async function Page() {
  const me = await currentUser();
  if (!me) redirect('/ingresar');
  return (
    <AuthShell title="Panel" subtitle="Elegí la contraseña con la que vas a ingresar.">
      <NewPasswordForm email={me.user.email ?? ''} />
    </AuthShell>
  );
}
