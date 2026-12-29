import type { Metadata } from 'next';
import { PanelPage } from '@/modules/panel/PanelPage';
import { requirePanelAccess } from '@/server/auth/session';

export const metadata: Metadata = { robots: { index: false, follow: false } };

/** Sin sesión (o sin acceso a esta barbería) manda a /ingresar. El panel recibe solo el rol y los permisos, nunca el token. */
export default async function Page() {
  const access = await requirePanelAccess();
  return <PanelPage access={access} />;
}
