'use client';

import { useCallback, useEffect, useState } from 'react';
import type { BarberChoice, DateKey } from '@/core/types';
import { useApi } from '@/modules/shared/AppProviders';

interface Loaded {
  key: string;
  days: DateKey[];
  failed: boolean;
}

/** Días abiertos entre `from` y `to` para ese barbero. `days` es null mientras carga; `failed`, si no se pudo pedir. */
export function useOpenDays(barberId: BarberChoice, from: DateKey, to: DateKey) {
  const api = useApi();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [version, setVersion] = useState(0);
  const key = `${barberId}|${from}|${to}|${version}`;

  useEffect(() => {
    let alive = true;
    api
      .getOpenDays({ barberId, from, to })
      .then((days) => alive && setLoaded({ key, days: [...days].sort(), failed: false }))
      .catch(() => alive && setLoaded({ key, days: [], failed: true }));
    return () => {
      alive = false;
    };
  }, [api, barberId, from, to, key]);

  const retry = useCallback(() => setVersion((v) => v + 1), []);
  const current = loaded?.key === key ? loaded : null;
  return { days: current?.days ?? null, failed: current?.failed ?? false, retry };
}
