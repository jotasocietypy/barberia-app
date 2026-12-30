/**
 * Tipos del dominio. Son el contrato entre las pantallas y la capa de datos (`ApiClient`).
 *
 * Convenciones:
 *  - Fechas: `DateKey` = 'YYYY-MM-DD' (día calendario de la barbería, zona America/Asuncion).
 *  - Horas del día: `Minutes` = minutos desde la medianoche (10:30 = 630).
 *  - Dinero: guaraníes enteros, sin decimales.
 *  - Los identificadores en el código están en inglés; los textos de la interfaz, en español.
 */

export type DateKey = string;
export type Minutes = number;
export type ISODateTime = string;
/** Código aleatorio del enlace del turno (`/turno/<código>`). */
export type AppointmentCode = string;

/* ───────────── Catálogo y negocio ───────────── */

export interface Category {
  id: string;
  name: string;
}

export interface Service {
  id: string;
  name: string;
  description: string;
  minutes: number;
  price: number;
  /** Id de categoría o '' si va suelto (sin categoría). */
  categoryId: string;
  /** Ids de fotos: 'b:corte' = incluida; otro id = foto subida. */
  photoIds: string[];
  /** Si se ofrece a los clientes. */
  active: boolean;
}

/** Horario de un día de la semana. Índice 0 = domingo … 6 = sábado (como `Date.getDay()`). */
export interface DayHours {
  on: boolean;
  open: Minutes;
  close: Minutes;
}

export interface Barber {
  id: string;
  name: string;
  specialty: string;
  /** Comisión sobre ventas, 0–100. */
  commissionPct: number;
  active: boolean;
  /** Siempre 7 elementos, indexados por `Date.getDay()`. */
  hours: DayHours[];
}

export interface Business {
  name: string;
  tagline: string;
  address: string;
  /** Usuario de Instagram sin @. */
  instagram: string;
  footerShowAddress: boolean;
  footerShowToday: boolean;
  footerShowInstagram: boolean;
  footerShowWhatsapp: boolean;
  footerText: string;
}

export type LandingMode = 'dark' | 'light';

export interface SiteConfig {
  primaryColor: string;
  darkColor: string;
  headingFont: string;
  bodyFont: string;
  /** Modo de la pantalla de bienvenida (solo ella; no el resto de la página). */
  landingMode: LandingMode;
  coverEnabled: boolean;
  /** Exactamente 4 ids de foto para la portada. */
  coverPhotoIds: string[];
}

export interface Modules {
  /** Caja, comisiones, adelantos y reportes (módulo extra de pago). */
  cash: boolean;
}

/* ───────────── Datos públicos ───────────── */

export interface PublicBarber {
  id: string;
  name: string;
  specialty: string;
}

/** Horario general del local en un día: del primer barbero que abre al último que cierra. */
export interface ShopDayHours {
  on: boolean;
  open: Minutes;
  close: Minutes;
}

export interface PublicSite {
  business: Business;
  config: SiteConfig;
  /** Número de WhatsApp de la barbería, solo dígitos con código de país. */
  shopWhatsapp: string;
  categories: Category[];
  /** Solo servicios activos y no borrados. */
  services: Service[];
  /** Solo barberos activos. */
  barbers: PublicBarber[];
  /** 7 elementos indexados por `Date.getDay()`. El de hoy ya tiene en cuenta feriados y cierres. */
  weekHours: ShopDayHours[];
  /** Reglas de reserva vigentes (las aplica el back; el front solo las usa para dibujar). */
  rules: BookingRules;
}

export interface BookingRules {
  gridMinutes: number;
  minLeadMinutes: number;
  maxAdvanceDays: number;
  /** Máximo de reprogramaciones por turno. */
  maxReschedules: number;
  /** Se puede cancelar/reprogramar si falta al menos esto (minutos). */
  cancelLeadMinutes: number;
  /** Se puede cancelar aunque falte menos, hasta estos minutos después de reservar. */
  cancelGraceMinutes: number;
}

/* ───────────── Turnos ───────────── */

/** Sin "en espera": el horario se toma recién al confirmar (decisión del paso 3). */
export type AppointmentStatus = 'confirmed' | 'attended' | 'no_show' | 'cancelled';
export type AppointmentSource = 'online' | 'counter';

/** Copia del servicio al reservar: los cambios posteriores del catálogo no alteran el turno. */
export interface AppointmentLine {
  serviceId: string;
  name: string;
  price: number;
  minutes: number;
}

export interface Appointment {
  id: string;
  date: DateKey;
  start: Minutes;
  barberId: string;
  lines: AppointmentLine[];
  totalPrice: number;
  totalMinutes: number;
  customerName: string;
  /** Solo dígitos, nacional (sin código de país). Puede ser '' (turno de mostrador sin teléfono). */
  customerPhone: string;
  /** Número completo para wa.me (código de país incluido), o ''. */
  whatsapp: string;
  source: AppointmentSource;
  status: AppointmentStatus;
  rescheduleCount: number;
  createdAt: ISODateTime;
  /** Marca de hora del último cambio de estado, para el feed de actividad. */
  attendedAt?: ISODateTime;
  cancelledAt?: ISODateTime;
  rescheduledAt?: ISODateTime;
  /** Turno de relleno generado para la demo (no editable ni eliminable desde el panel). */
  isSample: boolean;
}

/** Turno tal como lo ve el cliente en el enlace (sin teléfono). */
export interface PublicAppointment {
  code: AppointmentCode;
  date: DateKey;
  start: Minutes;
  barberId: string;
  barberName: string;
  lines: AppointmentLine[];
  totalPrice: number;
  totalMinutes: number;
  customerName: string;
  status: AppointmentStatus;
  rescheduleCount: number;
  /** El turno ya terminó. */
  isPast: boolean;
  /** Minutos que faltan para el inicio (negativo si ya empezó). */
  minutesLeft: number;
  /** Calculado por el back según las reglas de cancelación. */
  canCancel: boolean;
  canReschedule: boolean;
}

/** Respuesta de reservar. */
export interface BookingResult extends PublicAppointment {
  /** Se pidió mandar el enlace por correo y salió bien. (Si falla, el turno queda reservado igual.) */
  emailSent?: boolean;
}

export type BarberChoice = string | 'any';

export interface CreateBookingInput {
  serviceIds: string[];
  /** Id de barbero o 'any' ("el primero libre"). */
  barberId: BarberChoice;
  date: DateKey;
  start: Minutes;
  customerName: string;
  countryId: string;
  /** Teléfono nacional, solo dígitos. */
  phone: string;
  /** Opcional. No se guarda: solo sirve para enviar el enlace. */
  email?: string;
}

export interface CreateCounterAppointmentInput {
  serviceIds: string[];
  barberId: BarberChoice;
  date: DateKey;
  start: Minutes;
  customerName: string;
  countryId: string;
  /** Opcional en el mostrador. */
  phone: string;
}

export interface RescheduleInput {
  barberId: BarberChoice;
  date: DateKey;
  start: Minutes;
}

export interface AvailabilityQuery {
  date: DateKey;
  barberId: BarberChoice;
  serviceIds: string[];
  /** Al reprogramar, el turno propio (identificado por el código de su enlace) no bloquea su nuevo horario. */
  ignoreAppointmentCode?: AppointmentCode;
  /** 'counter' ignora la anticipación mínima (el mostrador carga turnos "ya"). */
  channel?: 'online' | 'counter';
}

export interface Slot {
  start: Minutes;
  free: boolean;
}

export interface Availability {
  date: DateKey;
  /** Todos los inicios posibles del día para esa duración; los ocupados vienen con `free: false`. */
  slots: Slot[];
}

export interface OpenDaysQuery {
  barberId: BarberChoice;
  from: DateKey;
  to: DateKey;
}

/* ───────────── Panel: agenda, caja, actividad ───────────── */

export interface AgendaItem extends Appointment {
  /** Tiene una venta vigente vinculada ("cobrado"). Solo con módulo de caja. */
  charged: boolean;
}

export interface Agenda {
  date: DateKey;
  isOpen: boolean;
  openMin: Minutes;
  closeMin: Minutes;
  /** Suma de minutos disponibles de todos los barberos ese día. */
  capacityMinutes: number;
  /** Turnos no cancelados, ordenados por hora. */
  items: AgendaItem[];
}

export type MovementType = 'sale' | 'expense' | 'advance';
export type PayMethod = 'cash' | 'transfer' | 'card';

export interface CashMovement {
  id: string;
  date: DateKey;
  minute: Minutes;
  type: MovementType;
  amount: number;
  method: PayMethod;
  barberId: string;
  concept: string;
  /** Turno cobrado (solo ventas). */
  appointmentId: string | null;
  isSample: boolean;
}

export interface CreateMovementInput {
  date: DateKey;
  type: MovementType;
  amount: number;
  method: PayMethod;
  barberId: string;
  concept: string;
  appointmentId: string | null;
}

export interface BarberDayRow {
  barberId: string;
  name: string;
  appointments: number;
  attended: number;
  sales: number;
  advances: number;
}

export interface DaySummary {
  date: DateKey;
  isOpen: boolean;
  openMin: Minutes;
  closeMin: Minutes;
  appointments: number;
  attended: number;
  salesTotal: number;
  salesCount: number;
  expensesTotal: number;
  advancesTotal: number;
  cashBalance: number;
  /** null si el día está cerrado. */
  occupancyPct: number | null;
  /** Próximos turnos pendientes de hoy (hasta 5), según la hora actual. */
  upcoming: AgendaItem[];
  byBarber: BarberDayRow[];
}

export interface ActivityItem {
  minute: Minutes;
  /** Quién (nombre del barbero, "Caja", "Recepción", "Reserva online"). */
  actor: string;
  barberId: string;
  text: string;
}

export interface ActivityQuery {
  date: DateKey;
  barberId?: string;
}

export interface PayrollRow {
  barberId: string;
  name: string;
  active: boolean;
  commissionPct: number;
  sales: number;
  commission: number;
  advances: number;
  payable: number;
}

export interface Report {
  days: number;
  from: DateKey;
  to: DateKey;
  income: number;
  expenses: number;
  advances: number;
  result: number;
  salesCount: number;
  chargedAppointments: number;
  averageTicket: number;
  perDay: { date: DateKey; sales: number }[];
  topServices: { serviceId: string; name: string; count: number }[];
  payroll: PayrollRow[];
}

/* ───────────── Panel: edición del negocio ───────────── */

/** Todo lo que el dueño edita en el panel. Se edita en una copia y se aplica al tocar Guardar. */
export interface AdminSnapshot {
  team: Barber[];
  /** Incluye inactivos; no incluye los eliminados. */
  services: Service[];
  categories: Category[];
  business: Business;
  shopWhatsapp: string;
  config: SiteConfig;
  modules: Modules;
}

/* ───────────── Acceso al panel (paso 4) ───────────── */

/** Permisos que existen en la base (tabla `permissions`). Los roles son datos: un rol nuevo no cambia este tipo. */
export type Permission =
  | 'agenda.view_all'
  | 'agenda.view_own'
  | 'appointments.mark_attendance'
  | 'appointments.view_phone'
  | 'appointments.create_counter'
  | 'appointments.cancel'
  | 'appointments.reschedule'
  | 'appointments.delete'
  | 'catalog.manage'
  | 'team.manage'
  | 'business.manage'
  | 'closures.manage'
  | 'users.manage'
  | 'cash.view_all'
  | 'cash.view_own'
  | 'cash.charge'
  | 'cash.void'
  | 'reports.view';

/**
 * Lo que la pantalla sabe de la cuenta que inició sesión, en la barbería del subdominio.
 * Sirve para mostrar u ocultar; quien protege de verdad es la base (RLS y funciones).
 * No incluye ningún token: la sesión vive en una cookie HttpOnly que solo lee el servidor.
 */
export interface PanelAccess {
  email: string;
  tenantId: string;
  tenantName: string;
  /** false si la barbería está suspendida. */
  tenantUsable: boolean;
  roleCode: string;
  /** "Dueño", "Barbero"… (para mostrar). */
  roleName: string;
  /** Barbero vinculado a la cuenta (id de la base), si tiene. */
  barberId: string | null;
  barberName: string | null;
  /** Permisos que le valen hoy (ya descontados los módulos no contratados). */
  permissions: Permission[];
  /** Tiene activada la verificación en dos pasos. */
  hasMfa: boolean;
  /** Etiqueta de la cuenta en la marca del equipo: si cambia, en este navegador ingresó otra cuenta. */
  accountTag: string;
  /** Admin de plataforma en modo soporte (solo lectura salvo que active la edición). */
  isSupport: boolean;
  /** Modo soporte: hasta cuándo está activada la edición (ISO), o null si es solo lectura. */
  supportEditUntil: string | null;
}

/** Una cuenta del panel de la barbería (pestaña Equipo → Cuentas del panel). */
export interface TeamAccount {
  membershipId: string;
  email: string;
  roleCode: string;
  roleName: string;
  barberName: string | null;
  active: boolean;
  /** Invitada que todavía no eligió su contraseña. */
  pending: boolean;
  hasMfa: boolean;
  /** Es la cuenta de quien está mirando. */
  isMe: boolean;
}

export interface TeamData {
  accounts: TeamAccount[];
  /** Barberos de la base (para vincular una cuenta nueva). */
  barbers: { id: string; name: string; hasAccount: boolean }[];
  roles: { code: string; name: string; requiresBarber: boolean }[];
}

/* ───────────── Errores ───────────── */

export type ApiErrorCode =
  | 'slot_taken'
  | 'closed'
  | 'too_soon'
  | 'too_far'
  | 'invalid'
  | 'not_found'
  | 'not_allowed'
  | 'limit_reached'
  | 'storage_full';

export class ApiError extends Error {
  readonly code: ApiErrorCode;
  constructor(code: ApiErrorCode, message: string) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
  }
}
