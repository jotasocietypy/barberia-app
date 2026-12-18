import 'server-only';
import { createHash, randomInt } from 'node:crypto';

/**
 * Código del enlace del turno (`/turno/<código>`). Lo genera el servidor con el generador seguro del sistema;
 * a la base solo llega su hash sha-256, nunca el código.
 * Mismo alfabeto que la maqueta (sin caracteres que se confunden: i, l, o, 0, 1). 20 caracteres ≈ 99 bits.
 */
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
const LENGTH = 20;

export const makeCode = (): string => Array.from({ length: LENGTH }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');

/** Hash sha-256 en hex, como lo guarda la base (`appointments.code_hash`). */
export const hashCode = (code: string): string => createHash('sha256').update(code, 'utf8').digest('hex');

/** Filtro barato antes de consultar la base: un código con otra forma no existe. Acepta los de la maqueta (16). */
export const looksLikeCode = (code: unknown): code is string => typeof code === 'string' && /^[a-z0-9]{10,40}$/.test(code);
