import type { ApiClient } from './api';
import { createMockApi } from './mock';

let client: ApiClient | null = null;

/** Datos del panel: todavía los de prueba del navegador (paso 5, partes 2 y 3: pasan a la base real). */
export function getPanelApi(): ApiClient {
  return (client ??= createMockApi());
}
