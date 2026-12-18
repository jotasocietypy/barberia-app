import 'server-only';
import { ApiError } from '@/core/types';
import type { Db } from './db';
import { fromDbError } from './errors';

/**
 * De slug (el subdominio, que resuelve `src/lib/tenant.ts`) a id de barbería.
 * Se guarda en memoria un minuto: el slug no cambia nunca (la base lo impide) y así no se consulta en cada pedido.
 * El estado (al día / suspendida) NO se guarda acá: lo controla la base en cada operación.
 */
const TTL_MS = 60_000;
const cache = new Map<string, { id: string; at: number }>();

export async function tenantIdBySlug(db: Db, slug: string): Promise<string> {
  const hit = cache.get(slug);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.id;
  const { data, error } = await db.from('tenants').select('id').eq('slug', slug).maybeSingle();
  if (error) throw fromDbError(error);
  if (!data) throw new ApiError('not_found', 'No encontramos esta barbería.');
  cache.set(slug, { id: data.id, at: Date.now() });
  return data.id;
}
