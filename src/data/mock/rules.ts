import { DEFAULT_RULES } from '../../core/constants';
import type { BookingRules } from '../../core/types';

/** Reglas de reserva que aplica el mock (en producción las lee el back por barbería). */
export const RULES: BookingRules = { ...DEFAULT_RULES };

/** Pausa interna de limpieza entre turnos (min). Se suma al final del bloque que ocupa un turno. */
export const CLEANUP_MINUTES = 0;

/** Paso de los turnos de relleno de la demo (min). Es solo para generar datos de ejemplo. */
export const SAMPLE_STEP = 30;

export const MS_MIN = 60_000;
