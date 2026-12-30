'use client';

import { useCallback, useMemo, useState } from 'react';
import { ApiError, type AgendaItem, type DateKey } from '@/core/types';
import { addDays, capitalize, dateKey, formatDay, formatMinutes, parseDateKey, startOfDay } from '@/lib/dates';
import { money } from '@/lib/format';
import { useSite } from '@/modules/shared/AppProviders';
import { usePanelApi } from '@/modules/panel/PanelDataProvider';
import { ConfirmDialog } from '@/modules/shared/ConfirmDialog';
import { usePanel, usePanelSubtitle } from '../PanelProvider';
import { KpiCard } from '../shared/KpiCard';
import { useBarberName } from '../shared/useBarberName';
import { useLoad } from '../shared/useLoad';
import { AgendaCalendar } from './AgendaCalendar';
import { AgendaList } from './AgendaList';
import { CounterAppointmentModal } from './CounterAppointmentModal';

export function AgendaPane() {
  const api = usePanelApi();
  const { site } = useSite();
  const { refreshKey, bump, modules, openMovement, can, ownBarberId, saved } = usePanel();
  const barberName = useBarberName();

  const today = useMemo(() => startOfDay(), []);
  const todayKey = dateKey(today);
  const days = useMemo(() => Array.from({ length: 14 }, (_, i) => addDays(today, i)), [today]);

  const [day, setDay] = useState<DateKey>(todayKey);
  const [adding, setAdding] = useState(false);
  /** Turno a cancelar o eliminar: abre la ventana de confirmación. */
  const [asking, setAsking] = useState<{ kind: 'cancel' | 'delete'; item: AgendaItem } | null>(null);

  const openDays = useLoad(
    useCallback(
      async () => new Set(await api.getOpenDays({ barberId: 'any', from: dateKey(days[0]), to: dateKey(days[13]) })),
      [api, days],
    ),
  );

  const agenda = useLoad(
    useCallback(async () => {
      void refreshKey;
      // La hora de carga decide qué turnos todavía se pueden cancelar (no se lee la hora al dibujar).
      return { ...(await api.getAgenda(day)), loadedAt: Date.now() };
    }, [api, day, refreshKey]),
  );

  const dayLabel = formatDay(parseDateKey(day));
  usePanelSubtitle(capitalize(dayLabel) + (agenda && agenda.date === day && !agenda.isOpen ? ' · cerrado' : ''));

  // Barbero: solo sus turnos. (La base ya se lo impone; acá es para que la pantalla no muestre de más.)
  const onlyOwn = ownBarberId !== undefined;
  const shown = useMemo(
    () => (agenda && onlyOwn ? { ...agenda, items: agenda.items.filter((t) => t.barberId === ownBarberId) } : agenda),
    [agenda, onlyOwn, ownBarberId],
  );
  const actions = useMemo(
    () => ({
      charge: modules.cash && can('cash.charge'),
      mark: can('appointments.mark_attendance'),
      cancel: can('appointments.cancel'),
      remove: can('appointments.delete'),
      phone: can('appointments.view_phone'),
    }),
    [modules.cash, can],
  );

  const all = shown?.items ?? [];
  // Los cancelados se ven en la lista (para poder eliminarlos) pero no cuentan en los totales.
  const items = all.filter((t) => t.status !== 'cancelled');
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

  /** Ejecuta la acción confirmada. Si la rechaza el back, devuelve el motivo para mostrarlo en la ventana. */
  const confirmAsked = async (): Promise<string | void> => {
    if (!asking) return;
    try {
      if (asking.kind === 'cancel') await api.cancelAgendaAppointment(asking.item.id);
      else await api.deleteAppointment(asking.item.id);
    } catch (e) {
      return e instanceof ApiError ? e.message : 'No se pudo completar. Probá de nuevo.';
    }
    setAsking(null);
    bump();
  };

  const addDaysList = days.map(dateKey).filter((k) => !openDays || openDays.has(k));

  return (
    <>
      {can('appointments.create_counter') ? (
        <div className="pTop">
          <button className="btn" id="addT" type="button" onClick={() => setAdding(true)}>+ Cargar turno</button>
        </div>
      ) : null}
      <div className="kpis" id="kpis">
        <KpiCard label="Turnos" value={items.length} />
        <KpiCard label="Facturación estimada" value={money(total)} />
        {/* La ocupación es de toda la barbería: no tiene sentido en la vista de un solo barbero. */}
        {onlyOwn ? null : <KpiCard label="Ocupación" value={occupancy} />}
        <KpiCard label="Online" value={items.filter((t) => !t.isSample && t.source === 'online').length} />
        <KpiCard label="Mostrador" value={items.filter((t) => t.source === 'counter').length} />
      </div>
      <AgendaCalendar selected={day} refreshKey={refreshKey} onSelect={setDay} />
      {onlyOwn && ownBarberId === null && saved ? (
        <p className="note">No encontramos tu barbero en el equipo. Pedile al dueño que revise el nombre en Equipo.</p>
      ) : null}
      <AgendaList
        agenda={shown}
        actions={actions}
        barberName={barberName}
        businessName={site?.business.name ?? ''}
        dayLabel={dayLabel}
        cashEnabled={modules.cash}
        onCharge={charge}
        onToggleAttended={toggleAttended}
        onCancel={(item) => setAsking({ kind: 'cancel', item })}
        onDelete={(item) => setAsking({ kind: 'delete', item })}
      />
      {asking && (
        <ConfirmDialog
          title={asking.kind === 'cancel' ? 'Cancelar turno' : 'Eliminar turno'}
          confirmLabel={asking.kind === 'cancel' ? 'Sí, cancelar' : 'Sí, eliminar'}
          onConfirm={confirmAsked}
          onClose={() => setAsking(null)}
        >
          <p className="cfQ">
            <b>{asking.item.customerName}</b> · {formatMinutes(asking.item.start)} · {barberName(asking.item.barberId)}
          </p>
          {asking.kind === 'cancel' ? (
            <p>¿Seguro que querés cancelar el turno? El horario y el barbero quedan libres para otra reserva.</p>
          ) : (
            <p>¿Seguro que querés eliminar el turno? No vas a poder recuperarlo.</p>
          )}
        </ConfirmDialog>
      )}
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
