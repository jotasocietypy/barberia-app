'use client';

import type { ActivityItem } from '@/core/types';
import { formatMinutes } from '@/lib/dates';

/** Lista del feed de actividad (`ul.mini`): hora, quién y qué. El orden y el recorte los decide quien la usa. */
export function ActivityList({ items, id }: { items: ActivityItem[]; id?: string }) {
  return (
    <ul className="mini" id={id}>
      {items.length ? (
        items.map((x, i) => (
          <li key={`${x.minute}-${i}`}>
            <span className="t">{formatMinutes(x.minute)}</span>
            <span><b>{x.actor}</b> {x.text}</span>
            <span></span>
          </li>
        ))
      ) : (
        <li>
          <span></span>
          <span className="note">Sin actividad todavía.</span>
          <span></span>
        </li>
      )}
    </ul>
  );
}
