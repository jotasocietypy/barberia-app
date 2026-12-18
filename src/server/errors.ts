import 'server-only';
import { ApiError, type ApiErrorCode } from '@/core/types';

/**
 * Traduce los errores de la base a `ApiError`, el mismo tipo de error que ya manejan las pantallas.
 *
 * Las funciones de la base lanzan `raise exception '<código>' using detail = '<texto>'` (sqlstate P0001):
 * el código viaja en `message` y el texto para mostrar en `details`.
 * Cualquier otro error es inesperado: se registra en el servidor y al cliente le llega un error genérico,
 * sin detalles técnicos.
 */

const DEFAULT_TEXT: Partial<Record<ApiErrorCode, string>> = {
  slot_taken: 'Ese horario ya no está disponible.',
  closed: 'Ese día no hay atención.',
  too_soon: 'Ese horario ya no se puede reservar.',
  too_far: 'Ese día todavía no se puede reservar.',
  invalid: 'Los datos no son válidos.',
  not_found: 'No lo encontramos.',
  not_allowed: 'Esto ya no se puede hacer desde acá.',
  limit_reached: 'Llegaste al máximo de turnos activos con ese teléfono.',
};

export interface DbError {
  code?: string;
  message?: string;
  details?: string | null;
}

export function fromDbError(error: DbError): Error {
  const code = error.message as ApiErrorCode | undefined;
  if (error.code === 'P0001' && code && code in DEFAULT_TEXT) {
    return new ApiError(code, error.details || DEFAULT_TEXT[code]!);
  }
  // Respaldo: la restricción anti-solapamiento siempre significa "horario ocupado".
  if (error.code === '23P01') return new ApiError('slot_taken', DEFAULT_TEXT.slot_taken!);
  console.error('[base de datos] error inesperado', { code: error.code, message: error.message });
  return new Error('Error inesperado. Probá de nuevo en un momento.');
}
