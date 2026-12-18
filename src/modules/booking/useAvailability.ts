'use client';

import { useCallback, useEffect, useState } from 'react';
import type { BarberChoice, DateKey, Slot } from '@/core/types';
import { useApi } from '@/modules/shared/AppProviders';

interface Params {
  /** null = todavía no hay día resuelto. */
  date: DateKey | null;
  barberId: BarberChoice;
  serviceIds: string[];
  /** Al reprogramar, el turno propio no bloquea su nuevo horario. */
  ignoreAppointmentCode?: string;
}

interface Loaded {
  key: string;
  slots: Slot[];
}

/** Horarios del día que responde la API. `slots` es null mientras carga. */
export function useAvailability({ date, barberId, serviceIds, ignoreAppointmentCode }: Params) {
  const api = useApi();
  const [version, setVersion] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const idsKey = serviceIds.join(',');
  const key = `${date ?? ''}|${barberId}|${idsKey}|${ignoreAppointmentCode ?? ''}|${version}`;

  useEffect(() => {
    if (!date || !idsKey) return;
    let alive = true;
    api
      .getAvailability({ date, barberId, serviceIds: idsKey.split(','), ignoreAppointmentCode, channel: 'online' })
      .then((a) => alive && setLoaded({ key, slots: a.slots }))
      .catch(() => alive && setLoaded({ key, slots: [] }));
    return () => {
      alive = false;
    };
  }, [api, date, barberId, idsKey, ignoreAppointmentCode, key]);

  /** Vuelve a pedir los horarios (por ejemplo, si uno se acaba de ocupar). */
  const refresh = useCallback(() => setVersion((v) => v + 1), []);

  const slots = date && idsKey && loaded?.key === key ? loaded.slots : null;
  return { slots, refresh };
}
