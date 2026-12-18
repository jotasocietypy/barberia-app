import { DEFAULT_CONFIG } from '../../core/constants';
import type { AdminSnapshot, Barber, Business, Category, DayHours, Service } from '../../core/types';
import { clone } from './util';

/** Catálogo de fábrica de la demo (el de la maqueta). */
export const SEED_CATEGORIES: Category[] = [
  { id: 'cortes', name: 'Cortes' },
  { id: 'barba', name: 'Barba y afeitado' },
  { id: 'combos', name: 'Combos' },
  { id: 'color', name: 'Color y diseño' },
];

const svc = (
  id: string, name: string, description: string, minutes: number, price: number, categoryId: string, photoIds: string[],
): Service => ({ id, name, description, minutes, price, categoryId, photoIds, active: true });

export const SEED_SERVICES: Service[] = [
  svc('corte', 'Corte clásico', 'Tijera y máquina, lavado incluido', 30, 50000, 'cortes', ['b:corte']),
  svc('fade', 'Fade / degradé', 'Degradé a navaja con terminación', 45, 60000, 'cortes', ['b:fade']),
  svc('mullet', 'Mullet', 'Largo atrás, degradé a los costados', 45, 65000, 'cortes', []),
  svc('nino', 'Corte niño', 'Hasta 12 años', 30, 40000, 'cortes', []),
  svc('barba', 'Barba', 'Perfilado, toalla caliente y aceite', 30, 35000, 'barba', ['b:barba']),
  svc('afeitado', 'Afeitado a navaja', 'Afeitado tradicional con espuma', 30, 40000, 'barba', ['b:afeitado']),
  svc('combo', 'Corte + barba', 'El servicio completo', 60, 80000, 'combos', ['b:combo']),
  svc('diseno', 'Diseño / líneas', 'Dibujo a navaja sobre el corte', 15, 20000, 'color', []),
  svc('color', 'Color / matizado', 'Matizador o tintura para cabello o barba', 60, 90000, 'color', []),
  svc('cejas', 'Perfilado de cejas', 'Con navaja, rápido y prolijo', 15, 15000, '', []),
];

/** Días que trabaja cada barbero de fábrica (índice 0 = domingo). */
const WORK_DAYS: Record<string, number[]> = {
  nico: [0, 0, 1, 1, 1, 1, 1],
  leo: [0, 1, 1, 1, 1, 1, 1],
  juanma: [0, 1, 1, 1, 1, 1, 0],
  fede: [0, 1, 1, 1, 1, 1, 1],
};

const seedHours = (id: string): DayHours[] =>
  [0, 1, 2, 3, 4, 5, 6].map((d) => ({
    on: !!WORK_DAYS[id][d],
    open: id === 'juanma' ? 720 : d === 6 ? 540 : 600,
    close: d === 6 ? 1080 : 1200,
  }));

const barber = (id: string, name: string, specialty: string, commissionPct: number): Barber => ({
  id, name, specialty, commissionPct, active: true, hours: seedHours(id),
});

export const SEED_TEAM: Barber[] = [
  barber('nico', 'Nico', 'Fades y diseños', 50),
  barber('leo', 'Leo', 'Clásicos y barba', 45),
  barber('juanma', 'Juanma', 'Navaja tradicional', 45),
  barber('fede', 'Fede', 'Diseños, color y niños', 40),
];

export const SEED_BUSINESS: Business = {
  name: 'Barbería Filo',
  tagline: 'Cortes clásicos y modernos, sin vueltas.',
  address: 'Av. Mcal. López 1234, Asunción',
  instagram: 'barberiafilo',
  footerShowAddress: true,
  footerShowToday: true,
  footerShowInstagram: true,
  footerShowWhatsapp: true,
  footerText: 'Aceptamos efectivo, tarjeta y transferencia.',
};

export const SEED_SHOP_WHATSAPP = '595981000000';

export const defaultAdmin = (): AdminSnapshot =>
  clone({
    team: SEED_TEAM,
    services: SEED_SERVICES,
    categories: SEED_CATEGORIES,
    business: SEED_BUSINESS,
    shopWhatsapp: SEED_SHOP_WHATSAPP,
    config: DEFAULT_CONFIG,
    modules: { cash: true },
  });

/** Turnos fijos de la demo: [días desde hoy, hora preferida, servicios, barbero, nombre, teléfono, canal]. */
export const SEED_APPOINTMENTS: [number, number, string[], string, string, string, 'online' | 'counter'][] = [
  [0, 600, ['combo'], 'leo', 'Rodrigo Benítez', '981 456 789', 'online'],
  [0, 660, ['fade', 'diseno'], 'nico', 'Alejandro Gómez', '982 334 120', 'online'],
  [0, 900, ['corte'], 'juanma', 'Carlos Ayala', '', 'counter'],
  [0, 1020, ['nino'], 'fede', 'Mateo Duarte', '983 210 554', 'online'],
  [0, 1110, ['barba'], 'leo', 'Fernando Ortiz', '971 889 001', 'online'],
  [1, 630, ['afeitado'], 'juanma', 'Jorge Villalba', '984 120 330', 'online'],
  [1, 840, ['color'], 'fede', 'Sebastián Rojas', '985 667 210', 'online'],
  [1, 960, ['corte', 'barba'], 'nico', 'Luis Giménez', '', 'counter'],
  [2, 720, ['fade'], 'nico', 'Andrés Cáceres', '991 223 400', 'online'],
  [2, 1080, ['combo'], 'leo', 'Pedro Insfrán', '976 554 321', 'online'],
  [3, 660, ['corte'], 'fede', 'Nicolás Báez', '981 777 102', 'online'],
  [4, 1140, ['fade', 'barba'], 'nico', 'Emiliano Recalde', '982 909 818', 'online'],
];
