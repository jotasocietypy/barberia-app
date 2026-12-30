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
  /** No se pudieron pedir (conexión): no es lo mismo que "no quedan horarios". */
  failed: boolean;
}

/** Horarios del día que responde la API. `slots` es null mientras carga. */
export function useAvailability({ date, barberId, serviceIds, ignoreAppointmentCode }: Params) {
  const api = useApi();
  const [version, setVersion] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const idsKey = serviceIds.join(',');
  // Al reprogramar alcanza con el turno: sus servicios pueden no existir más.
  const ready = !!date && (!!idsKey || !!ignoreAppointmentCode);
  const key = `${date ?? ''}|${barberId}|${idsKey}|${ignoreAppointmentCode ?? ''}|${version}`;

  useEffect(() => {
    if (!date || !ready) return;
    let alive = true;
    api
      .getAvailability({ date, barberId, serviceIds: idsKey ? idsKey.split(',') : [], ignoreAppointmentCode, channel: 'online' })
      .then((a) => alive && setLoaded({ key, slots: a.slots, failed: false }))
      .catch(() => alive && setLoaded({ key, slots: [], failed: true }));
    return () => {
      alive = false;
    };
  }, [api, date, barberId, idsKey, ignoreAppointmentCode, key, ready]);

  /** Vuelve a pedir los horarios (por ejemplo, si uno se acaba de ocupar). */
  const refresh = useCallback(() => setVersion((v) => v + 1), []);

  const current = ready && loaded?.key === key ? loaded : null;
  return { slots: current?.slots ?? null, failed: current?.failed ?? false, refresh };
}
