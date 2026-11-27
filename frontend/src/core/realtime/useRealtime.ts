import { useEffect, useRef, useSyncExternalStore } from 'react';
import type { ServerToClientEventName } from '@safemine/shared';
import { useSessionStore } from '../store';
import type { RealtimeSnapshot, ServerEventHandler } from './client';
import { getRealtimeClient } from './realtime';

export interface UseRealtime extends RealtimeSnapshot {
  /** `true` con el socket conectado y unido a la sala. */
  live: boolean;
}

/**
 * Conecta la pantalla al tiempo real con el token y la sala de la sesión. La conexión es
 * compartida: varias pantallas la usan a la vez y se cierra cuando ninguna la necesita.
 *
 * ```tsx
 * const { channel, presence, live } = useRealtime();
 * useRealtimeEvent('report:new', ({ report }) => …);
 * useRealtimeReconnect(() => recargar());
 * ```
 */
export function useRealtime(): UseRealtime {
  const client = getRealtimeClient();
  const token = useSessionStore((s) => s.token);
  const zonaId = useSessionStore((s) => s.sala?.zonaId ?? null);
  const turnoId = useSessionStore((s) => s.sala?.turnoId ?? null);

  useEffect(() => {
    if (!token) return;
    const room = zonaId && turnoId ? { zonaId, turnoId } : null;
    return client.acquire({ token, room });
  }, [client, token, zonaId, turnoId]);

  const snapshot = useSyncExternalStore(client.subscribe, client.getSnapshot, client.getSnapshot);
  return { ...snapshot, live: snapshot.status === 'connected' && snapshot.channel !== null };
}

/** Se suscribe a un evento del servidor mientras el componente esté montado. */
export function useRealtimeEvent<E extends ServerToClientEventName>(
  event: E,
  handler: ServerEventHandler<E>,
): void {
  const ref = useRef(handler);
  useEffect(() => {
    ref.current = handler;
  });
  useEffect(() => {
    const client = getRealtimeClient();
    return client.on(event, (payload) => ref.current(payload));
  }, [event]);
}

/** Llama a `handler` después de cada reconexión (ya unido otra vez a la sala). */
export function useRealtimeReconnect(handler: () => void): void {
  const ref = useRef(handler);
  useEffect(() => {
    ref.current = handler;
  });
  useEffect(() => getRealtimeClient().onReconnect(() => ref.current()), []);
}
