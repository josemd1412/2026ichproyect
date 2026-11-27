import { useEffect } from 'react';
import { create } from 'zustand';
import { api } from '../../core/api';
import { getAuthToken } from '../../core/store';
import { registerZones, shortZoneName } from './reportFlow';

/**
 * Catálogo de zonas y turnos del área (`GET /api/zones`, FE5). Registra las zonas en `reportFlow`
 * (para "corregir, la zona es 4" y para mostrar la zona en P07) y guarda el nombre del supervisor
 * de la sala, que se usa en los acuses ("Lucía recibió tu reporte").
 */
export interface ZoneCatalogState {
  supervisor: { id: string; nombre: string } | null;
  /** Token de la sesión para la que se cargó (se vuelve a cargar al cambiar de sesión). */
  loadedFor: string | null;
}

export const useZoneCatalog = create<ZoneCatalogState>()(() => ({
  supervisor: null,
  loadedFor: null,
}));

let pending: Promise<void> | null = null;

/** Carga el catálogo una vez por sesión. Sin red no pasa nada: se reintenta al volver a P02. */
export function loadZoneCatalog(): Promise<void> {
  const token = getAuthToken();
  if (!token || useZoneCatalog.getState().loadedFor === token) return Promise.resolve();
  if (pending) return pending;
  pending = (async () => {
    try {
      const res = await api.call('listZones');
      registerZones(
        res.zonas.map((z) => ({ id: z.id, nombre: z.nombre, corto: shortZoneName(z.nombre) })),
      );
      useZoneCatalog.setState({ supervisor: res.supervisor, loadedFor: token });
    } catch {
      // Sin catálogo se sigue con la zona de la sala y las aprendidas del triage.
    } finally {
      pending = null;
    }
  })();
  return pending;
}

/** Nombre del supervisor de la sala, o `null` si no se conoce. */
export function supervisorName(): string | null {
  return useZoneCatalog.getState().supervisor?.nombre ?? null;
}

/** Al entrar a `/operario`: carga el catálogo de zonas (`registerZones`). */
export function useZoneCatalogLoader(): void {
  useEffect(() => {
    void loadZoneCatalog();
  }, []);
}

/** Tests. */
export function resetZoneCatalog(): void {
  pending = null;
  useZoneCatalog.setState({ supervisor: null, loadedFor: null });
}
