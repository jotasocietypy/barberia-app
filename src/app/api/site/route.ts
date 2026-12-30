import { requestSlug } from '@/server/auth/session';
import { serviceDb } from '@/server/db';
import { errorResponse } from '@/server/public-api';
import { loadSite } from '@/server/site';

/** Datos públicos de la barbería del subdominio. Iguales para todos: Vercel los guarda 1 minuto por dirección. */
export async function GET() {
  try {
    const data = await loadSite(serviceDb(), await requestSlug());
    return Response.json({ data }, { headers: { 'Cache-Control': 'public, max-age=0, s-maxage=60' } });
  } catch (e) {
    return errorResponse(e);
  }
}
