import { ApiError } from '../../core/types';
import type { AdminSnapshot, PublicSite } from '../../core/types';
import { RULES } from './rules';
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
