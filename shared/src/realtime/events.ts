import { z } from 'zod';
import { ReportState, Role, VoidReason } from '../domain/enums.js';
import { Id, Protocol, Recognition, Report } from '../schemas/entities.js';

/**
 * Eventos WebSocket (Socket.IO) de la arquitectura §8. Sala = `room:{zona}-{turno}`.
 * Los payloads se validan con Zod; los mapas de tipos son compatibles con
 * `Server<ClientToServerEvents, ServerToClientEvents>` y `Socket<ServerToClientEvents, ClientToServerEvents>`.
 */

/** Nombre de la sala de Socket.IO para una zona y un turno (RF-13). */
export function roomName(zonaId: string, turnoId: string): `room:${string}-${string}` {
  return `room:${zonaId}-${turnoId}`;
}

/** Sala de la brigada de emergencia, que recibe las alertas rojas (RF-11). */
export const BRIGADE_ROOM = 'room:brigada';

// ── Cliente → servidor ─────────────────────────────────────────────────────

export const RoomJoinPayload = z.object({
  zonaId: Id,
  turnoId: Id,
});
export type RoomJoinPayload = z.infer<typeof RoomJoinPayload>;

export const RoomJoinAck = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true), room: z.string().min(1) }),
  z.object({ ok: z.literal(false), error: z.string() }),
]);
export type RoomJoinAck = z.infer<typeof RoomJoinAck>;

export const clientToServerSchemas = {
  'room:join': RoomJoinPayload,
} as const;

// ── Servidor → cliente ─────────────────────────────────────────────────────

export const PresenceUser = z.object({ userId: Id, nombre: z.string(), rol: Role });
export type PresenceUser = z.infer<typeof PresenceUser>;

export const RoomPresencePayload = z.object({
  room: z.string().min(1),
  usuarios: z.array(PresenceUser),
});
export type RoomPresencePayload = z.infer<typeof RoomPresencePayload>;

export const ReportNewPayload = z.object({ report: Report });
export type ReportNewPayload = z.infer<typeof ReportNewPayload>;

export const AlertEmergencyPayload = z.object({
  report: Report,
  protocolo: Protocol.nullable(),
});
export type AlertEmergencyPayload = z.infer<typeof AlertEmergencyPayload>;

export const ReportUpdatedPayload = z.object({
  report: Report,
  deEstado: ReportState,
  aEstado: ReportState,
  nota: z.string().nullable(),
});
export type ReportUpdatedPayload = z.infer<typeof ReportUpdatedPayload>;

export const ReportVoidedPayload = z.object({
  reportId: Id,
  motivo: VoidReason,
});
export type ReportVoidedPayload = z.infer<typeof ReportVoidedPayload>;

export const RecognitionNewPayload = z.object({
  recognition: Recognition,
});
export type RecognitionNewPayload = z.infer<typeof RecognitionNewPayload>;

/**
 * Aviso de ayuda del operario a su sala (RF-19, CU-06 paso 4b: derivación a una persona).
 * Lo emite `POST /api/rooms/me/help`.
 */
export const HelpRequestPayload = z.object({
  operario: z.object({ id: Id, nombre: z.string() }),
  mensaje: z.string().max(280).optional(),
});
export type HelpRequestPayload = z.infer<typeof HelpRequestPayload>;

export const serverToClientSchemas = {
  'room:presence': RoomPresencePayload,
  'report:new': ReportNewPayload,
  'alert:emergency': AlertEmergencyPayload,
  'report:updated': ReportUpdatedPayload,
  'report:voided': ReportVoidedPayload,
  'recognition:new': RecognitionNewPayload,
  'help:request': HelpRequestPayload,
} as const;

// ── Mapas de tipos para Socket.IO ──────────────────────────────────────────

export type ServerToClientEventName = keyof typeof serverToClientSchemas;
export type ClientToServerEventName = keyof typeof clientToServerSchemas;

export type ServerToClientEvents = {
  [K in ServerToClientEventName]: (payload: z.infer<(typeof serverToClientSchemas)[K]>) => void;
};

export interface ClientToServerEvents {
  'room:join': (payload: RoomJoinPayload, ack?: (res: RoomJoinAck) => void) => void;
}

/** Datos que el servidor guarda en cada socket tras validar el JWT. */
export interface SocketData {
  userId: string;
  rol: Role;
}
