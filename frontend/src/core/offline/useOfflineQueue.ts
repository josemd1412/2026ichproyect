import { useCallback } from 'react';
import { useSessionStore } from '../store/sessionStore';
import { getOfflineQueue, useOfflineQueueStore } from './queue';
import type { QueueItem } from './types';

export interface OfflineQueueView {
  /** Elementos de la cola del usuario actual (emergencias primero). */
  items: QueueItem[];
  /** Cuántos esperan envío (incluye los rechazados, que siguen guardados). */
  pendientes: number;
  syncing: boolean;
  needsLogin: boolean;
  /** `true` si ese `clientId` está en la cola. */
  isPending(clientId: string | null | undefined): boolean;
  /** Quita un elemento (el operario cancela un reporte guardado sin señal). */
  remove(clientId: string): Promise<void>;
  /** Intenta enviar ya. */
  syncNow(): void;
}

/**
 * Vista React de la cola offline: contador "N reportes pendientes", estado de envío y si hace falta
 * iniciar sesión. P04 lo usa para la etiqueta "Pendiente de envío".
 */
export function useOfflineQueue(): OfflineQueueView {
  const all = useOfflineQueueStore((s) => s.items);
  const syncing = useOfflineQueueStore((s) => s.syncing);
  const needsLogin = useOfflineQueueStore((s) => s.needsLogin);
  const userId = useSessionStore((s) => s.user?.id ?? null);
  const items = all.filter((i) => i.autorId === null || i.autorId === userId);
  const isPending = useCallback(
    (clientId: string | null | undefined) => !!clientId && all.some((i) => i.clientId === clientId),
    [all],
  );
  return {
    items,
    pendientes: items.length,
    syncing,
    needsLogin,
    isPending,
    remove: (clientId) => getOfflineQueue().remove(clientId),
    syncNow: () => void getOfflineQueue().sync(),
  };
}
