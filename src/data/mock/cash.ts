import { MOVEMENT_LABEL } from '../../core/constants';
import { ApiError } from '../../core/types';
import type { CashMovement, CreateMovementInput, DateKey, MovementType, PayMethod } from '../../core/types';
import { findAppointment, isCharged, validMovementsOn, findMovement } from './calendar';
import { now, nowIso, nowMinutes, today } from './clock';
import { isSampleId } from './sample';
import { getState, saveAppointments, saveMovements, saveSampleAttended, type StoredAppointment, type StoredMovement } from './store';
import { uid } from './util';

const TYPES: MovementType[] = ['sale', 'expense', 'advance'];
const METHODS: PayMethod[] = ['cash', 'transfer', 'card'];

const strip = (m: StoredMovement): CashMovement => {
  const copy: StoredMovement = { ...m };
  delete copy.voidedAt;
  delete copy.voidReason;
  return copy;
};

function requireCash(): void {
  if (!getState().admin.modules.cash) throw new ApiError('not_allowed', 'Tu plan no incluye caja.');
}

export async function getMovements(date: DateKey): Promise<CashMovement[]> {
  return getState().admin.modules.cash ? validMovementsOn(date).map((m) => ({ ...m })) : [];
}

export async function createMovement(input: CreateMovementInput): Promise<CashMovement> {
  requireCash();
  const st = getState();
  if (!TYPES.includes(input.type)) throw new ApiError('invalid', 'Tipo de movimiento inválido.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date) || input.date > today()) throw new ApiError('invalid', 'Esa fecha no es válida.');
  const amount = Math.round(Number(input.amount));
  if (!(amount > 0)) throw new ApiError('invalid', 'Poné un monto mayor a 0.');
  const method: PayMethod = input.type === 'advance' ? 'cash' : input.method;
  if (!METHODS.includes(method)) throw new ApiError('invalid', 'Medio de pago inválido.');
  if (input.type === 'advance' && !input.barberId) throw new ApiError('invalid', 'Elegí a qué barbero.');
  const barberId = input.type === 'expense' ? '' : input.barberId ?? '';

  let appointmentId: string | null = null;
  let toAttend: StoredAppointment | null = null;
  let sampleToAttend: string | null = null;
  if (input.type === 'sale' && input.appointmentId) {
    const a = findAppointment(input.appointmentId);
    if (!a) throw new ApiError('not_found', 'No encontramos ese turno.');
    if (a.status === 'cancelled' || a.status === 'no_show') {
      throw new ApiError('not_allowed', 'No se puede cobrar un turno cancelado o que no se presentó.');
    }
    if (isCharged(a)) throw new ApiError('not_allowed', 'Ese turno ya está cobrado.');
    appointmentId = a.id;
    if (a.status === 'pending' || a.status === 'confirmed') {
      if (a.isSample) sampleToAttend = a.id;
      else toAttend = a as StoredAppointment;
    }
  }

  const m: StoredMovement = {
    id: uid('m', now()), date: input.date, minute: input.date === today() ? nowMinutes() : 720,
    type: input.type, amount, method, barberId,
    concept: String(input.concept ?? '').trim().slice(0, 120) || MOVEMENT_LABEL[input.type],
    appointmentId, isSample: false,
  };
  st.movements.push(m);
  saveMovements();
  if (toAttend) {
    toAttend.status = 'attended';
    toAttend.attendedAt = nowIso();
    saveAppointments();
  }
  if (sampleToAttend) {
    st.sampleAttended[sampleToAttend] = true;
    saveSampleAttended();
  }
  return strip(m);
}

export async function voidMovement(id: string, reason?: string): Promise<void> {
  requireCash();
  const m = findMovement(id);
  if (!m) {
    if (isSampleId(id)) throw new ApiError('not_allowed', 'Los movimientos de ejemplo no se pueden anular.');
    throw new ApiError('not_found', 'No encontramos ese movimiento.');
  }
  if (m.voidedAt) throw new ApiError('not_found', 'Ese movimiento ya estaba anulado.');
  // La venta anulada deja de contar; el turno sigue "atendido" y vuelve a verse sin cobrar.
  m.voidedAt = nowIso();
  m.voidReason = String(reason ?? '').trim().slice(0, 200);
  saveMovements();
}
