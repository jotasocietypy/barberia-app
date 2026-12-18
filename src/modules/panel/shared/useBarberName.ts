'use client';

import { useCallback } from 'react';
import { useSite } from '@/modules/shared/AppProviders';
import { usePanel } from '../PanelProvider';

/** Devuelve una función id de barbero → nombre ('' si no se conoce). Incluye barberos inactivos. */
export function useBarberName(): (id: string) => string {
  const { saved } = usePanel();
  const { site } = useSite();
  return useCallback(
    (id: string) => saved?.team.find((b) => b.id === id)?.name ?? site?.barbers.find((b) => b.id === id)?.name ?? '',
    [saved, site],
  );
}
