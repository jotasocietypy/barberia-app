/**
 * ÚNICO lugar donde se decide de qué barbería se trata.
 *
 * Orden de resolución (docs/REQUISITOS-BACKEND.md):
 *  1. Subdominio del host:  filo.dominio.com  /  filo.localhost:3000  → "filo"
 *  2. Ruta `/b/<slug>`        (despliegues de prueba sin dominio; todavía no habilitada)
 *  3. Variable de entorno `NEXT_PUBLIC_DEFAULT_TENANT` (por defecto "filo")
 *
 * En el paso 1 solo existe la barbería de prueba, así que el resultado todavía no cambia datos:
 * el mock la ignora. Se deja resuelta para que el paso 2 (base de datos) solo tenga que usarla.
 */

const RESERVED = new Set(['www', 'admin', 'api', 'app', 'soporte', 'staging', 'mail', 'plataforma']);

export function tenantFromHost(host: string | undefined | null): string | null {
  if (!host) return null;
  const name = host.split(':')[0].toLowerCase();
  const parts = name.split('.');
  // localhost → ['localhost'] (sin subdominio); filo.localhost → ['filo','localhost']
  if (parts.length < 2) return null;
  const sub = parts[0];
  if (RESERVED.has(sub)) return null;
  // dominio.com → ['dominio','com'] no tiene subdominio; filo.dominio.com sí.
  if (parts[parts.length - 1] !== 'localhost' && parts.length < 3) return null;
  return sub;
}

export function resolveTenantSlug(host?: string | null): string {
  return tenantFromHost(host) ?? process.env.NEXT_PUBLIC_DEFAULT_TENANT ?? 'filo';
}

/** En el navegador: resuelve con el host actual. */
export function currentTenantSlug(): string {
  return resolveTenantSlug(typeof window === 'undefined' ? null : window.location.host);
}
