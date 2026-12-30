import 'server-only';
import { ApiError } from '@/core/types';
import type { LandingMode, PublicSite, ShopDayHours } from '@/core/types';
import type { Db } from './db';
import { fromDbError } from './errors';

/**
 * Datos públicos de la barbería (negocio, colores, servicios y barberos activos, horario). Se leen con la
 * clave de servicio, así que acá se elige columna por columna qué sale: nada de comisiones ni de reglas internas.
 */
export async function loadSite(db: Db, slug: string): Promise<PublicSite> {
  const tenant = await db.from('tenants').select('id, status, timezone, tenant_settings(*)').eq('slug', slug).maybeSingle();
  if (tenant.error) throw fromDbError(tenant.error);
  const t = tenant.data;
  const s = Array.isArray(t?.tenant_settings) ? t.tenant_settings[0] : t?.tenant_settings;
  if (!t || !s) throw new ApiError('not_found', 'No encontramos esta barbería.');
  if (t.status !== 'active' && t.status !== 'grace') {
    throw new ApiError('closed', 'La página de esta barbería no está disponible en este momento.');
  }

  const today = new Intl.DateTimeFormat('en-CA', { timeZone: t.timezone }).format(new Date());
  const [categories, services, barbers, todayWindow] = await Promise.all([
    db.from('categories').select('id, name').eq('tenant_id', t.id).order('position').order('id'),
    db.from('services').select('id, name, description, minutes, price, category_id, photo_ids, active')
      .eq('tenant_id', t.id).eq('active', true).is('deleted_at', null).order('position').order('id'),
    db.from('barbers').select('id, name, specialty, barber_hours(weekday, is_open, open_min, close_min)')
      .eq('tenant_id', t.id).eq('active', true).order('position').order('id'),
    db.rpc('shop_day_window', { p_tenant: t.id, p_date: today }),
  ]);
  const error = categories.error ?? services.error ?? barbers.error ?? todayWindow.error;
  if (error) throw fromDbError(error);

  // Horario del local: del primer barbero que abre al último que cierra.
  const hours = (barbers.data ?? []).flatMap((b) => b.barber_hours).filter((h) => h.is_open);
  const weekHours: ShopDayHours[] = [0, 1, 2, 3, 4, 5, 6].map((d) => {
    const day = hours.filter((h) => h.weekday === d);
    return day.length
      ? { on: true, open: Math.min(...day.map((h) => h.open_min)), close: Math.max(...day.map((h) => h.close_min)) }
      : { on: false, open: 0, close: 0 };
  });
  // El de hoy sale de la base, que además conoce feriados, cierres y días abiertos a propósito.
  const w = todayWindow.data?.[0];
  weekHours[new Date(`${today}T00:00:00Z`).getUTCDay()] = w ? { on: true, open: w.open_min, close: w.close_min } : { on: false, open: 0, close: 0 };

  return {
    business: {
      name: s.business_name,
      tagline: s.tagline,
      address: s.address,
      instagram: s.instagram,
      footerShowAddress: s.footer_show_address,
      footerShowToday: s.footer_show_today,
      footerShowInstagram: s.footer_show_instagram,
      footerShowWhatsapp: s.footer_show_whatsapp,
      footerText: s.footer_text,
    },
    config: {
      primaryColor: s.primary_color,
      darkColor: s.dark_color,
      headingFont: s.heading_font,
      bodyFont: s.body_font,
      landingMode: s.landing_mode as LandingMode,
      coverEnabled: s.cover_enabled,
      coverPhotoIds: s.cover_photo_ids,
    },
    shopWhatsapp: s.shop_whatsapp,
    categories: categories.data ?? [],
    services: (services.data ?? []).map((x) => ({
      id: x.id,
      name: x.name,
      description: x.description,
      minutes: x.minutes,
      price: Number(x.price),
      categoryId: x.category_id ?? '',
      photoIds: x.photo_ids,
      active: x.active,
    })),
    barbers: (barbers.data ?? []).map(({ id, name, specialty }) => ({ id, name, specialty })),
    weekHours,
    rules: {
      gridMinutes: s.grid_minutes,
      minLeadMinutes: s.min_lead_minutes,
      maxAdvanceDays: s.max_advance_days,
      maxReschedules: s.max_reschedules,
      cancelLeadMinutes: s.cancel_lead_minutes,
      cancelGraceMinutes: s.cancel_grace_minutes,
    },
  };
}
