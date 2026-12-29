/**
 * Pruebas del ingreso al panel contra la base LOCAL (Docker). Se corren con `npm run db:test`.
 * Usan las cuentas de prueba de supabase/seed.sql (solo existen en local). Nunca corren contra la nube.
 */
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { test } from 'node:test';
import { createClient } from '@supabase/supabase-js';
import { dbWithToken, loadPanelAccess, signInErrorMessage } from './access';
import { isLocalHost, safeNext, sessionCookieOptions } from './config';

const SEED_PASSWORD = 'filo-local-1234';

function localEnv(): { url: string; anonKey: string } {
  const out = execSync('npx supabase status -o env', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  const read = (name: string) => new RegExp(`^${name}="?([^"\\r\\n]+)"?`, 'm').exec(out)?.[1];
  const url = read('API_URL');
  const anonKey = read('ANON_KEY');
  if (!url || !anonKey) throw new Error('No se pudo leer la base local. ¿Está levantada? (npm run db:up)');
  if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url)) {
    throw new Error(`Estas pruebas solo corren contra la base local, no contra ${url}.`);
  }
  return { url, anonKey };
}

const env = localEnv();

/** Ingresa como lo hace la acción `signIn` (sin cookies) y devuelve el acceso a la barbería `slug`. */
async function accessOf(email: string, slug = 'filo') {
  const probe = createClient(env.url, env.anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await probe.auth.signInWithPassword({ email, password: SEED_PASSWORD });
  assert.equal(error, null, `no pudo ingresar ${email}`);
  try {
    return await loadPanelAccess(dbWithToken(env.url, env.anonKey, data.session!.access_token), slug, email);
  } finally {
    await probe.auth.signOut({ scope: 'local' });
  }
}

test('Cookie de sesión: siempre HttpOnly; Secure salvo en la PC propia (http://…localhost)', () => {
  assert.deepEqual(sessionCookieOptions('filo.localhost:3000'), { path: '/', sameSite: 'lax', httpOnly: true, secure: false });
  assert.equal(sessionCookieOptions('filo.midominio.com').secure, true);
  assert.equal(sessionCookieOptions(null).secure, true, 'sin host conocido, Secure por las dudas');
  assert.equal(isLocalHost('127.0.0.1:3000'), true);
  assert.equal(isLocalHost('localhost.evil.com'), false);
});

test('Después de ingresar solo se vuelve a rutas del panel (no a otro sitio)', () => {
  assert.equal(safeNext('/panel'), '/panel');
  assert.equal(safeNext('/panel?x=1'), '/panel?x=1');
  assert.equal(safeNext('https://otro.com'), '/panel');
  assert.equal(safeNext('//otro.com'), '/panel');
  assert.equal(safeNext('/panel//otro.com'), '/panel');
  assert.equal(safeNext('/panelito'), '/panel');
  assert.equal(safeNext(undefined), '/panel');
});

test('Dueño: entra a su barbería con todos los permisos', async () => {
  const a = await accessOf('owner@filo.test');
  assert.ok(a);
  assert.equal(a.roleCode, 'owner');
  assert.equal(a.roleName, 'Dueño');
  assert.equal(a.tenantName, 'Barbería Filo');
  assert.equal(a.tenantUsable, true);
  for (const p of ['agenda.view_all', 'business.manage', 'team.manage', 'users.manage', 'appointments.delete'] as const) {
    assert.ok(a.permissions.includes(p), `al dueño le falta ${p}`);
  }
});

test('Barbero: solo lo propio', async () => {
  const a = await accessOf('nico@filo.test');
  assert.ok(a);
  assert.equal(a.roleCode, 'barber');
  assert.equal(a.barberName, 'Nico');
  assert.ok(a.permissions.includes('agenda.view_own'));
  assert.ok(a.permissions.includes('appointments.mark_attendance'));
  for (const p of ['agenda.view_all', 'business.manage', 'appointments.cancel', 'appointments.create_counter', 'cash.charge'] as const) {
    assert.ok(!a.permissions.includes(p), `el barbero no debería tener ${p}`);
  }
});

test('Una cuenta no entra al panel de otra barbería', async () => {
  assert.equal(await accessOf('owner@filo.test', 'otra-barberia'), null);
});

test('Contraseña mal o correo inexistente: el mismo mensaje (no revela qué cuentas existen)', async () => {
  const probe = createClient(env.url, env.anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const wrong = await probe.auth.signInWithPassword({ email: 'owner@filo.test', password: 'no-es-esta-1234' });
  const missing = await probe.auth.signInWithPassword({ email: 'nadie@filo.test', password: 'no-es-esta-1234' });
  assert.equal(signInErrorMessage(wrong.error), 'Correo o contraseña incorrectos.');
  assert.equal(signInErrorMessage(missing.error), 'Correo o contraseña incorrectos.');
  assert.equal(signInErrorMessage({ status: 429, code: 'over_request_rate_limit' }), 'Demasiados intentos. Esperá unos minutos y probá de nuevo.');
});
