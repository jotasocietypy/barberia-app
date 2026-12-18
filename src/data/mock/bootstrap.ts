import { seedAppointments } from './seedAppointments';
import { getState, saveAppointments, saveSeeded } from './store';

/** Primera vez: siembra los 12 turnos fijos de la demo como turnos reales guardados. */
export function ensureReady(): void {
  const st = getState();
  if (st.seeded) return;
  st.seeded = true;
  seedAppointments(st);
  saveAppointments();
  saveSeeded();
}
