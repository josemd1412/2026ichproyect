import {
  RoomJoinAck,
  serverToClientSchemas,
  type PresenceUser,
  type RoomJoinPayload,
  type ServerToClientEventName,
  type ServerToClientEvents,
} from '@safemine/shared';

/**
 * Cliente de tiempo real (Socket.IO) de la PWA (arquitectura §8, BE2/BE8).
 *
 * - Se conecta con el token de la sesión (`auth: { token }` en el *handshake*) y se reconecta solo.
 * - Al conectarse (y en cada reconexión) envía `room:join` con la zona y el turno de la sesión y
 *   guarda el canal que devuelve el ack (`room:zona-3-dia`).
 * - Valida cada evento del servidor con los esquemas de `@safemine/shared` y lo reparte a quien
 *   se suscribió con `on(evento, handler)`.
 * - Expone un *snapshot* (estado, canal, presencia) para React (`useSyncExternalStore`).
 *
 * Lo usan el supervisor en el celular (FE4), los acuses del operario (FE5) y el desktop (FE8).
 */

/** Payload de un evento servidor → cliente. */
export type ServerEventPayload<E extends ServerToClientEventName> = Parameters<
  ServerToClientEvents[E]
>[0];

export type ServerEventHandler<E extends ServerToClientEventName> = (
  payload: ServerEventPayload<E>,
) => void;

/** Subconjunto de `Socket` de socket.io-client que usa el cliente (permite un socket falso). */
export interface RealtimeSocket {
  readonly connected: boolean;
  /** `false` cuando el socket ya no intentará reconectarse (p. ej., token rechazado). */
  readonly active?: boolean;
  on(event: string, listener: (...args: never[]) => void): unknown;
  off(event: string, listener?: (...args: never[]) => void): unknown;
  emit(event: string, ...args: unknown[]): unknown;
  connect(): unknown;
  disconnect(): unknown;
}

export interface SocketFactoryOptions {
  /**
   * Credenciales del *handshake*. Es una función para que cada reconexión use el token vigente.
   */
  auth: (cb: (data: { token: string | null }) => void) => void;
}

export type SocketFactory = (options: SocketFactoryOptions) => RealtimeSocket;

export type RealtimeStatus = 'idle' | 'connecting' | 'connected' | 'disconnected';

export interface RealtimeSnapshot {
  status: RealtimeStatus;
  /** Canal de la sala que confirmó el servidor (`room:zona-3-dia`), o `null`. */
  channel: string | null;
  /** Personas conectadas a la sala (*awareness*, HU-15 criterio 4). */
  presence: readonly PresenceUser[];
  /** Mensaje amable si `room:join` fue rechazado o no se pudo conectar. */
  error: string | null;
  /** Veces que el socket se volvió a conectar tras perder la conexión. */
  reconnections: number;
}

export interface AcquireOptions {
  token: string;
  /** Sala a la que unirse (zona y turno de la sesión). `null`: no se une a ninguna. */
  room: RoomJoinPayload | null;
}

export interface RealtimeClientOptions {
  factory: SocketFactory;
  /** Espera antes de cerrar el socket cuando nadie lo usa (evita cortes al cambiar de pantalla). */
  stopGraceMs?: number;
}

export const CONNECT_ERROR_MESSAGE =
  'No pudimos conectarnos a las alertas en vivo. Seguimos intentando.';

const INITIAL_SNAPSHOT: RealtimeSnapshot = {
  status: 'idle',
  channel: null,
  presence: [],
  error: null,
  reconnections: 0,
};

const SERVER_EVENTS = Object.keys(serverToClientSchemas) as ServerToClientEventName[];

type AnyHandler = (payload: unknown) => void;

export class RealtimeClient {
  private readonly factory: SocketFactory;
  private readonly stopGraceMs: number;
  private socket: RealtimeSocket | null = null;
  private token: string | null = null;
  private room: RoomJoinPayload | null = null;
  private everConnected = false;
  private refs = 0;
  private stopTimer: ReturnType<typeof setTimeout> | null = null;
  private snapshot: RealtimeSnapshot = INITIAL_SNAPSHOT;
  private readonly presenceByChannel = new Map<string, readonly PresenceUser[]>();
  private readonly snapshotListeners = new Set<() => void>();
  private readonly handlers = new Map<ServerToClientEventName, Set<AnyHandler>>();
  private readonly reconnectHandlers = new Set<() => void>();
  private readonly socketListeners: Array<[string, (...args: never[]) => void]> = [];

  constructor(options: RealtimeClientOptions) {
    this.factory = options.factory;
    this.stopGraceMs = options.stopGraceMs ?? 1500;
  }

  // ── Ciclo de vida ───────────────────────────────────────────────────────

  /**
   * Empieza a usar la conexión (cuenta de referencias). Devuelve la función que la libera.
   * Si el token cambió, se vuelve a conectar; si solo cambió la sala, se une a la nueva.
   */
  acquire(options: AcquireOptions): () => void {
    this.refs += 1;
    if (this.stopTimer) {
      clearTimeout(this.stopTimer);
      this.stopTimer = null;
    }
    if (this.socket && this.token !== options.token) this.stop();
    this.token = options.token;
    this.setRoom(options.room);
    if (!this.socket) this.start();

    let released = false;
    return () => {
      if (released) return;
      released = true;
      this.refs = Math.max(0, this.refs - 1);
      if (this.refs === 0) {
        this.stopTimer = setTimeout(() => {
          this.stopTimer = null;
          if (this.refs === 0) this.stop();
        }, this.stopGraceMs);
      }
    };
  }

  /** Cambia la sala ("estoy en zona 4"). Si hay conexión, envía `room:join` de inmediato. */
  setRoom(room: RoomJoinPayload | null): void {
    const same =
      room?.zonaId === this.room?.zonaId && room?.turnoId === this.room?.turnoId && !!room;
    if (same || (!room && !this.room)) return;
    this.room = room;
    if (!room) {
      this.update({ channel: null, presence: [] });
      return;
    }
    if (this.socket?.connected) this.join();
  }

  /** Cierra el socket y vuelve al estado inicial (logout, cambio de token o tests). */
  stop(): void {
    if (this.stopTimer) {
      clearTimeout(this.stopTimer);
      this.stopTimer = null;
    }
    const socket = this.socket;
    if (socket) {
      for (const [event, listener] of this.socketListeners.splice(0)) socket.off(event, listener);
      socket.disconnect();
    }
    this.socket = null;
    this.everConnected = false;
    this.presenceByChannel.clear();
    this.update({ ...INITIAL_SNAPSHOT });
  }

  // ── Suscripciones ───────────────────────────────────────────────────────

  /** Se suscribe a un evento del servidor (payload ya validado). Devuelve la desuscripción. */
  on<E extends ServerToClientEventName>(event: E, handler: ServerEventHandler<E>): () => void {
    let set = this.handlers.get(event);
    if (!set) {
      set = new Set();
      this.handlers.set(event, set);
    }
    const h = handler as AnyHandler;
    set.add(h);
    return () => {
      set.delete(h);
    };
  }

  /** Se llama tras cada reconexión, ya unido de nuevo a la sala (para recargar datos). */
  onReconnect(handler: () => void): () => void {
    this.reconnectHandlers.add(handler);
    return () => {
      this.reconnectHandlers.delete(handler);
    };
  }

  /** Para `useSyncExternalStore`. */
  subscribe = (listener: () => void): (() => void) => {
    this.snapshotListeners.add(listener);
    return () => {
      this.snapshotListeners.delete(listener);
    };
  };

  getSnapshot = (): RealtimeSnapshot => this.snapshot;

  // ── Internos ────────────────────────────────────────────────────────────

  private start(): void {
    const socket = this.factory({
      auth: (cb) => cb({ token: this.token }),
    });
    this.socket = socket;
    this.listen(socket, 'connect', () => this.onConnect());
    this.listen(socket, 'disconnect', () => this.update({ status: 'disconnected' }));
    this.listen(socket, 'connect_error', () =>
      this.update({ status: 'disconnected', error: CONNECT_ERROR_MESSAGE }),
    );
    for (const event of SERVER_EVENTS) {
      this.listen(socket, event, (payload: unknown) => this.onServerEvent(event, payload));
    }
    this.update({ status: 'connecting', error: null });
    socket.connect();
  }

  private listen(socket: RealtimeSocket, event: string, listener: (...args: never[]) => void) {
    socket.on(event, listener);
    this.socketListeners.push([event, listener]);
  }

  private onConnect(): void {
    const reconnected = this.everConnected;
    this.everConnected = true;
    this.update({
      status: 'connected',
      error: null,
      reconnections: this.snapshot.reconnections + (reconnected ? 1 : 0),
    });
    this.join(() => {
      if (reconnected) for (const handler of [...this.reconnectHandlers]) handler();
    });
    // Sin sala no hay ack que esperar: se avisa de la reconexión de inmediato.
    if (!this.room && reconnected) for (const handler of [...this.reconnectHandlers]) handler();
  }

  private join(after?: () => void): void {
    const socket = this.socket;
    const room = this.room;
    if (!socket || !room) return;
    socket.emit('room:join', room, (res: unknown) => {
      if (this.socket !== socket) return;
      const parsed = RoomJoinAck.safeParse(res);
      if (!parsed.success) {
        this.update({ error: CONNECT_ERROR_MESSAGE });
      } else if (parsed.data.ok) {
        const channel = parsed.data.room;
        this.update({
          channel,
          error: null,
          presence: this.presenceByChannel.get(channel) ?? [],
        });
      } else {
        this.update({ channel: null, presence: [], error: parsed.data.error });
      }
      after?.();
    });
  }

  private onServerEvent(event: ServerToClientEventName, raw: unknown): void {
    const parsed = serverToClientSchemas[event].safeParse(raw);
    if (!parsed.success) return; // Un evento mal formado se ignora: no debe romper la pantalla.
    const payload = parsed.data;
    if (event === 'room:presence') {
      const { room, usuarios } = payload as ServerEventPayload<'room:presence'>;
      this.presenceByChannel.set(room, usuarios);
      if (room === this.snapshot.channel) this.update({ presence: usuarios });
    }
    const set = this.handlers.get(event);
    if (!set) return;
    for (const handler of [...set]) handler(payload);
  }

  private update(patch: Partial<RealtimeSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...patch };
    for (const listener of [...this.snapshotListeners]) listener();
  }
}
