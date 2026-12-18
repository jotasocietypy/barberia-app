'use client';

import { useState } from 'react';
import type { Report } from '@/core/types';
import { capitalize, formatDay, formatShortDay, parseDateKey } from '@/lib/dates';
import { money } from '@/lib/format';

interface Tip {
  text: string;
  left: number;
  top: number;
}

/** Gráfico de ingresos por día con tooltip (hover y foco). */
export function BarChart({ perDay, days }: { perDay: Report['perDay']; days: number }) {
  const [tip, setTip] = useState<Tip | null>(null);
  const max = Math.max(1, ...perDay.map((p) => p.sales));
  const every = days <= 14 ? 1 : 5;

  const show = (e: { target: EventTarget; currentTarget: HTMLElement }) => {
    const bar = (e.target as HTMLElement).closest<HTMLElement>('[data-tip]');
    if (!bar) return setTip(null);
    const c = e.currentTarget.getBoundingClientRect();
    const r = bar.getBoundingClientRect();
    setTip({
      text: bar.dataset.tip ?? '',
      left: Math.max(70, Math.min(c.width - 70, r.left - c.left + r.width / 2)),
      top: r.top - c.top,
    });
  };
  const hide = () => setTip(null);

  return (
    <div className="chart" id="rpC" onMouseOver={show} onFocus={show} onMouseLeave={hide} onBlur={hide}>
      <div className="chartB" role="img" aria-label={`Ingresos por día. Máximo ${money(max)}.`}>
        <div className="gl">
          <span>{money(max)}</span>
        </div>
        {perDay.map((p) => (
          <i key={p.date} tabIndex={0} data-tip={`${capitalize(formatDay(parseDateKey(p.date)))}: ${money(p.sales)}`} style={{ height: `${(p.sales / max) * 100}%` }} />
        ))}
      </div>
      <div className="chartX">
        {perDay.map((p, i) => (
          <span key={p.date}>{i % every === 0 || i === perDay.length - 1 ? formatShortDay(p.date) : ''}</span>
        ))}
      </div>
      <div className="tip" hidden={!tip} style={tip ? { left: tip.left, top: tip.top } : undefined}>
        {tip?.text}
      </div>
    </div>
  );
}
