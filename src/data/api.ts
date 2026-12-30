import type {
  ActivityItem,
  ActivityQuery,
  AdminSnapshot,
  Agenda,
  Appointment,
  AppointmentCode,
  Availability,
  AvailabilityQuery,
  BookingResult,
  CashMovement,
  CreateBookingInput,
  CreateCounterAppointmentInput,
  CreateMovementInput,
  DateKey,
  DaySummary,
  OpenDaysQuery,
  PublicAppointment,
  PublicSite,
  Report,
  RescheduleInput,
} from '@/core/types';

/**
 * Contrato de la capa de datos. Las pantallas SOLO hablan con estas interfaces.
 *
 * - `PublicApi` (páginas del cliente): la implementa `data/http`, contra la base real.
 * - `ApiClient` (panel): todavía la implementa `data/mock`, con datos de prueba en el navegador
 *   (paso 5, partes 2 y 3).
 *
 * Todo es asíncrono a propósito (aunque el mock responda al instante) para que cambiar
 * la implementación no obligue a reescribir las pantallas. Los errores de negocio se lanzan como `ApiError`.
 * Toda la lógica de negocio (horarios libres, solapamientos, reglas de cancelación, caja, reportes)
 * vive DETRÁS de esta interfaz, nunca en las pantallas.
 */
export interface PublicApi {
  /** Datos públicos de la barbería: negocio, configuración, servicios activos, barberos activos, horarios. */
  getSite(): Promise<PublicSite>;
  /** Días abiertos (con algún barbero trabajando) entre `from` y `to`, ambos inclusive. */
  getOpenDays(query: OpenDaysQuery): Promise<DateKey[]>;
  /** Horarios del día para esos servicios, con `free: false` en los ocupados. */
  getAvailability(query: AvailabilityQuery): Promise<Availability>;
  /** Confirma la reserva. Si el horario se ocupó, lanza `ApiError('slot_taken')`. */
  createBooking(input: CreateBookingInput): Promise<BookingResult>;
  /** Devuelve null si el código no existe. */
  getAppointmentByCode(code: AppointmentCode): Promise<PublicAppointment | null>;
  cancelAppointment(code: AppointmentCode): Promise<PublicAppointment>;
  /** Atómico: toma el horario nuevo y recién ahí libera el viejo. */
  rescheduleAppointment(code: AppointmentCode, input: RescheduleInput): Promise<PublicAppointment>;
  /** El correo se usa para este envío y se descarta (no se guarda). */
  sendLinkByEmail(code: AppointmentCode, email: string): Promise<void>;
  /** URL para mostrar una foto por su id ('b:corte' → '/img/corte.jpg'). Síncrono. Devuelve '' si no existe. */
  imageSrc(photoId: string | undefined): string;
}

/** Panel (dueño y barbero). Incluye lo público: sus pantallas también muestran horarios y fotos. */
export interface ApiClient extends PublicApi {
  getAdmin(): Promise<AdminSnapshot>;
  /** Aplica la copia editada. Puede lanzar `ApiError('storage_full')` en el mock. */
  saveAdmin(snapshot: AdminSnapshot): Promise<void>;
  /**
   * ¿El barbero tiene turnos o movimientos de caja? Si tiene, no se puede eliminar (se perdería el historial):
   * se desactiva. Uno recién agregado y sin guardar da false.
   */
  barberHasHistory(barberId: string): Promise<boolean>;
  /** Sube una foto (se achica antes) y devuelve su id. */
  uploadImage(file: File): Promise<string>;

  /** Turnos del día, incluidos los cancelados (para poder eliminarlos); solo los activos cuentan en los totales. */
  getAgenda(date: DateKey): Promise<Agenda>;
  /** Días con reservas online no canceladas en el rango (para los puntitos del calendario). */
  getBookedDays(from: DateKey, to: DateKey): Promise<DateKey[]>;
  createCounterAppointment(input: CreateCounterAppointmentInput): Promise<Appointment>;
  /** Cancela un turno confirmado que todavía no empezó. El horario y el barbero quedan libres. */
  cancelAgendaAppointment(id: string): Promise<void>;
  /** Elimina un turno CANCELADO (no los de relleno). No se puede deshacer. */
  deleteAppointment(id: string): Promise<void>;
  /** Marca o desmarca "atendido". */
  setAttended(id: string, attended: boolean): Promise<void>;

  getDaySummary(date: DateKey): Promise<DaySummary>;
  /** Lista operativa del día, calculada de turnos y caja. Sin cobros/gastos/adelantos si no hay módulo de caja. */
  getActivity(query: ActivityQuery): Promise<ActivityItem[]>;

  /** Movimientos de caja vigentes del día (los anulados no aparecen ni suman). */
  getMovements(date: DateKey): Promise<CashMovement[]>;
  /** Una venta vinculada a un turno confirmado lo pasa a "atendido". */
  createMovement(input: CreateMovementInput): Promise<CashMovement>;
  /** Los movimientos no se borran: se anulan (queda fecha y motivo). */
  voidMovement(id: string, reason?: string): Promise<void>;

  /** Reporte de los últimos `days` días (7, 14 o 30), incluyendo hoy. */
  getReport(days: number): Promise<Report>;
}
