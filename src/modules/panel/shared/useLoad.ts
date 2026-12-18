'use client';

import { useEffect, useState } from 'react';

/**
 * Pide datos asíncronos y conserva el último resultado mientras llega el nuevo (sin parpadeos).
 * `load` debe estar memoizada (`useCallback`) con todo lo que lo hace cambiar, incluido `refreshKey`.
 * Devuelve null hasta la primera respuesta.
 */
export function useLoad<T>(load: () => Promise<T>): T | null {
  const [data, setData] = useState<T | null>(null);
  useEffect(() => {
    let alive = true;
    load()
      .then((d) => {
        if (alive) setData(d);
      })
      .catch(() => {
        /* se queda con lo último que se vio */
      });
    return () => {
      alive = false;
    };
  }, [load]);
  return data;
}
