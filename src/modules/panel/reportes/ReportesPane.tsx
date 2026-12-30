'use client';

import { useCallback, useEffect, useState } from 'react';
import type { Report } from '@/core/types';
import { formatShortDay } from '@/lib/dates';
import { money } from '@/lib/format';
import { usePanelApi } from '@/modules/panel/PanelDataProvider';
import { usePanel, usePanelSubtitle } from '../PanelProvider';
import { BarChart } from './BarChart';
import { KpiCard } from '../shared/KpiCard';
import { PayrollTable } from './PayrollTable';

const PERIODS: [number, string][] = [
  [7, 'Últimos 7 días'],
  [14, '14 días'],
  [30, '30 días'],
];
const STORAGE_KEY = 'filo.rpN';

export function ReportesPane() {
  const api = usePanelApi();
  const { refreshKey } = usePanel();
  // El panel solo monta esta pestaña en el navegador (después de la carga), así que leer localStorage acá es seguro.
  const [days, setDays] = useState(() => {
    try {
      const n = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
      return [7, 14, 30].includes(n) ? (n as number) : 7;
    } catch {
      return 7;
    }
  });
  const [report, setReport] = useState<Report | null>(null);

  useEffect(() => {
    let alive = true;
    api.getReport(days).then((r) => alive && setReport(r));
    return () => {
      alive = false;
    };
  }, [api, days, refreshKey]);

  const pick = useCallback((n: number) => {
    setDays(n);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(n));
    } catch {
      /* ignorar */
    }
  }, []);

  usePanelSubtitle(report ? `Del ${formatShortDay(report.from)} al ${formatShortDay(report.to)} (incluye hoy hasta ahora)` : '');

  return (
    <>
      <div className="pTop" style={{ justifyContent: 'flex-start' }}>
        <div className="seg" id="rpP" role="group" aria-label="Período">
          {PERIODS.map(([n, label]) => (
            <button key={n} type="button" data-n={n} className={days === n ? 'on' : ''} aria-pressed={days === n} onClick={() => pick(n)}>
              {label}
            </button>
          ))}
        </div>
      </div>
      {!report ? (
        <p className="note">Cargando…</p>
      ) : (
        <>
          <div className="kpis kx" id="rpK">
            <KpiCard label="Ingresos" value={money(report.income)} note={`${report.salesCount} ventas`} />
            <KpiCard label="Gastos" value={money(report.expenses)} />
            <KpiCard label="Resultado" value={money(report.result)} note="Ingresos − gastos" />
            <KpiCard label="Turnos cobrados" value={report.chargedAppointments} />
            <KpiCard label="Ticket promedio" value={report.salesCount ? money(report.averageTicket) : '—'} />
            <KpiCard label="Adelantos" value={money(report.advances)} />
          </div>
          <section className="card">
            <h3>Ingresos por día</h3>
            <BarChart perDay={report.perDay} days={report.days} />
          </section>
          <div className="adm2">
            <section className="card">
              <h3>Servicios más pedidos</h3>
              <div id="rpS">
                {report.topServices.length ? (
                  report.topServices.map((s) => (
                    <div className="hb" key={s.serviceId}>
                      <span>{s.name}</span>
                      <i style={{ width: `${(s.count / Math.max(1, ...report.topServices.map((x) => x.count))) * 100}%` }} />
                      <b>{s.count}</b>
                    </div>
                  ))
                ) : (
                  <p className="note">Sin datos en este período.</p>
                )}
              </div>
            </section>
            <section className="card">
              <h3>Liquidación por barbero</h3>
              <div className="tblW" id="rpB">
                <PayrollTable rows={report.payroll} />
              </div>
              <p className="note">A pagar = comisión sobre ventas − adelantos.</p>
            </section>
          </div>
        </>
      )}
    </>
  );
}
