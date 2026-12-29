import 'server-only';
import { createHash } from 'node:crypto';

/** Etiqueta de la cuenta para la marca del equipo: un resumen corto e irreversible de su id. */
export const accountTag = (userId: string): string => createHash('sha256').update(`equipo:${userId}`).digest('hex').slice(0, 16);
