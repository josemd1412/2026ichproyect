/**
 * Interfaz pública del módulo realtime (BE2), para BE8 (alertas) y BE10 (reconocimientos).
 *
 *   await emitToRoom('zona-1-dia', 'report:new', { report });
 *   emitToBrigade('alert:emergency', { report, protocolo });
 *   emitToUser(autorId, 'report:updated', { report, deEstado, aEstado, nota });
 *
 * Cada payload se valida con el esquema de `@safemine/shared` antes de emitir (lanza si no es válido).
 */
import type { ServerToClientEventName } from '@safemine/shared';
import { getRealtimeService, type ServerEventPayload } from './service';

export {
  BRIGADE_ROLES,
  ROOM_JOIN_ERRORS,
  ROOM_JOIN_ROLES,
  RealtimeService,
  getRealtimeService,
  roomChannel,
  userChannel,
  validatePayload,
  type ServerEventPayload,
} from './service';

/** Emite a la sala (canal `room:…`, slug o id). Devuelve el canal usado. */
export function emitToRoom<E extends ServerToClientEventName>(
  roomSlugOrId: string,
  event: E,
  payload: ServerEventPayload<E>,
): Promise<string> {
  return getRealtimeService().emitToRoom(roomSlugOrId, event, payload);
}

/** Emite a la brigada de emergencia (`BRIGADE_ROOM`). */
export function emitToBrigade<E extends ServerToClientEventName>(
  event: E,
  payload: ServerEventPayload<E>,
): void {
  getRealtimeService().emitToBrigade(event, payload);
}

/** Emite a todos los sockets de un usuario. */
export function emitToUser<E extends ServerToClientEventName>(
  userId: string,
  event: E,
  payload: ServerEventPayload<E>,
): void {
  getRealtimeService().emitToUser(userId, event, payload);
}
