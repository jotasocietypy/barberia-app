import type { ApiClient } from './api';
import { createMockApi } from './mock';

let client: ApiClient | null = null;

/**
 * Único punto donde se elige la implementación de la capa de datos.
 * Paso 1: mock en el navegador. Paso 3+: cliente HTTP contra la API real.
 */
export function getApi(): ApiClient {
  if (!client) client = createMockApi();
  return client;
}

export type { ApiClient } from './api';
