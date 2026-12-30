/** Datos públicos y correo del enlace, contra la base LOCAL (ver booking.test.ts). */
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { after, before, test } from 'node:test';
import { ApiError } from '@/core/types';
import { bookingService } from './booking';
import { sendAppointmentLink } from './booking-mail';
import { createServiceDb, type Db } from './db';
import { loadSite } from './site';

const TZ = 'America/Asuncion';
const slug = `prueba-${Math.random().toString(36).slice(2, 10)}`;
const dayKey = (days: number) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date(Date.now() + days * 86_400_000));
const weekday = new Date(`${dayKey(0)}T00:00:00Z`).getUTCDay();

let db: Db;
let tenant = '';
let nico = '';
let corte = '';

before(async () => {
  const out = execSync('npx supabase status -o env', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  const read = (name: string) => new RegExp(`^${name}="?([^"\\r\\n]+)"?`, 'm').exec(out)?.[1] ?? '';
  const url = read('API_URL');
  if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url)) throw new Error('Estas pruebas solo corren contra la base local.');
  process.env.SUPABASE_URL = url; // para que el correo vaya a Mailpit
  delete process.env.RESEND_API_KEY;
  process.env.SUPABASE_SERVICE_ROLE_KEY = read('SERVICE_ROLE_KEY');
  db = createServiceDb();

  const t = await db.from('tenants').insert({ slug, name: 'Barbería de prueba', timezone: TZ }).select('id').single();
  if (t.error) throw t.error;
  tenant = t.data.id;
  const b = await db.from('barbers').insert([
    { tenant_id: tenant, name: 'Nico', commission_pct: 45, active: true, position: 0 },
    { tenant_id: tenant, name: 'Se fue', commission_pct: 0, active: false, position: 1 },
  ]).select('id, name');
  if (b.error) throw b.error;
  nico = b.data.find((x) => x.name === 'Nico')!.id;
  const h = await db.from('barber_hours').insert(
    [0, 1, 2, 3, 4, 5, 6].map((d) => ({ barber_id: nico, tenant_id: tenant, weekday: d, is_open: true, open_min: 0, close_min: 1440 })),
  );
  if (h.error) throw h.error;
  // Los feriados se abren a propósito, para que las pruebas no dependan del día en que se corren.
  const o = await db.from('day_openings').insert(Array.from({ length: 8 }, (_, i) => ({ tenant_id: tenant, date: dayKey(i) })));
  if (o.error) throw o.error;
  const s = await db.from('services').insert([
    { tenant_id: tenant, name: 'Corte', minutes: 60, price: 50000, active: true },
    { tenant_id: tenant, name: 'Oculto', minutes: 30, price: 1, active: false },
  ]).select('id, name');
  if (s.error) throw s.error;
  corte = s.data.find((x) => x.name === 'Corte')!.id;
});

after(async () => {
  if (tenant) await db.from('tenants').delete().eq('id', tenant);
});

test('datos públicos: solo lo activo y nada interno', async () => {
  const site = await loadSite(db, slug);
  assert.deepEqual(site.services.map((s) => s.name), ['Corte']);
  assert.deepEqual(site.barbers, [{ id: nico, name: 'Nico', specialty: '' }]);
  assert.ok(!/commission|comisi/.test(JSON.stringify(site.barbers)), 'no sale la comisión');
  assert.deepEqual(site.weekHours[weekday], { on: true, open: 0, close: 1440 });
});

test('datos públicos: si hoy hay un cierre, figura cerrado', async () => {
  await db.from('closures').insert({ tenant_id: tenant, kind: 'other', starts_on: dayKey(0), ends_on: dayKey(0) });
  const site = await loadSite(db, slug);
  assert.equal(site.weekHours[weekday].on, false);
  assert.equal(site.weekHours[(weekday + 1) % 7].on, true);
});

test('reprogramar: usa la duración guardada aunque el servicio se haya desactivado', async () => {
  const svc = bookingService(db);
  const date = dayKey(4);
  const { code } = await svc.createBooking(tenant, {
    serviceIds: [corte], barberId: nico, date, start: 600, customerName: 'Ana', countryId: 'PY', phone: '0981555444',
  });
  await db.from('services').update({ active: false }).eq('id', corte);
  const { slots } = await svc.getAvailability(tenant, { date, barberId: nico, serviceIds: [], ignoreAppointmentCode: code });
  assert.equal(slots.at(-1)?.start, 1440 - 60);
  assert.equal((await svc.rescheduleByCode(tenant, code, { barberId: nico, date, start: 660 })).start, 660);
  await db.from('services').update({ active: true }).eq('id', corte);
});

test('correo del enlace: llega, no lleva el nombre escrito y se limita', async () => {
  const svc = bookingService(db);
  const a = await svc.createBooking(tenant, {
    serviceIds: [corte], barberId: nico, date: dayKey(5), start: 600, customerName: 'VISITA MI SITIO', countryId: 'PY', phone: '0981555333',
  });
  const email = `${slug}@cliente.test`;
  const brand = { name: 'Barbería de prueba', color: '#ff5a1f' };
  const send = () => sendAppointmentLink(db, a, email, brand, 'http://filo.localhost:3000');
  assert.equal(await send(), 'sent');
  assert.equal(await send(), 'limited');

  const mailpit = 'http://127.0.0.1:54324/api/v1';
  const found = await (await fetch(`${mailpit}/search?query=${encodeURIComponent(`to:${email}`)}`)).json();
  assert.equal(found.messages.length, 1);
  const message = await (await fetch(`${mailpit}/message/${found.messages[0].ID}`)).json();
  assert.ok(message.Text.includes(`/turno/${a.code}`));
  assert.ok(!message.HTML.includes('VISITA MI SITIO') && !message.Text.includes('VISITA MI SITIO'));
  const keys = await db.from('mail_sends').select('key');
  assert.ok(!JSON.stringify(keys.data).includes(email), 'la base no guarda el correo');
});

test('barbería suspendida o inexistente', async () => {
  await db.from('tenants').update({ status: 'suspended' }).eq('id', tenant);
  await assert.rejects(loadSite(db, slug), (e) => e instanceof ApiError && e.code === 'closed');
  await assert.rejects(loadSite(db, 'no-existe-esta'), (e) => e instanceof ApiError && e.code === 'not_found');
});
