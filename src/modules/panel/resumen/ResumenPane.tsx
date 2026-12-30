'use client';

import { useCallback, useMemo } from 'react';
import { usePanelApi } from '@/modules/panel/PanelDataProvider';
import { capitalize, dateKey, formatDay, formatMinutes } from '@/lib/dates';
import { money } from '@/lib/format';
import { usePanel, usePanelSubtitle } from '../PanelProvider';
import { ActivityList } from '../shared/ActivityList';
import { KpiCard } from '../shared/KpiCard';
import { useBarberName } from '../shared/useBarberName';
import { useLoad } from '../shared/useLoad';

export function ResumenPane() {
  const api = usePanelApi();
  const { refreshKey, modules, setTab, openMovement, can } = usePanel();
  const barberName = useBarberName();
  const today = useMemo(() => new Date(), []);
  const todayKey = dateKey(today);

  const data = useLoad(
    useCallback(async () => {
      void refreshKey;
      const [summary, activity] = await Promise.all([api.getDaySummary(todayKey), api.getActivity({ date: todayKey })]);
      return { summary, activity };
    }, [api, todayKey, refreshKey]),
  );
  const s = data?.summary;

  usePanelSubtitle(
    capitalize(formatDay(today)) +
      (s && s.isOpen ? ` · abierto de ${formatMinutes(s.openMin)} a ${formatMinutes(s.closeMin)}` : s ? ' · cerrado' : ''),
  );

  const feed = data ? [...data.activity].sort((a, b) => b.minute - a.minute).slice(0, 6) : [];

  return (
    <>
      {can('cash.charge') && modules.cash ? (
        <div className="pTop">
          <button className="btn ghost" data-act="mov" type="button" onClick={() => openMovement()}>
            + Registrar movimiento
          </button>
        </div>
      ) : null}
      <div className="kpis kx" id="rK">
        {s && (
          <>
            <KpiCard label="Turnos de hoy" value={s.appointments} note={`${s.attended} atendidos`} />
            {modules.cash && (
              <>
                <KpiCard label="Ventas" value={money(s.salesTotal)} note={`${s.salesCount} cobros`} />
                <KpiCard label="Gastos" value={money(s.expensesTotal)} />
                <KpiCard label="Adelantos" value={money(s.advancesTotal)} />
                <KpiCard label="Saldo de caja" value={money(s.cashBalance)} note="Ventas − gastos − adelantos" />
              </>
            )}
            <KpiCard label="Ocupación" value={s.occupancyPct === null ? '—' : `${s.occupancyPct}%`} />
          </>
        )}
      </div>
      <div className="adm2 cardsEq">
        <section className="card">
          <h3>
            Próximos turnos
            <button className="lk" data-go="agenda" type="button" onClick={() => setTab('agenda')}>Ver agenda →</button>
          </h3>
          {s && !s.upcoming.length ? (
            <p className="note cEmpty">No quedan turnos pendientes hoy.</p>
          ) : (
            <div className="cBody scroll">
              <ul className="mini" id="rNext">
                {s &&
                  s.upcoming.map((t) => (
                    <li key={t.id}>
                      <span className="t">{formatMinutes(t.start)}</span>
                      <span>
                        <b>{t.customerName}</b>
                        <small>{t.lines.map((l) => l.name).join(' + ')} · {barberName(t.barberId)}</small>
                      </span>
                      <span className="amt">{money(t.totalPrice)}</span>
                    </li>
                  ))}
              </ul>
            </div>
          )}
        </section>
        <section className="card">
          <h3>Por barbero</h3>
          <div className="tblW cBody scroll" id="rBarb">
            {s && (
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Barbero</th>
                    <th>Turnos</th>
                    <th>Atendidos</th>
                    {modules.cash && <th>Ventas</th>}
                  </tr>
                </thead>
                <tbody>
                  {s.byBarber.map((b) => (
                    <tr key={b.barberId}>
                      <td>{b.name}</td>
                      <td>{b.appointments}</td>
                      <td>{b.attended}</td>
                      {modules.cash && <td>{money(b.sales)}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
        <section className="card">
          <h3>
            Actividad de hoy
            <button className="lk" data-go="equipo" type="button" onClick={() => setTab('equipo')}>Ver todo →</button>
          </h3>
          {data &&
            (feed.length ? (
              <div className="cBody scroll">
                <ActivityList id="rAct" items={feed} />
              </div>
            ) : (
              <p className="note cEmpty">Sin actividad todavía.</p>
            ))}
        </section>
      </div>
    </>
  );
}
