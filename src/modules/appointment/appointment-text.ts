import type { BookingRules, PublicAppointment } from '@/core/types';

/** 60 → "1 hora", 90 → "90 minutos". */
export const leadText = (minutes: number): string => (minutes === 60 ? '1 hora' : minutes % 60 === 0 ? `${minutes / 60} horas` : `${minutes} minutos`);

/**
 * Motivos (ya redactados) por los que no se puede cancelar o reprogramar.
 * Los permisos los calcula el back (`canCancel` / `canReschedule`); acá solo se explican.
 */
export function whyBlocked(a: PublicAppointment, rules: BookingRules): string[] {
  const why: string[] = [];
  const lead = leadText(rules.cancelLeadMinutes);
  const late = a.minutesLeft < rules.cancelLeadMinutes;
  if (late && !a.canCancel) {
    why.push(`Falta menos de ${lead} para tu turno: ya no se puede cancelar ni reprogramar desde acá.`);
  } else {
    if (!a.canReschedule) {
      why.push(
        a.rescheduleCount >= rules.maxReschedules
          ? `Ya usaste las ${rules.maxReschedules} reprogramaciones permitidas.`
          : `Falta menos de ${lead}: ya no se puede reprogramar desde acá.`,
      );
    }
    if (!a.canCancel) why.push('Ya no se puede cancelar desde acá.');
  }
  return why;
}

export const rulesText = (a: PublicAppointment, rules: BookingRules): string =>
  `Podés cancelar hasta ${leadText(rules.cancelLeadMinutes)} antes del turno (o durante los ${rules.cancelGraceMinutes} minutos posteriores a reservar) y reprogramar hasta ${rules.maxReschedules} veces. Reprogramaciones usadas: ${a.rescheduleCount} de ${rules.maxReschedules}.`;
