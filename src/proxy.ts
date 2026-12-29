import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { authEnv, hasSessionCookie, sessionCookieOptions } from '@/server/auth/config';

/**
 * Corre en el servidor antes de /panel, /ingresar y /cuenta (en Next 16 el "middleware" se llama "proxy"):
 *  1. Renueva la sesión si el token venció y reescribe la cookie HttpOnly (las páginas del servidor no pueden).
 *  2. Control rápido: sin sesión, /panel manda a /ingresar.
 * El control completo (rol, barbería, cuenta activa) lo hace la página con `requirePanelAccess`, y la
 * protección de los datos la hace la base. Esto es solo el primer filtro.
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const env = authEnv();
  let signedIn = false;

  if (env && hasSessionCookie(request.cookies.getAll().map((c) => c.name))) {
    const opts = sessionCookieOptions(request.headers.get('host'));
    const supabase = createServerClient(env.url, env.anonKey, {
      cookieOptions: opts,
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (list) => {
          for (const { name, value } of list) request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const { name, value, options } of list) response.cookies.set(name, value, { ...options, ...opts });
        },
      },
    });
    const { data } = await supabase.auth.getUser();
    signedIn = !!data.user;
  }

  if (!signedIn && request.method === 'GET' && request.nextUrl.pathname.startsWith('/panel')) {
    const to = request.nextUrl.clone();
    to.pathname = '/ingresar';
    to.search = '';
    to.searchParams.set('next', request.nextUrl.pathname + request.nextUrl.search);
    const redirect = NextResponse.redirect(to);
    // Si Auth dio la sesión por terminada, que también se borre la cookie vieja.
    for (const c of response.cookies.getAll()) redirect.cookies.set(c);
    return redirect;
  }
  return response;
}

export const config = {
  matcher: ['/panel/:path*', '/ingresar/:path*', '/cuenta/:path*'],
};
