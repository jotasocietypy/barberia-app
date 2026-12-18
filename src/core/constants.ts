import type { BookingRules, DayHours, SiteConfig } from './types';

/** Reglas de reserva por defecto (decisiones de docs/REQUISITOS-BACKEND.md). Las aplica el back. */
export const DEFAULT_RULES: BookingRules = {
  gridMinutes: 15,
  minLeadMinutes: 45,
  maxAdvanceDays: 30,
  maxReschedules: 2,
  cancelLeadMinutes: 60,
  cancelGraceMinutes: 10,
};

export const DEFAULT_CONFIG: SiteConfig = {
  primaryColor: '#ff5a1f',
  darkColor: '#0b0b0b',
  headingFont: 'Oswald',
  bodyFont: 'Inter',
  landingMode: 'dark',
  coverEnabled: true,
  coverPhotoIds: ['b:corte', 'b:barba', 'b:fade', 'b:afeitado'],
};

/** Prefijos de país para el WhatsApp. */
export interface Country {
  id: string;
  name: string;
  /** Código de país, sin +. */
  prefix: string;
  example: string;
}

export const COUNTRIES: Country[] = [
  { id: 'PY', name: 'Paraguay', prefix: '595', example: '981 123 456' },
  { id: 'AR', name: 'Argentina', prefix: '54', example: '11 2345 6789' },
  { id: 'BR', name: 'Brasil', prefix: '55', example: '11 91234 5678' },
  { id: 'US', name: 'EE. UU. / Canadá', prefix: '1', example: '212 555 0123' },
  { id: 'UY', name: 'Uruguay', prefix: '598', example: '94 123 456' },
  { id: 'CL', name: 'Chile', prefix: '56', example: '9 1234 5678' },
  { id: 'BO', name: 'Bolivia', prefix: '591', example: '7123 4567' },
  { id: 'PE', name: 'Perú', prefix: '51', example: '912 345 678' },
  { id: 'CO', name: 'Colombia', prefix: '57', example: '321 123 4567' },
  { id: 'MX', name: 'México', prefix: '52', example: '55 1234 5678' },
  { id: 'EC', name: 'Ecuador', prefix: '593', example: '99 123 4567' },
  { id: 'ES', name: 'España', prefix: '34', example: '612 345 678' },
];

/** [nombre, parámetro de Google Fonts]. */
export const HEADING_FONTS: [string, string][] = [
  ['Oswald', 'Oswald:wght@500;600;700'],
  ['Bebas Neue', 'Bebas+Neue'],
  ['Anton', 'Anton'],
  ['Archivo Black', 'Archivo+Black'],
  ['Playfair Display', 'Playfair+Display:wght@600;700'],
  ['Roboto Slab', 'Roboto+Slab:wght@500;600;700'],
  ['Montserrat', 'Montserrat:wght@600;700;800'],
];

export const BODY_FONTS: [string, string][] = [
  ['Inter', 'Inter:wght@400;500;600'],
  ['Roboto', 'Roboto:wght@400;500;700'],
  ['Lato', 'Lato:wght@400;700'],
  ['Montserrat', 'Montserrat:wght@400;500;600'],
  ['Source Sans 3', 'Source+Sans+3:wght@400;500;600'],
  ['Nunito Sans', 'Nunito+Sans:wght@400;600;700'],
];

/** Colores sugeridos en Configuración. */
export const SWATCHES = {
  primaryColor: ['#ff5a1f', '#e63946', '#d4a017', '#2a9d8f', '#3a6ff7', '#8e44ad', '#f4f1ea'],
  darkColor: ['#0b0b0b', '#16202c', '#2b1d14', '#13261c', '#262626', '#2e0d12'],
} as const;

/** Fotos incluidas con la app: [clave, nombre]. El id de foto es `b:<clave>` → `/img/<clave>.jpg`. */
export const BUILTIN_PHOTOS: [string, string][] = [
  ['corte', 'Corte clásico'],
  ['fade', 'Fade'],
  ['barba', 'Barba'],
  ['combo', 'Corte + barba'],
  ['afeitado', 'Afeitado'],
];

/** Posición del recorte de cada foto incluida (object-position). */
export const PHOTO_FOCUS: Record<string, string> = { corte: '50% 25%' };

/** Duraciones ofrecidas al crear o editar un servicio. */
export const DURATIONS = [15, 20, 30, 40, 45, 60, 75, 90, 120];

export const DAY_NAMES = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
export const DAY_SHORT = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
/** Abreviaturas en minúscula, indexadas por `Date.getDay()`. */
export const DAY_ABBR = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];

/** Opciones de hora de entrada/salida en Equipo: de 05:00 a 23:00 cada 30 min. */
export const HOUR_OPTIONS = Array.from({ length: 37 }, (_, i) => 300 + i * 30);

export const PAY_METHOD_LABEL = { cash: 'Efectivo', transfer: 'Transferencia', card: 'Tarjeta' } as const;
export const MOVEMENT_LABEL = { sale: 'Venta', expense: 'Gasto', advance: 'Adelanto' } as const;
export const EXPENSE_SUGGESTIONS = [
  'Insumos (gel, cera)',
  'Productos de limpieza',
  'Café y agua',
  'Lavado de toallas',
  'Hojas de navaja',
];

/** Horario de un barbero nuevo: lunes a sábado, 10:00–20:00 (sábado 09:00–18:00), domingo cerrado. */
export const defaultHours = (): DayHours[] =>
  [0, 1, 2, 3, 4, 5, 6].map((d) => ({ on: d !== 0, open: d === 6 ? 540 : 600, close: d === 6 ? 1080 : 1200 }));
