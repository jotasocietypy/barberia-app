import type { CSSProperties } from 'react';
import { ApiError, type PublicAppointment } from '@/core/types';

export type ConfirmMode = 'new' | 're';

export type ConfirmView =
  | { mode: ConfirmMode; phase: 'load'; subtitle: string }
  | {
      mode: ConfirmMode;
      phase: 'ok';
      title: string;
      /** "Jueves, 17 de diciembre a las 10:00" (con la primera letra en mayúscula). */
      when: string;
      appointment: PublicAppointment;
      /** Enlace para ver, cancelar o reprogramar el turno. */
      link: string;
      waHref: string;
      waNumber: string;
      /** Correo al que ya se envió el enlace (o null si todavía no se ingresó). */
      emailSentTo: string | null;
      confetti: CSSProperties[];
    };

/** Duración mínima de la animación de carga y subtítulos (ms desde el inicio), aunque la API responda al instante. */
export const CONFIRM_TIMING: Record<ConfirmMode, { minMs: number; subtitles: [number, string][]; first: string }> = {
  new: { minMs: 2000, first: 'Verificando el horario…', subtitles: [[700, 'Reservando tu lugar…'], [1350, 'Armando tu turno…']] },
  re: { minMs: 1800, first: 'Verificando el nuevo horario…', subtitles: [[700, 'Reservando el nuevo horario…'], [1300, 'Liberando el anterior…']] },
};

export const turnoUrl = (code: string): string => `${window.location.origin}/turno/${code}`;

/** Mensaje amable para un error de la API y si hay que volver a cargar los horarios. */
export function describeBookingError(e: unknown): { message: string; reloadSlots: boolean } {
  if (e instanceof ApiError) {
    switch (e.code) {
      case 'slot_taken':
        return { message: 'Ese horario se acaba de ocupar. Elegí otro.', reloadSlots: true };
      case 'closed':
      case 'too_soon':
      case 'too_far':
        return { message: 'Ese horario ya no está disponible. Elegí otro.', reloadSlots: true };
      case 'limit_reached':
        return { message: 'Ya llegaste al máximo de turnos activos con ese teléfono.', reloadSlots: false };
      case 'not_allowed':
        return { message: 'Este turno ya no se puede reprogramar desde acá. Escribile a la barbería.', reloadSlots: false };
      case 'invalid':
        return { message: e.message, reloadSlots: false };
      default:
        break;
    }
  }
  return { message: 'No pudimos completar la operación. Probá de nuevo en un momento.', reloadSlots: false };
}

/** Confeti del tilde verde (24 piezas). Vacío si la persona pidió menos movimiento. */
export function makeConfetti(): CSSProperties[] {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return [];
  const colors = ['#16a34a', 'var(--or)', '#f4b400', '#3a6ff7', '#e63946'];
  return Array.from({ length: 24 }, (_, i) => {
    const angle = (Math.PI * 2 * i) / 24 + Math.random() * 0.25;
    const dist = 78 + Math.random() * 52;
    return {
      '--x': `${(Math.cos(angle) * dist).toFixed(0)}px`,
      '--y': `${(Math.sin(angle) * dist).toFixed(0)}px`,
      '--r': `${Math.round(Math.random() * 540 - 270)}deg`,
      '--c': colors[i % colors.length],
      '--t': `${(0.75 + Math.random() * 0.45).toFixed(2)}s`,
    } as CSSProperties;
  });
}
