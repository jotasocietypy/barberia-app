'use client';

import type { ReactNode } from 'react';

/** Tarjeta de cifra (`.kpi`): título, valor grande y, opcional, una línea chica. */
export function KpiCard({ label, value, note }: { label: string; value: ReactNode; note?: string }) {
  return (
    <div className="kpi">
      <span>{label}</span>
      <span className="big">{value}</span>
      {note ? <small>{note}</small> : null}
    </div>
  );
}
