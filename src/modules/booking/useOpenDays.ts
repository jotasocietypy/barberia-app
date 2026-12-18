'use client';

import { useEffect, useState } from 'react';
import type { BarberChoice, DateKey } from '@/core/types';
import { useApi } from '@/modules/shared/AppProviders';

interface Loaded {
  key: string;
  days: DateKey[];
}

/** Días abiertos entre `from` y `to` para ese barbero. null mientras carga. */
export function useOpenDays(barberId: BarberChoice, from: DateKey, to: DateKey): DateKey[] | null {
  const api = useApi();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const key = `${barberId}|${from}|${to}`;

  useEffect(() => {
    let alive = true;
    api
      .getOpenDays({ barberId, from, to })
      .then((days) => alive && setLoaded({ key, days: [...days].sort() }))
      .catch(() => alive && setLoaded({ key, days: [] }));
    return () => {
      alive = false;
    };
  }, [api, barberId, from, to, key]);

  return loaded?.key === key ? loaded.days : null;
}
