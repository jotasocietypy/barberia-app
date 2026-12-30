'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CashMovement, DateKey, PayMethod } from '@/core/types';
import { PAY_METHOD_LABEL } from '@/core/constants';
import { addDays, dateKey, formatDay, parseDateKey, startOfDay } from '@/lib/dates';
import { money } from '@/lib/format';
import { usePanelApi } from '@/modules/panel/PanelDataProvider';
import { usePanel, usePanelSubtitle } from '../PanelProvider';
import { KpiCard } from '../shared/KpiCard';
import { useBarberName } from '../shared/useBarberName';
import { useLoad } from '../shared/useLoad';
import { MovementList } from './MovementList';

const METHODS = Object.keys(PAY_METHOD_LABEL) as PayMethod[];

export function CajaPane() {
  const api = usePanelApi();
  const { refreshKey, bump, openMovement, can } = usePanel();
  const barberName = useBarberName();

  const today = useMemo(() => startOfDay(), []);
  const todayKey = dateKey(today);
  const minKey = dateKey(addDays(today, -60));

  const [day, setDay] = useState<DateKey>(todayKey);
  const [armedId, setArmedId] = useState<string | null>(null);
  const armTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(armTimer.current), []);

  const data = useLoad(
    useCallback(async () => {
      void refreshKey;
      const [summary, movements] = await Promise.all([api.getDaySummary(day), api.getMovements(day)]);
      return { summary, movements };
    }, [api, day, refreshKey]),
  );
  const s = data?.summary;

  usePanelSubtitle(`Movimientos del ${formatDay(parseDateKey(day))}${day === todayKey ? ' (hoy)' : ''}`);

  const methodTotal = (m: PayMethod): number =>
    (data?.movements ?? []).filter((x) => x.type === 'sale' && x.method === m).reduce((a, x) => a + x.amount, 0);

  // Doble toque: el primero arma "¿Eliminar?" por 3 s, el segundo anula el movimiento.
  const voidMovement = (m: CashMovement) => {
    clearTimeout(armTimer.current);
    if (armedId === m.id) {
      setArmedId(null);
      api
        .voidMovement(m.id)
        .catch(() => undefined)
        .then(bump);
    } else {
      setArmedId(m.id);
      armTimer.current = setTimeout(() => setArmedId(null), 3000);
    }
  };

  return (
    <>
      <div className="pTop cTop">
        <label htmlFor="cDate">
          Día
          <input
            type="date"
            id="cDate"
            min={minKey}
            max={todayKey}
            value={day}
            onChange={(e) => {
              const v = e.target.value;
              if (v && v <= todayKey) setDay(v);
            }}
          />
        </label>
        {can('cash.charge') ? (
          <button className="btn" data-act="mov" type="button" onClick={() => openMovement({ date: day })}>
            + Registrar movimiento
          </button>
        ) : null}
      </div>
      <div className="kpis kx" id="cK">
        {s && (
          <>
            <KpiCard label="Ventas" value={money(s.salesTotal)} note={`${s.salesCount} cobros`} />
            <KpiCard label="Gastos" value={money(s.expensesTotal)} />
            <KpiCard label="Adelantos" value={money(s.advancesTotal)} />
            <KpiCard label="Saldo de caja" value={money(s.cashBalance)} note="Ventas − gastos − adelantos" />
          </>
        )}
      </div>
      <div className="mets" id="cMet">
        {data &&
          METHODS.map((m) => (
            <span key={m}>
              {PAY_METHOD_LABEL[m]}: <b>{money(methodTotal(m))}</b>
            </span>
          ))}
      </div>
      <MovementList movements={data?.movements ?? null} barberName={barberName} armedId={armedId} onVoid={can('cash.void') ? voidMovement : undefined} />
      <p className="note">Los movimientos marcados como «ejemplo» son datos de muestra para la demo.</p>
    </>
  );
}
