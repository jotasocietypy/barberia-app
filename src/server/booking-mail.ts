import 'server-only';
import { createHmac } from 'node:crypto';
import type { PublicAppointment } from '@/core/types';
import { capitalize, formatDay, formatMinutes, parseDateKey } from '@/lib/dates';
import { hashCode } from './code';
import type { Db } from './db';
import { sendMail } from './mail/send';
import { appointmentLinkMail, type Brand } from './mail/templates';

export type LinkMailResult = 'sent' | 'limited' | 'failed';

/**
 * Manda al cliente el enlace de su turno. El correo NO se guarda: para limitar los envíos (1 por minuto y
 * 5 por hora, por turno y por destinatario) la base recibe solo una huella hecha con una clave del servidor.
 */
export async function sendAppointmentLink(db: Db, a: PublicAppointment, email: string, brand: Brand, origin: string): Promise<LinkMailResult> {
  const mark = createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').update(email.toLowerCase()).digest('hex');
  for (const key of [`turno:${hashCode(a.code)}`, `enlace:${mark}`]) {
    const { data, error } = await db.rpc('mail_allowed', { p_key: key });
    if (error) return 'failed';
    if (!data) return 'limited';
  }
  const when = `${capitalize(formatDay(parseDateKey(a.date)))} a las ${formatMinutes(a.start)}`;
  const mail = appointmentLinkMail(
    brand,
    { when, barberName: a.barberName, services: a.lines.map((l) => l.name).join(', ') },
    `${origin}/turno/${a.code}`,
  );
  return (await sendMail({ to: email, fromName: brand.name, ...mail })) ? 'sent' : 'failed';
}
