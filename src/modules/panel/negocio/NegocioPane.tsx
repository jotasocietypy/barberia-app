'use client';

import type { Business, ShopDayHours } from '@/core/types';
import { useSite } from '@/modules/shared/AppProviders';
import { usePanel, usePanelSubtitle } from '../PanelProvider';
import { BusinessForm } from './BusinessForm';
import { FooterEditor } from './FooterEditor';
import { PublicPreview } from './PublicPreview';

const CLOSED: ShopDayHours = { on: false, open: 0, close: 0 };

export function NegocioPane() {
  const { draft, edit } = usePanel();
  const { site } = useSite();

  usePanelSubtitle('Lo que ven tus clientes en la página de reservas');

  if (!draft) return <p className="note">Cargando…</p>;

  const weekHours = site?.weekHours ?? [];
  const patchBusiness = (apply: (b: Business) => void) => edit((d) => apply(d.business));

  return (
    <div className="adm2 cardsEq" style={{ marginTop: 0 }}>
      <BusinessForm
        business={draft.business}
        whatsapp={draft.shopWhatsapp}
        onBusiness={patchBusiness}
        onWhatsapp={(digits) => edit((d) => { d.shopWhatsapp = digits; })}
      />
      <PublicPreview business={draft.business} whatsapp={draft.shopWhatsapp} weekHours={weekHours} />
      <FooterEditor
        business={draft.business}
        whatsapp={draft.shopWhatsapp}
        today={weekHours[new Date().getDay()] ?? CLOSED}
        onBusiness={patchBusiness}
      />
    </div>
  );
}
