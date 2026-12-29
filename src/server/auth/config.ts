/**
 * Configuración de la sesión del panel, compartida por el proxy (src/proxy.ts) y las páginas del servidor.
 * Sin `import 'server-only'` porque el proxy también la usa; igual no tiene nada secreto ni va al navegador.
 *
 * REGLA FIJA (docs/REQUISITOS-BACKEND.md): el token de sesión NUNCA se guarda en localStorage ni en
 * sessionStorage. Vive en una cookie HttpOnly (el JavaScript de la página no la puede leer) y Secure
 * (solo viaja por https). La escribe y la lee únicamente el servidor, con @supabase/ssr.
 */

/** Hosts de la PC propia (http://filo.localhost:3000): ahí no hay https. */
export function isLocalHost(host: string | null | undefined): boolean {
  const name = (host ?? '').split(':')[0].toLowerCase();
  return name === 'localhost' || name.endsWith('.localhost') || name === '127.0.0.1';
}

/**
 * Opciones de la cookie de sesión. `secure` va siempre, salvo en la PC propia (http://…localhost), donde
 * no hay https. Sin `domain`: la cookie queda atada al subdominio, así cada barbería tiene su propia sesión.
 */
export function sessionCookieOptions(host: string | null | undefined) {
  return { path: '/', sameSite: 'lax' as const, httpOnly: true, secure: !isLocalHost(host) };
}

/** Dirección y clave pública de Supabase (solo del servidor: sin el prefijo NEXT_PUBLIC_). null si faltan. */
export function authEnv(): { url: string; anonKey: string } | null {
  const url = process.env.SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY;
  return url && anonKey ? { url, anonKey } : null;
}

/** Adónde volver después de ingresar. Solo rutas del panel: evita usar el ingreso para mandar a otro sitio. */
export function safeNext(value: unknown): string {
  return typeof value === 'string' && /^\/panel(?:[/?#]|$)/.test(value) && !value.includes('//') ? value : '/panel';
}

/** ¿Hay alguna cookie de sesión de Supabase? (Si no hay, no vale la pena preguntarle a Auth.) */
export function hasSessionCookie(names: string[]): boolean {
  return names.some((n) => n.startsWith('sb-') && n.includes('-auth-token'));
}
