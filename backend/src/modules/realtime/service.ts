/**
 * Salas en tiempo real (BE2; RF-13, HU-01 criterio 4, HU-15 criterio 4).
 *
 * - `room:join`: une el socket a la sala de una zona y un turno, sale de la anterior ("estoy en
 *   zona 4") y guarda la sala actual en `User.roomId`.
 * - `room:presence`: lista de conectados (*awareness*) emitida a la sala en cada entrada y salida.
 *   Un usuario con varios sockets aparece una sola vez y sigue presente mientras le quede uno.
 * - La brigada se une sola a `BRIGADE_ROOM` al conectarse (RF-11).
 * - Cada socket entra también a `user:{id}`, para los avisos dirigidos a una persona (acuses,
 *   reconocimientos).
 *
 * El canal de Socket.IO de una sala es `room:{slug}` (por ejemplo `room:zona-1-dia`), como indica
 * el esquema de Prisma: los ids de zona y turno son cuid y no son legibles.
 */
import {
  BRIGADE_ROOM,
  RoomJoinPayload,
  serverToClientSchemas,
  type PresenceUser,
  type Role,
  type RoomJoinAck,
  type ServerToClientEventName,
  type ServerToClientEvents,
} from '@safemine/shared';
import type { FastifyBaseLogger } from 'fastify';
import type { PrismaClient } from '../../db/client';
import type { AppSocket, AppSocketServer } from '../../plugins/socket';

/** Roles que pueden unirse a una sala de zona y turno. El administrador de TI (admin) no. */
export const ROOM_JOIN_ROLES: readonly Role[] = ['operario', 'supervisor', 'hse', 'brigada'];

/** Roles que entran automáticamente a la sala de la brigada al conectarse. */
export const BRIGADE_ROLES: readonly Role[] = ['brigada'];

/** Canal de Socket.IO de una sala (`room:{slug}`). */
export function roomChannel(slug: string): string {
  return `room:${slug}`;
}

/** Canal personal de un usuario (todos sus sockets). */
export function userChannel(userId: string): string {
  return `user:${userId}`;
}

/** Payload tipado de un evento servidor → cliente. */
export type ServerEventPayload<E extends ServerToClientEventName> = Parameters<
  ServerToClientEvents[E]
>[0];

/** Mensajes de rechazo de `room:join` (en español, sin culpar al usuario). */
export const ROOM_JOIN_ERRORS = {
  invalid: 'No pudimos leer la zona y el turno. Vuelve a elegir tu zona.',
  forbidden: 'Tu rol no puede unirse a salas de zona.',
  notFound: 'No encontramos una sala para esa zona y ese turno.',
  unavailable: 'Tu sesión ya no está activa. Vuelve a iniciar sesión.',
  unexpected: 'No pudimos unirte a la sala. Inténtalo de nuevo en unos segundos.',
} as const;

interface SocketSession {
  userId: string;
  nombre: string;
  rol: Role;
  /** Canal de la sala de zona actual, si se unió a una. */
  room: string | null;
  /** Si está en `BRIGADE_ROOM`. */
  brigade: boolean;
}

export class RealtimeService {
  /** Sesión de cada socket conectado y autenticado, por `socket.id`. */
  private readonly sessions = new Map<string, SocketSession>();

  constructor(
    private readonly io: AppSocketServer,
    private readonly prisma: PrismaClient,
    private readonly log?: FastifyBaseLogger,
  ) {}

  /** Registra los manejadores de conexión en el servidor Socket.IO. */
  attach(): void {
    this.io.on('connection', (socket) => this.onConnection(socket));
  }

  /** Lista de conectados de un canal, sin repetir usuarios y ordenada por nombre. */
  presence(channel: string): PresenceUser[] {
    const byUser = new Map<string, PresenceUser>();
    for (const s of this.sessions.values()) {
      const inside = s.room === channel || (channel === BRIGADE_ROOM && s.brigade);
      if (inside && !byUser.has(s.userId)) {
        byUser.set(s.userId, { userId: s.userId, nombre: s.nombre, rol: s.rol });
      }
    }
    return [...byUser.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  }

  /**
   * Emite un evento a la sala de una zona y un turno. Acepta el canal (`room:zona-1-dia`), el slug
   * (`zona-1-dia`) o el id de la sala. Devuelve el canal usado. Valida el payload con el esquema de
   * `@safemine/shared` y lanza si no es válido o si la sala no existe.
   */
  async emitToRoom<E extends ServerToClientEventName>(
    roomSlugOrId: string,
    event: E,
    payload: ServerEventPayload<E>,
  ): Promise<string> {
    const data = validatePayload(event, payload);
    const channel = await this.resolveRoomChannel(roomSlugOrId);
    this.emit(channel, event, data);
    return channel;
  }

  /** Emite un evento a la brigada de emergencia (`BRIGADE_ROOM`). */
  emitToBrigade<E extends ServerToClientEventName>(event: E, payload: ServerEventPayload<E>): void {
    this.emit(BRIGADE_ROOM, event, validatePayload(event, payload));
  }

  /** Emite un evento a todos los sockets de un usuario. */
  emitToUser<E extends ServerToClientEventName>(
    userId: string,
    event: E,
    payload: ServerEventPayload<E>,
  ): void {
    this.emit(userChannel(userId), event, validatePayload(event, payload));
  }

  // ── Internos ────────────────────────────────────────────────────────────

  private emit<E extends ServerToClientEventName>(
    channel: string,
    event: E,
    data: ServerEventPayload<E>,
  ): void {
    // El genérico de Socket.IO no se resuelve con un nombre de evento genérico.
    const emitter = this.io.to(channel) as unknown as {
      emit: (event: string, payload: unknown) => boolean;
    };
    emitter.emit(event, data);
  }

  private async resolveRoomChannel(roomSlugOrId: string): Promise<string> {
    if (roomSlugOrId.startsWith('room:')) return roomSlugOrId;
    const room = await this.prisma.room.findFirst({
      where: { OR: [{ id: roomSlugOrId }, { slug: roomSlugOrId }] },
      select: { slug: true },
    });
    if (!room) throw new Error(`No existe la sala "${roomSlugOrId}".`);
    return roomChannel(room.slug);
  }

  private emitPresence(channel: string): void {
    this.emit(channel, 'room:presence', { room: channel, usuarios: this.presence(channel) });
  }

  private onConnection(socket: AppSocket): void {
    const { sub: userId, role } = socket.data.user;
    // Los manejadores se registran de inmediato y esperan a que se cargue el usuario.
    const ready = this.openSession(socket, userId, role);

    socket.on('room:join', async (payload: unknown, ack?: unknown) => {
      const reply = (res: RoomJoinAck) => {
        if (typeof ack === 'function') (ack as (res: RoomJoinAck) => void)(res);
      };
      const session = await ready;
      if (!session || !socket.connected) {
        reply({ ok: false, error: ROOM_JOIN_ERRORS.unavailable });
        return;
      }
      try {
        reply(await this.joinRoom(socket, session, payload));
      } catch (err) {
        this.log?.error({ err, userId }, 'No se pudo unir el socket a la sala');
        reply({ ok: false, error: ROOM_JOIN_ERRORS.unexpected });
      }
    });

    socket.on('disconnect', () => {
      const session = this.sessions.get(socket.id);
      if (!session) return;
      this.sessions.delete(socket.id);
      if (session.room) this.emitPresence(session.room);
      if (session.brigade) this.emitPresence(BRIGADE_ROOM);
    });
  }

  private async openSession(
    socket: AppSocket,
    userId: string,
    role: Role,
  ): Promise<SocketSession | null> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { nombre: true, activo: true },
    });
    if (!user || !user.activo) {
      socket.disconnect(true);
      return null;
    }
    if (!socket.connected) return null;

    const session: SocketSession = {
      userId,
      nombre: user.nombre,
      rol: role,
      room: null,
      brigade: false,
    };
    this.sessions.set(socket.id, session);
    await socket.join(userChannel(userId));

    if (BRIGADE_ROLES.includes(role)) {
      await socket.join(BRIGADE_ROOM);
      session.brigade = true;
      this.emitPresence(BRIGADE_ROOM);
    }
    return session;
  }

  private async joinRoom(
    socket: AppSocket,
    session: SocketSession,
    payload: unknown,
  ): Promise<RoomJoinAck> {
    const parsed = RoomJoinPayload.safeParse(payload);
    if (!parsed.success) return { ok: false, error: ROOM_JOIN_ERRORS.invalid };
    if (!ROOM_JOIN_ROLES.includes(session.rol)) {
      return { ok: false, error: ROOM_JOIN_ERRORS.forbidden };
    }

    const { zonaId, turnoId } = parsed.data;
    const room = await this.prisma.room.findUnique({
      where: { zonaId_turnoId: { zonaId, turnoId } },
      select: { id: true, slug: true },
    });
    if (!room) return { ok: false, error: ROOM_JOIN_ERRORS.notFound };

    const channel = roomChannel(room.slug);
    const previous = session.room;
    if (previous && previous !== channel) {
      // Cambio de zona: sale de la sala anterior y avisa a quienes siguen ahí.
      await socket.leave(previous);
      session.room = null;
      this.emitPresence(previous);
    }

    await socket.join(channel);
    session.room = channel;
    await this.prisma.user.update({ where: { id: session.userId }, data: { roomId: room.id } });

    // El ack sale antes que la presencia, para que el cliente ya conozca su sala.
    setImmediate(() => this.emitPresence(channel));
    return { ok: true, room: channel };
  }
}

/** Valida el payload con el esquema de B2 y devuelve los datos ya parseados. */
export function validatePayload<E extends ServerToClientEventName>(
  event: E,
  payload: ServerEventPayload<E>,
): ServerEventPayload<E> {
  const result = serverToClientSchemas[event].safeParse(payload);
  if (!result.success) {
    throw new Error(`Payload no válido para "${event}": ${result.error.message}`);
  }
  return result.data as ServerEventPayload<E>;
}

// ── Instancia activa (la usan otros módulos a través de index.ts) ──────────

let active: RealtimeService | null = null;

/** Registra la instancia activa (lo hace `routes.ts` al montar el módulo). */
export function setRealtimeService(service: RealtimeService | null): void {
  active = service;
}

/** Devuelve la instancia activa o lanza si el módulo realtime aún no se montó. */
export function getRealtimeService(): RealtimeService {
  if (!active) throw new Error('El módulo realtime no está montado: no hay servidor Socket.IO.');
  return active;
}

/** Instancia activa, si la hay (para limpiar al cerrar la app). */
export function peekRealtimeService(): RealtimeService | null {
  return active;
}
