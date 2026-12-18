import { DEFAULT_CONFIG } from '../../core/constants';
import type { AdminSnapshot, Appointment, CashMovement, SiteConfig } from '../../core/types';
import { defaultAdmin } from './seed';
import { read, write, writeMany } from './storage';

/** Turno guardado: además de los datos públicos guarda solo el hash del código del enlace. */
export interface StoredAppointment extends Appointment {
  codeHash?: string;
}

export interface StoredMovement extends CashMovement {
  voidedAt?: string;
  voidReason?: string;
}

export interface State {
  admin: AdminSnapshot;
  appointments: StoredAppointment[];
  movements: StoredMovement[];
  /** Fotos subidas: id → data URL. */
  images: Record<string, string>;
  /** Estado "atendido" de los turnos de relleno que el dueño tocó: id → atendido. */
  sampleAttended: Record<string, boolean>;
  seeded: boolean;
}

let state: State | null = null;

function loadConfig(): SiteConfig {
  const saved = read<Partial<SiteConfig>>('config', {});
  const cfg = { ...DEFAULT_CONFIG, ...saved };
  cfg.landingMode = cfg.landingMode === 'light' ? 'light' : 'dark';
  cfg.coverPhotoIds = [0, 1, 2, 3].map((i) => (saved.coverPhotoIds ?? [])[i] || DEFAULT_CONFIG.coverPhotoIds[i]);
  return cfg;
}

function load(): State {
  const def = defaultAdmin();
  const arr = <T>(key: string, fallback: T[]): T[] => {
    const v = read<T[] | null>(key, null);
    return Array.isArray(v) ? v : fallback;
  };
  return {
    admin: {
      team: arr('team', def.team),
      services: arr('services', def.services),
      categories: arr('categories', def.categories),
      business: { ...def.business, ...read('business', {}) },
      shopWhatsapp: read('shop', def.shopWhatsapp),
      config: loadConfig(),
      modules: { cash: true },
    },
    appointments: arr('appointments', []),
    movements: arr('movements', []),
    images: read('images', {}),
    sampleAttended: read('sampleAttended', {}),
    seeded: read('seeded', false),
  };
}

export const getState = (): State => (state ??= load());

/** Descarta el estado en memoria para volver a leerlo del almacenamiento. Solo para pruebas. */
export const resetState = (): void => {
  state = null;
};

/* Guardado "mejor esfuerzo": si la cuota se llena, el dato queda en memoria durante la sesión. */
export const saveAppointments = (): void => void write('appointments', getState().appointments);
export const saveMovements = (): void => void write('movements', getState().movements);
export const saveSampleAttended = (): void => void write('sampleAttended', getState().sampleAttended);
export const saveSeeded = (): void => void write('seeded', true);

/** Guarda el panel completo y las fotos de una vez; devuelve false si no hay lugar (sin cambios). */
export const persistAdmin = (admin: AdminSnapshot, images: Record<string, string>): boolean =>
  writeMany([
    ['images', images],
    ['team', admin.team],
    ['services', admin.services],
    ['categories', admin.categories],
    ['business', admin.business],
    ['shop', admin.shopWhatsapp],
    ['config', admin.config],
  ]);

export const persistImages = (images: Record<string, string>): boolean => write('images', images);
