/**
 * Pruebas del servidor de reservas contra la base LOCAL (Docker). Se corren con `npm run db:test`.
 *
 * Crean una barbería de prueba propia (zona America/Asuncion, barberos que atienden todo el día para no
 * depender de la hora) y la borran al terminar. Nunca corren contra la nube: si la URL no es local, se cortan.
 * Las claves son las de demostración de la base local: se leen de `supabase status`, no se guardan en el repo.
 */
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { after, before, test } from 'node:test';
import { ApiError, type ApiErrorCode } from '@/core/types';
import { bookingService, type BookingService } from './booking';
import { hashCode } from './code';
import { createServiceDb, type Db } from './db';

const TZ = 'America/Asuncion';
const CORTE_MIN = 30;

function localEnv(): { url: string; key: string } {
  let url = process.env.SUPABASE_URL;
  let key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    const out = execSync('npx supabase status -o env', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    const read = (name: string) => new RegExp(`^${name}="?([^"\\r\\n]+)"?`, 'm').exec(out)?.[1];
    url = read('API_URL');
    key = read('SERVICE_ROLE_KEY');
  }
  if (!url || !key) throw new Error('No se pudo leer la base local. ¿Está levantada? (npm run db:up)');
  if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url)) {
    throw new Error(`Estas pruebas solo corren contra la base local, no contra ${url}.`);
  }
  return { url, key };
}

/** 'YYYY-MM-DD' en la zona de la barbería, `days` días desde hoy. */
const dayKey = (days: number): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date(Date.now() + days * 86_400_000));

async function rejectsWith(promise: Promise<unknown>, code: ApiErrorCode): Promise<ApiError> {
  try {
    await promise;
  } catch (e) {
    assert.ok(e instanceof ApiError, `se esperaba ApiError('${code}') y llegó: ${String(e)}`);
    assert.equal(e.code, code, e.message);
    return e;
  }
  assert.fail(`se esperaba ApiError('${code}') y no hubo error`);
}

let db: Db;
let svc: BookingService;
let tenant = '';
let nico = '';
let leo = '';
let corte = '';
const D = dayKey(3);
const PHONE = { countryId: 'PY', phone: '0981 123-456' };

let tel = 0;
/** Reserva con un teléfono distinto cada vez (salvo que se indique uno), para no chocar con el límite. */
const book = (barberId: string, start: number, who?: { countryId: string; phone: string }, date = D) =>
  svc.createBooking(tenant, {
    serviceIds: [corte], barberId, date, start, customerName: 'Cliente de prueba',
    ...(who ?? { countryId: 'PY', phone: `0983${String(++tel).padStart(6, '0')}` }),
  });
const isFree = async (barberId: string, start: number, ignoreAppointmentCode?: string) =>
  (await svc.getAvailability(tenant, { date: D, barberId, serviceIds: [corte], ignoreAppointmentCode })).slots.find(
    (s) => s.start === start,
  )?.free;

before(async () => {
  const env = localEnv();
  db = createServiceDb(env.url, env.key);
  svc = bookingService(db);
  const slug = `prueba-${Math.random().toString(36).slice(2, 10)}`;
  const t = await db.from('tenants').insert({ slug, name: 'Barbería de prueba', timezone: TZ }).select('id').single();
  if (t.error) throw t.error;
  tenant = t.data.id;
  const b = await db.from('barbers').insert([
    { tenant_id: tenant, name: 'Nico', position: 0 },
    { tenant_id: tenant, name: 'Leo', position: 1 },
  ]).select('id, name');
  if (b.error) throw b.error;
  nico = b.data.find((x) => x.name === 'Nico')!.id;
  leo = b.data.find((x) => x.name === 'Leo')!.id;
  const hours = b.data.flatMap((x) =>
    [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ barber_id: x.id, tenant_id: tenant, weekday, is_open: true, open_min: 0, close_min: 1440 })),
  );
  const h = await db.from('barber_hours').insert(hours);
  if (h.error) throw h.error;
  // Los feriados se abren a propósito: si no, las pruebas fallarían cuando alguna de sus fechas cae en uno.
  const o = await db.from('day_openings').insert(Array.from({ length: 65 }, (_, i) => ({ tenant_id: tenant, date: dayKey(i - 2) })));
  if (o.error) throw o.error;
  const s = await db.from('services').insert({ tenant_id: tenant, name: 'Corte', minutes: CORTE_MIN, price: 50000 }).select('id').single();
  if (s.error) throw s.error;
  corte = s.data.id;
});

after(async () => {
  if (tenant) await db.from('tenants').delete().eq('id', tenant);
});

test('días con atención: de hoy en adelante', async () => {
  const days = await svc.getOpenDays(tenant, { barberId: 'any', from: dayKey(-2), to: dayKey(5) });
  assert.equal(days[0], dayKey(0), 'no ofrece días pasados');
  assert.ok(days.includes(D));
});

let firstCode = '';
test('reservar de punta a punta: el horario se toma al confirmar', async () => {
  assert.equal(await isFree(nico, 600), true);
  const appt = await svc.createBooking(tenant, {
    serviceIds: [corte], barberId: nico, date: D, start: 600, customerName: '  Juan  ', ...PHONE,
  });
  assert.match(appt.code, /^[a-z2-9]{20}$/);
  assert.deepEqual(
    { status: appt.status, barberName: appt.barberName, date: appt.date, start: appt.start, totalPrice: appt.totalPrice, canCancel: appt.canCancel },
    { status: 'confirmed', barberName: 'Nico', date: D, start: 600, totalPrice: 50000, canCancel: true },
  );
  assert.deepEqual(appt.lines, [{ serviceId: corte, name: 'Corte', price: 50000, minutes: 30 }]);
  assert.equal(await isFree(nico, 600), false, 'ya no se ofrece');
  assert.equal((await svc.getAppointmentByCode(tenant, appt.code))?.customerName, 'Juan');

  const row = await db.from('appointments').select('*').eq('code_hash', hashCode(appt.code)).single();
  assert.equal(row.data?.customer_whatsapp, '595981123456', 'teléfono normalizado con código de país');
  assert.equal(row.data?.customer_phone, '981123456');
  assert.ok(!JSON.stringify(row.data).includes(appt.code), 'la base guarda el hash, nunca el código');
  firstCode = appt.code;
});

test('cinco personas confirman el mismo horario a la vez: gana una sola', async () => {
  const tries = await Promise.allSettled(Array.from({ length: 5 }, () => book(nico, 660)));
  const won = tries.filter((t) => t.status === 'fulfilled');
  const lost = tries.filter((t): t is PromiseRejectedResult => t.status === 'rejected');
  assert.equal(won.length, 1);
  assert.equal(lost.length, 4);
  for (const l of lost) assert.ok(l.reason instanceof ApiError && l.reason.code === 'slot_taken', String(l.reason));
});

test('"el primero libre" pasa al barbero que está libre', async () => {
  // Segundo turno activo con el mismo teléfono: se permite.
  const appt = await book('any', 600, PHONE);
  assert.equal(appt.barberId, leo);
  assert.equal(appt.barberName, 'Leo');
});

test('máximo 2 turnos activos por teléfono', async () => {
  const err = await rejectsWith(book(nico, 720, PHONE), 'limit_reached');
  assert.match(err.message, /2 turnos activos/);
  assert.equal(await isFree(nico, 720), true, 'la reserva rechazada no ocupa el horario');
});

test('el enlace: código desconocido, cancelar y horario liberado', async () => {
  assert.equal(await svc.getAppointmentByCode(tenant, 'abcdefghjkmnpqrstuvw'), null);
  assert.equal(await svc.getAppointmentByCode(tenant, '../../etc'), null);
  const cancelled = await svc.cancelByCode(tenant, firstCode);
  assert.equal(cancelled.status, 'cancelled');
  assert.equal(cancelled.canCancel, false);
  assert.equal(await isFree(nico, 600), true);
  await rejectsWith(svc.cancelByCode(tenant, firstCode), 'not_allowed');
});

test('reprogramar: mismo enlace, atómico, y el turno propio no se bloquea a sí mismo', async () => {
  const { code } = await book(nico, 780);
  assert.equal(await isFree(nico, 795), false, 'sin indicar el turno propio, 13:15 se ve ocupado');
  assert.equal(await isFree(nico, 795, code), true, 'indicándolo, se puede mover 15 minutos');
  const moved = await svc.rescheduleByCode(tenant, code, { barberId: nico, date: D, start: 795 });
  assert.deepEqual({ start: moved.start, count: moved.rescheduleCount }, { start: 795, count: 1 });

  await book(nico, 900);
  await rejectsWith(svc.rescheduleByCode(tenant, code, { barberId: nico, date: D, start: 900 }), 'slot_taken');
  assert.equal((await svc.getAppointmentByCode(tenant, code))?.start, 795, 'si el nuevo está ocupado, conserva el suyo');
});

test('errores de datos con mensajes en español', async () => {
  await rejectsWith(book(nico, 600, { countryId: 'PY', phone: '12' }), 'invalid');
  await rejectsWith(book(nico, 600, { countryId: 'XX', phone: '0981123456' }), 'invalid');
  await rejectsWith(svc.createBooking(tenant, { serviceIds: ['no-es-un-id'], barberId: nico, date: D, start: 600, customerName: 'X', ...PHONE }), 'invalid');
  await rejectsWith(book(nico, 600, undefined, '2027-02-30'), 'invalid');
  await rejectsWith(book(nico, 607), 'invalid');
  const otro = await rejectsWith(
    svc.createBooking(tenant, { serviceIds: ['00000000-0000-4000-8000-000000000000'], barberId: nico, date: D, start: 600, customerName: 'X', ...PHONE }),
    'invalid',
  );
  assert.match(otro.message, /servicio/);
  const tarde = await rejectsWith(book(nico, 600, undefined, dayKey(-1)), 'too_soon');
  assert.match(tarde.message, /anticipación/);
  await rejectsWith(book(nico, 600, undefined, dayKey(60)), 'too_far');
  await rejectsWith(svc.cancelByCode(tenant, 'abcdefghjkmnpqrstuvw'), 'not_found');
});
