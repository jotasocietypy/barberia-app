import { ApiError } from '../../core/types';
import type { AdminSnapshot, PublicSite } from '../../core/types';
import { RULES } from './rules';
import { SEED_TEAM } from './seed';
import { weekHours } from './schedule';
import { getState, persistAdmin } from './store';
import { clone } from './util';

export async function getAdmin(): Promise<AdminSnapshot> {
  return clone(getState().admin);
}

export async function saveAdmin(snapshot: AdminSnapshot): Promise<void> {
  if (!snapshot.team.every((b) => b.hours?.length === 7)) throw new ApiError('invalid', 'Los horarios del equipo no son válidos.');
  if (snapshot.config.coverPhotoIds.length !== 4) throw new ApiError('invalid', 'La portada necesita 4 fotos.');
  const st = getState();
  // Un barbero con historial no se elimina (en la base real lo impiden las claves foráneas): se desactiva.
  for (const b of st.admin.team) {
    if (!snapshot.team.some((x) => x.id === b.id) && hasHistory(b.id)) {
      throw new ApiError('invalid', `No se puede eliminar a ${b.name}: tiene turnos o movimientos de caja. Desactivalo.`);
    }
  }
  // Se guarda solo lo editable por el dueño; los módulos los define la plataforma, no el panel.
  const next: AdminSnapshot = { ...clone(snapshot), modules: st.admin.modules };
  // Las fotos subidas que ya no se usan en servicios ni en la portada se descartan.
  const used = new Set([...next.services.flatMap((s) => s.photoIds), ...next.config.coverPhotoIds]);
  const images = Object.fromEntries(Object.entries(st.images).filter(([id]) => used.has(id)));
  if (!persistAdmin(next, images)) {
    throw new ApiError('storage_full', 'No se pudo guardar: este navegador no tiene lugar. Probá quitando alguna foto.');
  }
  st.admin = next;
  st.images = images;
}

/** Turnos o movimientos de caja del barbero. Los de la demo (relleno diario) son de los 4 barberos de fábrica. */
function hasHistory(barberId: string): boolean {
  const st = getState();
  return (
    SEED_TEAM.some((b) => b.id === barberId) ||
    st.appointments.some((a) => a.barberId === barberId) ||
    st.movements.some((m) => m.barberId === barberId)
  );
}

export async function barberHasHistory(barberId: string): Promise<boolean> {
  return hasHistory(barberId);
}

export async function getSite(): Promise<PublicSite> {
  const a = getState().admin;
  const admin = clone(a);
  return {
    business: admin.business,
    config: admin.config,
    shopWhatsapp: admin.shopWhatsapp,
    categories: admin.categories,
    services: admin.services.filter((s) => s.active),
    barbers: admin.team.filter((b) => b.active).map((b) => ({ id: b.id, name: b.name, specialty: b.specialty })),
    weekHours: weekHours(),
    rules: { ...RULES },
  };
}
