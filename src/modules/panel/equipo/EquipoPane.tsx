'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { defaultHours } from '@/core/constants';
import type { ActivityItem, Barber, DaySummary } from '@/core/types';
import { dateKey } from '@/lib/dates';
import { usePanelApi } from '@/modules/panel/PanelDataProvider';
import { ConfirmDialog } from '@/modules/shared/ConfirmDialog';
import { usePanel, usePanelSubtitle } from '../PanelProvider';
import { AccountsCard } from './AccountsCard';
import { ActivityList } from '../shared/ActivityList';
import { BarberCard } from './BarberCard';

// Vista de los barberos: tarjetas o lista. Es solo una preferencia de pantalla de este navegador
// (no hay nada privado). Sin elegir, con más de 4 barberos se muestra la lista.
type TeamView = 'cards' | 'list';
const VIEW_KEY = 'filo.eqView';
const viewListeners = new Set<() => void>();
const subscribeView = (fn: () => void) => {
  viewListeners.add(fn);
  return () => viewListeners.delete(fn);
};
const readView = (): TeamView | null => {
  try {
    const v = localStorage.getItem(VIEW_KEY);
    return v === 'cards' || v === 'list' ? v : null;
  } catch {
    return null;
  }
};
const saveView = (v: TeamView) => {
  try {
    localStorage.setItem(VIEW_KEY, v);
  } catch {
    // Sin almacenamiento (modo privado estricto): la elección dura hasta recargar.
  }
  viewListeners.forEach((fn) => fn());
};

export function EquipoPane() {
  const api = usePanelApi();
  const { draft, saved, edit, refreshKey, can, access } = usePanel();
  const [summary, setSummary] = useState<DaySummary | null>(null);
  const [filter, setFilter] = useState('');
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const newId = useRef<string | null>(null);
  const chosenView = useSyncExternalStore(subscribeView, readView, () => null);
  // Barbero que se pidió eliminar y si tiene historial (turnos o caja): con historial solo se puede desactivar.
  const [removing, setRemoving] = useState<{ barber: Barber; hasHistory: boolean } | null>(null);

  usePanelSubtitle('Barberos, comisiones y actividad del día');

  useEffect(() => {
    let alive = true;
    api.getDaySummary(dateKey(new Date())).then((s) => alive && setSummary(s));
    return () => {
      alive = false;
    };
  }, [api, refreshKey]);

  useEffect(() => {
    let alive = true;
    api.getActivity({ date: dateKey(new Date()), barberId: filter || undefined }).then((a) => alive && setActivity(a));
    return () => {
      alive = false;
    };
  }, [api, filter, refreshKey]);

  const teamLength = draft?.team.length ?? 0;
  useEffect(() => {
    if (!newId.current) return;
    const input = document.querySelector<HTMLInputElement>(`[data-b="${newId.current}"] input`);
    if (!input) return;
    newId.current = null;
    input.focus();
    input.select();
  }, [teamLength]);

  if (!draft) return <p className="note">Cargando…</p>;

  const savedTeam = saved?.team ?? [];
  const activeFilter = savedTeam.some((b) => b.id === filter) ? filter : '';

  const addBarber = () => {
    const id = 'b' + Date.now();
    edit((d) => {
      d.team.push({ id, name: 'Nuevo barbero', specialty: '', commissionPct: 50, active: true, hours: defaultHours() });
    });
    newId.current = id;
  };

  const askRemove = async (b: Barber) => {
    setRemoving({ barber: b, hasHistory: await api.barberHasHistory(b.id) });
  };

  const view: TeamView = chosenView ?? (draft.team.length > 4 ? 'list' : 'cards');

  return (
    <>
      <div className="pTop eqTop">
        <div className="seg" role="group" aria-label="Ver los barberos como">
          {(['cards', 'list'] as const).map((v) => (
            <button key={v} type="button" className={view === v ? 'on' : ''} aria-pressed={view === v} onClick={() => saveView(v)}>
              {v === 'cards' ? 'Tarjetas' : 'Lista'}
            </button>
          ))}
        </div>
        <button className="btn" data-act="addB" type="button" onClick={addBarber}>+ Agregar barbero</button>
      </div>
      <div className={`eqG${view === 'list' ? ' list' : ''}`} id="eqG">
        {draft.team.map((b) => (
          <BarberCard
            key={b.id}
            barber={b}
            today={summary?.byBarber.find((r) => r.barberId === b.id) ?? null}
            onPatch={(apply) => edit((d) => { const x = d.team.find((t) => t.id === b.id); if (x) apply(x); })}
            onDelete={() => void askRemove(b)}
          />
        ))}
      </div>
      <p className="note">Cada barbero tiene sus días y horarios: los clientes solo pueden reservar con él dentro de ese horario. Los turnos ya tomados no se borran.</p>
      <section className="card" style={{ marginTop: 20 }}>
        <h3>
          Actividad del equipo · hoy
          <select id="eqF" aria-label="Filtrar por barbero" value={activeFilter} onChange={(e) => setFilter(e.target.value)}>
            <option value="">Todo el equipo</option>
            {savedTeam.map((b) => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </select>
        </h3>
        <ActivityList id="eqA" items={activity} />
      </section>
      {can('users.manage') || access.isSupport ? <AccountsCard /> : null}

      {removing && !removing.hasHistory ? (
        <ConfirmDialog
          title="Eliminar barbero"
          confirmLabel="Sí, eliminar"
          onClose={() => setRemoving(null)}
          onConfirm={async () => {
            const id = removing.barber.id;
            edit((d) => { d.team = d.team.filter((t) => t.id !== id); });
            setRemoving(null);
          }}
        >
          <p className="cfQ"><b>{removing.barber.name}</b>{removing.barber.specialty ? ` · ${removing.barber.specialty}` : ''}</p>
          <p>¿Seguro que querés eliminarlo? Deja de aparecer en el equipo y en la página de reservas. Se aplica al tocar Guardar (con Descartar lo recuperás).</p>
        </ConfirmDialog>
      ) : null}
      {removing?.hasHistory ? (
        <ConfirmDialog
          title="No se puede eliminar"
          confirmLabel={removing.barber.active ? 'Desactivarlo' : 'Entendido'}
          onClose={() => setRemoving(null)}
          onConfirm={async () => {
            const id = removing.barber.id;
            edit((d) => { const x = d.team.find((t) => t.id === id); if (x) x.active = false; });
            setRemoving(null);
          }}
        >
          <p className="cfQ"><b>{removing.barber.name}</b>{removing.barber.specialty ? ` · ${removing.barber.specialty}` : ''}</p>
          <p>
            Tiene turnos o movimientos de caja: si lo elimináramos, se perderían del historial y de los reportes.
            {removing.barber.active
              ? ' Si ya no trabaja en la barbería, desactivalo: deja de aparecer en la página de reservas y su historial queda.'
              : ' Ya está desactivado: no aparece en la página de reservas y su historial queda.'}
          </p>
        </ConfirmDialog>
      ) : null}
    </>
  );
}
