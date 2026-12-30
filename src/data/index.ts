import type { PublicApi } from './api';
import { createHttpApi } from './http';

let client: PublicApi | null = null;

/** Datos de las páginas del cliente: la base real, a través del servidor. */
export function getApi(): PublicApi {
  return (client ??= createHttpApi());
}

export type { ApiClient, PublicApi } from './api';
