import type { CSSProperties } from 'react';

/** Mancha de tinta (forma orgánica) que usa la animación de entrada. */
export const INK_PATH =
  'M104 4c22 2 30 22 50 26 26 6 44 22 42 50-2 20-18 26-16 46 2 26-10 52-38 58-20 4-30-12-50-10-26 2-46 18-70-2C4 156 12 132 8 110 4 86-6 62 14 42 30 26 52 34 70 18 80 9 90 3 104 4z';

export interface InkBlob {
  left: string;
  top: string;
  z: string;
  delay: string;
  rotate: string;
  scale: string;
  duration: string;
  /** Color: el principal de la marca o el fondo de la portada. */
  fill: 'var(--or)' | 'var(--lBg)';
}

export const INK_BLOBS: InkBlob[] = [
  { left: '50%', top: '50%', z: '100vmax', delay: '.32s', rotate: '25deg', scale: '1.9', duration: '.95s', fill: 'var(--or)' },
  { left: '50%', top: '50%', z: '100vmax', delay: '.46s', rotate: '-18deg', scale: '1.9', duration: '.95s', fill: 'var(--lBg)' },
  { left: '22%', top: '30%', z: '60vmax', delay: '.55s', rotate: '40deg', scale: '2', duration: '.8s', fill: 'var(--lBg)' },
  { left: '80%', top: '72%', z: '60vmax', delay: '.6s', rotate: '-30deg', scale: '2', duration: '.8s', fill: 'var(--lBg)' },
  { left: '63%', top: '38%', z: '5vmax', delay: '.36s', rotate: '0deg', scale: '1', duration: '.25s', fill: 'var(--lBg)' },
  { left: '38%', top: '63%', z: '3.5vmax', delay: '.4s', rotate: '0deg', scale: '1', duration: '.25s', fill: 'var(--lBg)' },
  { left: '58%', top: '66%', z: '2.5vmax', delay: '.42s', rotate: '0deg', scale: '1', duration: '.25s', fill: 'var(--or)' },
  { left: '41%', top: '35%', z: '3vmax', delay: '.38s', rotate: '0deg', scale: '1', duration: '.25s', fill: 'var(--or)' },
];

/** Palabras sueltas que acompañan a los servicios en el letrero que se desplaza. */
export const MARQUEE_EXTRA_WORDS = ['Navaja', 'Toalla caliente', 'Tijera', 'Degradé'];
/** Duración (s) de cada fila del letrero. */
export const MARQUEE_SECONDS = [70, 56, 64, 60, 76];
/** Cuánto se mueve cada foto con el puntero (px). */
export const BLOB_PARALLAX = [38, -30, 26, -44];

/** Retardos de aparición de las 4 fotos (s). */
export const PHOTO_DELAYS = ['.2s', '.35s', '.5s', '.65s'];

export const cssVars = (vars: Record<string, string>): CSSProperties => vars as CSSProperties;
