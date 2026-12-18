'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AgendaItem, DateKey } from '@/core/types';
import { addDays, capitalize, dateKey, formatDay, parseDateKey, startOfDay } from '@/lib/dates';
import { money } from '@/lib/format';
import { useApi, useSite } from '@/modules/shared/AppProviders';
import { usePanel, usePanelSubtitle } from '../PanelProvider';
import { KpiCard } from '../shared/KpiCard';
import { useBarberName } from '../shared/useBarberName';
import { useLoad } from '../shared/useLoad';
import { AgendaCalendar } from './AgendaCalendar';
import { AgendaList } from './AgendaList';
import { CounterAppointmentModal } from './CounterAppointmentModal';

export function AgendaPane() {
  const api = useApi();
  const { site } = useSite();
  const { refreshKey, bump, modules, openMovement } = usePanel();
  const barberName = useBarberName();

  const today = useMemo(() => startOfDay(), []);
  const todayKey = dateKey(today);
  const days = useMemo(() => Array.from({ length: 14 }, (_, i) => addDays(today, i)), [today]);

  const [day, setDay] = useState<DateKey>(todayKey);
  const [adding, setAdding] = useState(false);
  const [armedId, setArmedId] = useState<string | null>(null);
  const armTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(armTimer.current), []);

  const openDays = useLoad(
    useCallback(
      async () => new Set(await api.getOpenDays({ barberId: 'any', from: dateKey(days[0]), to: dateKey(days[13]) })),
      [api, days],
    ),
  );

  const agenda = useLoad(
    useCallback(async () => {
      void refreshKey;
      return api.getAgenda(day);
    }, [api, day, refreshKey]),
  );

  const dayLabel = formatDay(parseDateKey(day));
  usePanelSubtitle(capitalize(dayLabel) + (agenda && agenda.date === day && !agenda.isOpen ? ' · cerrado' : ''));

  const items = agenda?.items ?? [];
  const closed = !!agenda && !agenda.isOpen;
  const total = items.reduce((a, t) => a + t.totalPrice, 0);
  const occupied = items.reduce((a, t) => a + t.totalMinutes, 0);
  const occupancy = closed || !agenda || !agenda.capacityMinutes ? '—' : `${Math.round((occupied / agenda.capacityMinutes) * 100)}%`;

  const run = async (action: () => Promise<void>) => {
    try {
      await action();
    } catch {
      /* si falla, la lista queda como estaba */
    }
    bump();
  };

  const charge = (a: AgendaItem) => {
    const names = a.lines.map((l) => l.name).join(' + ');
    openMovement({
      type: 'sale',
      amount: a.totalPrice,
      concept: `${names} · ${a.customerName}`,
      barberId: a.barberId,
      appointmentId: a.id,
      date: a.date > todayKey ? todayKey : a.date,
    });
  };

  const toggleAttended = (a: AgendaItem) => void run(() => api.setAttended(a.id, a.status !== 'attended'));

  // Doble toque: el primero arma "¿Eliminar?" por 3 s, el segundo elimina.
  const remove = (a: AgendaItem) => {
    clearTimeout(armTimer.current);
    if (armedId === a.id) {
      setArmedId(null);
      void run(() => api.deleteAppointment(a.id));
    } else {
      setArmedId(a.id);
      armTimer.current = setTimeout(() => setArmedId(null), 3000);
    }
  };

  const addDaysList = days.map(dateKey).filter((k) => !openDays || openDays.has(k));

  return (
    <>
      <div className="pTop">
        <button className="btn" id="addT" type="button" onClick={() => setAdding(true)}>+ Cargar turno</button>
      </div>
      <div className="kpis" id="kpis">
        <KpiCard label="Turnos" value={items.length} />
        <KpiCard label="Facturación estimada" value={money(total)} />
        <KpiCard label="Ocupación" value={occupancy} />
        <KpiCard label="Online" value={items.filter((t) => !t.isSample && t.source === 'online').length} />
        <KpiCard label="Mostrador" value={items.filter((t) => t.source === 'counter').length} />
      </div>
      <AgendaCalendar selected={day} refreshKey={refreshKey} onSelect={setDay} />
      <AgendaList
        agenda={agenda}
        barberName={barberName}
        businessName={site?.business.name ?? ''}
        dayLabel={dayLabel}
        cashEnabled={modules.cash}
        armedId={armedId}
        onCharge={charge}
        onToggleAttended={toggleAttended}
        onDelete={remove}
      />
      {adding && (
        <CounterAppointmentModal
          days={addDaysList}
          defaultDay={day}
          onClose={() => setAdding(false)}
          onCreated={(k) => {
            setAdding(false);
            if (days.some((d) => dateKey(d) === k)) setDay(k);
            bump();
          }}
        />
      )}
    </>
  );
}
