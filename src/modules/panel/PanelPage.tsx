'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { Modal } from '@/modules/shared/Modal';
import { useNavGuard } from '@/modules/shared/NavGuard';
import { PanelProvider, TABS, usePanel, type TabId } from './PanelProvider';
import { MovementModal } from './caja/MovementModal';
import { AgendaPane } from './agenda/AgendaPane';
import { CajaPane } from './caja/CajaPane';
import { ConfigPane } from './configuracion/ConfigPane';
import { EquipoPane } from './equipo/EquipoPane';
import { NegocioPane } from './negocio/NegocioPane';
import { ReportesPane } from './reportes/ReportesPane';
import { ResumenPane } from './resumen/ResumenPane';
import { ServiciosPane } from './servicios/ServiciosPane';

const PANES: Record<TabId, () => ReactNode> = {
  resumen: () => <ResumenPane />,
  agenda: () => <AgendaPane />,
  caja: () => <CajaPane />,
  equipo: () => <EquipoPane />,
  servicios: () => <ServiciosPane />,
  reportes: () => <ReportesPane />,
  negocio: () => <NegocioPane />,
  config: () => <ConfigPane />,
};

export function PanelPage() {
  return (
    <PanelProvider>
      <PanelShell />
    </PanelProvider>
  );
}

function PanelShell() {
  const p = usePanel();
  const router = useRouter();
  const guard = useNavGuard();
  const tabsRef = useRef<HTMLDivElement>(null);

  const visibleTabs = TABS.filter((t) => !t.needsCash || p.modules.cash);
  const current = TABS.find((t) => t.id === p.tab) ?? TABS[0];

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  // La pestaña activa se mantiene a la vista en el celular.
  useEffect(() => {
    tabsRef.current?.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [p.tab]);

  const showBar = p.dirty || !!p.saveMessage;
  const leaveTo = guard.pendingHref;
  const closeLeave = () => guard.setPendingHref(null);
  const go = (href: string) => {
    guard.setPendingHref(null);
    router.push(href);
  };

  return (
    <section id="vPanel">
      <div className="hero">
        <h1 id="pH">{current.heading}</h1>
        <p id="pDate">{p.subtitle}</p>
      </div>
      <div className="pStick">
        <div className="ptabs" id="ptabs" aria-label="Secciones del panel" ref={tabsRef}>
          {visibleTabs.map((t) => (
            <button
              key={t.id}
              type="button"
              data-tab={t.id}
              className={p.tab === t.id ? 'on' : ''}
              aria-current={p.tab === t.id ? 'page' : undefined}
              onClick={() => p.setTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className={`svBar ${p.dirty ? 'dirty' : 'ok'}`} id="svBar" role="status" hidden={!showBar}>
          <span id="svMsg" className={p.saveMessage.startsWith('No') ? 'err' : ''}>
            {p.saveMessage || 'Cambios sin guardar'}
          </span>
          <button className="btn ghost" id="svDis" type="button" hidden={!p.dirty} onClick={p.discard}>Descartar</button>
          <button className="btn" id="svOk" type="button" hidden={!p.dirty} onClick={() => void p.save()}>Guardar</button>
        </div>
      </div>
      <main>
        <div className="pane" data-pane={p.tab}>
          {PANES[p.tab]()}
        </div>
      </main>

      {p.movementPreset && (
        <MovementModal preset={p.movementPreset} onClose={p.closeMovement} onSaved={() => { p.closeMovement(); p.bump(); }} />
      )}

      <Modal open={leaveTo !== null} onClose={closeLeave} id="mLeave" labelledBy="lvT">
        <div className="ticket aForm">
          <div className="top">
            <h3 id="lvT">Cambios sin guardar</h3>
            <div>Hiciste cambios en el panel que todavía no guardaste.</div>
          </div>
          <div className="act">
            <button className="btn" id="lvSave" type="button" onClick={async () => { if (await p.save()) go(leaveTo!); else closeLeave(); }}>
              Guardar y salir
            </button>
            <button className="btn ghost" id="lvDis" type="button" onClick={() => { p.discard(); go(leaveTo!); }}>
              Salir sin guardar
            </button>
            <button className="btn ghost" id="lvStay" type="button" onClick={closeLeave}>Seguir editando</button>
          </div>
        </div>
      </Modal>
    </section>
  );
}
