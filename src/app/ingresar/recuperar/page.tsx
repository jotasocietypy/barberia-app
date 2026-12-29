import type { Metadata } from 'next';
import { RecoverForm } from '@/modules/auth/AccountForms';
import { AuthShell } from '@/modules/auth/AuthShell';

export const metadata: Metadata = { title: 'Recuperar acceso', robots: { index: false, follow: false } };

export default function Page() {
  return (
    <AuthShell title="Panel" subtitle="¿Olvidaste tu contraseña? Te mandamos un enlace a tu correo.">
      <RecoverForm />
    </AuthShell>
  );
}
