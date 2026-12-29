import type { ApiClient } from '../api';
import * as admin from './admin';
import * as appts from './appointments';
import * as cash from './cash';
import * as activity from './activity';
import * as reports from './reports';
import * as summary from './summary';
import * as images from './images';
import { getAvailability, getOpenDays } from './availability';
import { ensureReady } from './bootstrap';
import { getAppointmentByCode } from './appointments';
import { resolveLines, sum } from './catalog';

/**
 * Implementación de prueba de `ApiClient`: toda la lógica corre en el navegador y guarda en localStorage
 * (prefijo `filo.mock.`). Responde al instante; la API real reemplazará esto sin tocar las pantallas.
 */
export function createMockApi(): ApiClient {
  const api: ApiClient = {
    getSite: admin.getSite,
    getOpenDays: async (q) => getOpenDays(q),
    getAvailability: async (q) =>
      getAvailability(q, sum(resolveLines(q.serviceIds), 'minutes'), q.ignoreAppointmentCode ? await appts.idForCode(q.ignoreAppointmentCode) : undefined),
    createBooking: appts.createBooking,
    getAppointmentByCode,
    cancelAppointment: appts.cancelAppointment,
    rescheduleAppointment: appts.rescheduleAppointment,
    sendLinkByEmail: appts.sendLinkByEmail,
    getAdmin: admin.getAdmin,
    saveAdmin: admin.saveAdmin,
    barberHasHistory: admin.barberHasHistory,
    uploadImage: images.uploadImage,
    imageSrc: images.imageSrc,
    getAgenda: appts.getAgenda,
    getBookedDays: appts.getBookedDays,
    createCounterAppointment: appts.createCounterAppointment,
    cancelAgendaAppointment: appts.cancelAgendaAppointment,
    deleteAppointment: appts.deleteAppointment,
    setAttended: appts.setAttended,
    getDaySummary: summary.getDaySummary,
    getActivity: activity.getActivity,
    getMovements: cash.getMovements,
    createMovement: cash.createMovement,
    voidMovement: cash.voidMovement,
    getReport: reports.getReport,
  };
  // Antes de cualquier llamada se siembran (una vez) los turnos fijos de la demo.
  const ready = {} as Record<string, unknown>;
  for (const [name, fn] of Object.entries(api)) {
    ready[name] = (...args: unknown[]) => {
      ensureReady();
      return (fn as (...a: unknown[]) => unknown)(...args);
    };
  }
  return ready as unknown as ApiClient;
}
