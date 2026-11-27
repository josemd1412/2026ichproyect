import { useEffect, useState } from 'react';
import { api } from '../../../core/api';

/**
 * Nombres de las zonas del área (`GET /api/zones`) para agrupar y filtrar por zona en desktop.
 * Sin red o sin catálogo se usa el nombre de la sala y "Otra zona" (no bloquea la vista).
 */
export function useZoneNames(): Readonly<Record<string, string>> {
  const [names, setNames] = useState<Record<string, string>>({});
  useEffect(() => {
    let cancelled = false;
    api
      .call('listZones')
      .then((res) => {
        if (!cancelled) setNames(Object.fromEntries(res.zonas.map((z) => [z.id, z.nombre])));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);
  return names;
}
