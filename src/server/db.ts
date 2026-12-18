import 'server-only';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/data/supabase/database.types';

export type Db = SupabaseClient<Database>;

/**
 * Cliente de la base con la CLAVE DE SERVICIO: salta RLS y puede ejecutar las funciones de reserva.
 * Solo existe en el servidor: el `import 'server-only'` de arriba hace fallar el build si alguien
 * lo importa desde una pantalla. La clave nunca lleva el prefijo NEXT_PUBLIC_.
 * No guarda sesión (ni en localStorage ni en ningún lado): cada pedido es independiente.
 */
export function createServiceDb(
  url = process.env.SUPABASE_URL,
  serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY,
): Db {
  if (!url || !serviceKey) {
    throw new Error('Faltan SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY: copiá .env.example a .env.local y completalas.');
  }
  return createClient<Database>(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

let shared: Db | null = null;

/** Cliente compartido del servidor (se crea la primera vez que se usa). */
export const serviceDb = (): Db => (shared ??= createServiceDb());
