import type { Metadata } from 'next';
import Link from 'next/link';
import { ActivateForm } from '@/modules/auth/AccountForms';
import { AuthShell } from '@/modules/auth/AuthShell';

export const metadata: Metadata = { title: 'Activar cuenta', robots: { index: false, follow: false }, referrer: 'no-referrer' };

/** Destino del enlace de los correos (invitación y recuperar contraseña). */
export default async function Page({ searchParams }: { searchParams: Promise<{ token_hash?: string; type?: string }> }) {
  const { token_hash: tokenHash, type } = await searchParams;
  const valid = typeof tokenHash === 'string' && (type === 'invite' || type === 'recovery');
  return (
    <AuthShell title="Panel" subtitle="Cuenta del equipo de la barbería.">
      {valid ? (
        <ActivateForm tokenHash={tokenHash} type={type} />
      ) : (
        <div className="ticket login">
          <div className="top"><h3>Enlace incompleto</h3></div>
          <div className="aBody"><p>Abrí el enlace completo del correo, o pedí uno nuevo.</p></div>
          <div className="act"><Link className="btn" href="/ingresar/recuperar">Pedir un enlace nuevo</Link></div>
        </div>
      )}
    </AuthShell>
  );
}
