'use client';

import { useEffect, useRef, useState } from 'react';
import { defaultHours } from '@/core/constants';
import type { ActivityItem, DaySummary } from '@/core/types';
import { dateKey } from '@/lib/dates';
import { useApi } from '@/modules/shared/AppProviders';
import { usePanel, usePanelSubtitle } from '../PanelProvider';
import { ActivityList } from '../shared/ActivityList';
import { BarberCard } from './BarberCard';

export function EquipoPane() {
  const api = useApi();
  const { draft, saved, edit, refreshKey } = usePanel();
  const [summary, setSummary] = useState<DaySummary | null>(null);
  const [filter, setFilter] = useState('');
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const newId = useRef<string | null>(null);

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

  return (
    <>
      <div className="pTop">
        <button className="btn" data-act="addB" type="button" onClick={addBarber}>+ Agregar barbero</button>
      </div>
      <div className="eqG" id="eqG">
        {draft.team.map((b) => (
          <BarberCard
            key={b.id}
            barber={b}
            today={summary?.byBarber.find((r) => r.barberId === b.id) ?? null}
            onPatch={(apply) => edit((d) => { const x = d.team.find((t) => t.id === b.id); if (x) apply(x); })}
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
    </>
  );
}
