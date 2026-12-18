import type { PayrollRow } from '@/core/types';
import { money } from '@/lib/format';

const minus = (n: number) => (n ? '−' + money(n) : money(0));

/** Liquidación por barbero: ventas, comisión, adelantos y a pagar (todo viene calculado por la API). */
export function PayrollTable({ rows }: { rows: PayrollRow[] }) {
  const shown = rows.filter((r) => r.active || r.sales || r.advances);
  const sum = (f: 'sales' | 'commission' | 'advances' | 'payable') => shown.reduce((s, r) => s + r[f], 0);
  return (
    <table className="tbl">
      <thead>
        <tr>
          <th>Barbero</th>
          <th>Ventas</th>
          <th>Comisión</th>
          <th>Adelantos</th>
          <th>A pagar</th>
        </tr>
      </thead>
      <tbody>
        {shown.map((r) => (
          <tr key={r.barberId}>
            <td>
              {r.name} <span className="note">{r.commissionPct}%</span>
            </td>
            <td>{money(r.sales)}</td>
            <td>{money(r.commission)}</td>
            <td>{minus(r.advances)}</td>
            <td>
              <b>{money(r.payable)}</b>
            </td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr>
          <td>Total</td>
          <td>{money(sum('sales'))}</td>
          <td>{money(sum('commission'))}</td>
          <td>{minus(sum('advances'))}</td>
          <td>{money(sum('payable'))}</td>
        </tr>
      </tfoot>
    </table>
  );
}
