'use client';

import { useEffect, useRef, useState, useTransition, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import type { PanelAccess } from '@/core/types';
import { setSupportEdit } from '@/server/auth/account-actions';
import { signOut } from '@/server/auth/actions';
import { ConfirmDialog } from '@/modules/shared/ConfirmDialog';
import { Modal } from '@/modules/shared/Modal';
import { useNavGuard } from '@/modules/shared/NavGuard';
import { EDIT_TABS, PanelProvider, TABS, usePanel, type TabId } from './PanelProvider';
import { PanelDataProvider } from './PanelDataProvider';
import { MovementModal } from './caja/MovementModal';
import { AgendaPane } from './agenda/AgendaPane';
import { CajaPane } from './caja/CajaPane';
import { ConfigPane } from './configuracion/ConfigPane';
import { CuentaPane } from './cuenta/CuentaPane';
import { SessionWatch } from './SessionWatch';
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
  cuenta: () => <CuentaPane />,
};

/** Destino especial del aviso "Cambios sin guardar": salir de la cuenta. */
const SIGN_OUT = '#salir';

export function PanelPage({ access }: { access: PanelAccess }) {
  return (
    <PanelDataProvider>
      <PanelProvider access={access}>
        <PanelShell />
      </PanelProvider>
    </PanelDataProvider>
  );
}

function PanelShell() {
  const p = usePanel();
  const router = useRouter();
  const guard = useNavGuard();
  const tabsRef = useRef<HTMLDivElement>(null);
  const [leaving, startLeaving] = useTransition();
  const [askEdit, setAskEdit] = useState(false);
  const [switching, startSwitching] = useTransition();
  // Modo soporte: activar o terminar la edición y volver a pedir el acceso al servidor.
  const switchEdit = (minutes: 0 | 30) =>
    startSwitching(async () => {
      await setSupportEdit(minutes);
      router.refresh();
    });

  const { access, visibleTabs } = p;
  const current = TABS.find((t) => t.id === p.tab) ?? TABS[0];
  const blocked = visibleTabs.length === 0;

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
  const exit = () => startLeaving(() => signOut());
  const go = (href: string) => {
    guard.setPendingHref(null);
    if (href === SIGN_OUT) exit();
    else router.push(href);
  };
  // Salir con cambios sin guardar pregunta primero (la misma ventana que al irse a otra página).
  const askExit = () => (p.dirty ? guard.setPendingHref(SIGN_OUT) : exit());

  return (
    <section id="vPanel">
      <div className="hero">
        <h1 id="pH">{blocked ? 'Panel' : current.heading}</h1>
        {blocked ? null : <p id="pDate">{p.subtitle}</p>}
        <div className="pWho">
          <span>
            {access.barberName ?? access.email} · {access.roleName}
          </span>
          <button type="button" onClick={askExit} disabled={leaving}>
            {leaving ? 'Saliendo…' : 'Salir'}
          </button>
        </div>
        {access.isSupport ? (
          <div className={`supBar${p.readOnly ? '' : ' edit'}`} role="status">
            <b>Modo soporte</b>
            <span>
              {p.readOnly
                ? `Estás viendo el panel de ${access.tenantName} en solo lectura.`
                : 'Edición activada: los cambios se guardan de verdad. Se apaga sola a los 30 minutos.'}
            </span>
            <button className="btn ghost" type="button" disabled={switching} onClick={() => (p.readOnly ? setAskEdit(true) : switchEdit(0))}>
              {p.readOnly ? 'Activar edición' : 'Terminar edición'}
            </button>
          </div>
        ) : null}
      </div>
      {blocked ? (
        <main>
          <p className="note">
            {access.tenantUsable
              ? 'Tu cuenta todavía no tiene secciones habilitadas. Hablá con el dueño de la barbería.'
              : `El panel de ${access.tenantName} está suspendido. Comunicate con la plataforma para regularizarlo.`}
          </p>
        </main>
      ) : (
        <>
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
            {/* Se quita cuando el panel use la base real (paso 5, partes 2 y 3). */}
            {p.tab !== 'cuenta' && (
              <p className="note">
                Datos de prueba: esta sección todavía no muestra las reservas reales, y lo que cambies acá se guarda solo en este navegador.
              </p>
            )}
            <div className="pane" data-pane={p.tab}>
              {/* Modo soporte de solo lectura: las pestañas de edición se ven pero no se pueden tocar. */}
              <fieldset className="roFs" disabled={p.readOnly && EDIT_TABS.includes(p.tab)}>
                {PANES[p.tab]()}
              </fieldset>
            </div>
          </main>
        </>
      )}

      <SessionWatch tag={access.accountTag} paused={leaving} />

      {askEdit ? (
        <ConfirmDialog
          title="Activar edición"
          confirmLabel="Sí, activar"
          onClose={() => setAskEdit(false)}
          onConfirm={async () => {
            setAskEdit(false);
            switchEdit(30);
          }}
        >
          <p>
            Vas a poder cambiar datos de <b>{access.tenantName}</b> durante 30 minutos. Hacelo solo si el dueño te lo pidió.
          </p>
        </ConfirmDialog>
      ) : null}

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
