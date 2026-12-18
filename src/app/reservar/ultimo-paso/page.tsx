import { BookingPage } from '@/modules/booking/BookingPage';

export default async function Page({ searchParams }: { searchParams: Promise<{ reprogramar?: string | string[] }> }) {
  const { reprogramar } = await searchParams;
  const code = Array.isArray(reprogramar) ? reprogramar[0] : reprogramar;
  return <BookingPage step={2} rescheduleCode={code || undefined} />;
}
