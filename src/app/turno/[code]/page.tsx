import type { Metadata } from 'next';
import { AppointmentPage } from '@/modules/appointment/AppointmentPage';

// La página del enlace no se indexa ni filtra el código a otros sitios.
export const metadata: Metadata = {
  title: 'Tu turno',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <AppointmentPage code={code} />;
}
