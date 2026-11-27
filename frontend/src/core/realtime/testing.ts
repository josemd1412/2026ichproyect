import type { RoomJoinAck, RoomJoinPayload, ServerToClientEventName } from '@safemine/shared';
import type { RealtimeSocket, ServerEventPayload, SocketFactoryOptions } from './client';
import { setRealtimeSocketFactory } from './realtime';

/**
 * Socket falso para tests (no se usa en la app). Permite emitir eventos del servidor, simular
 * cortes y reconexiones, y revisar lo que envió el cliente (`room:join`).
 */

type Listener = (...args: unknown[]) => void;

export interface ClientEmit {
  event: string;
  payload: unknown;
}

export interface FakeSocketOptions {
  /** Respuesta de `room:join`. Por defecto, la sala de la sesión de prueba (`room:zona-3-dia`). */
  joinAck?: (payload: RoomJoinPayload) => RoomJoinAck;
  /** Si es `false`, `connect()` no conecta: el test llama a `serverConnect()`. */
  autoConnect?: boolean;
}

export class FakeSocket implements RealtimeSocket {
  connected = false;
  active = true;
  readonly emitted: ClientEmit[] = [];
  private readonly listeners = new Map<string, Set<Listener>>();

  constructor(
    readonly auth: SocketFactoryOptions['auth'],
    private readonly options: FakeSocketOptions = {},
  ) {}

  /** Token que enviaría el *handshake*. */
  get token(): string | null {
    let token: string | null = null;
    this.auth((data) => {
      token = data.token;
    });
    return token;
  }

  on(event: string, listener: (...args: never[]) => void): this {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(listener as Listener);
    return this;
  }

  off(event: string, listener?: (...args: never[]) => void): this {
    if (!listener) this.listeners.delete(event);
    else this.listeners.get(event)?.delete(listener as Listener);
    return this;
  }

  emit(event: string, ...args: unknown[]): this {
    const [payload, ack] = args;
    this.emitted.push({ event, payload });
    if (event === 'room:join' && typeof ack === 'function') {
      const room = payload as RoomJoinPayload;
      const reply = this.options.joinAck?.(room) ?? { ok: true, room: 'room:zona-3-dia' };
      (ack as (res: RoomJoinAck) => void)(reply);
    }
    return this;
  }

  connect(): this {
    if (this.options.autoConnect !== false) this.serverConnect();
    return this;
  }

  disconnect(): this {
    if (this.connected) {
      this.connected = false;
      this.fire('disconnect', 'io client disconnect');
    }
    this.active = false;
    return this;
  }

  // ── Control desde el test ─────────────────────────────────────────────

  serverConnect(): void {
    this.connected = true;
    this.active = true;
    this.fire('connect');
  }

  /** El servidor emite un evento a este socket. */
  serverEmit<E extends ServerToClientEventName>(event: E, payload: ServerEventPayload<E>): void {
    this.fire(event, payload);
  }

  /** Corte de red: el socket queda desconectado (Socket.IO intentaría reconectar). */
  dropConnection(): void {
    this.connected = false;
    this.fire('disconnect', 'transport close');
  }

  /** Corte y reconexión automática. */
  reconnect(): void {
    this.dropConnection();
    this.serverConnect();
  }

  /** Cuántas veces el cliente envió `room:join`. */
  joins(): RoomJoinPayload[] {
    return this.emitted
      .filter((e) => e.event === 'room:join')
      .map((e) => e.payload as RoomJoinPayload);
  }

  private fire(event: string, ...args: unknown[]): void {
    for (const listener of [...(this.listeners.get(event) ?? [])]) listener(...args);
  }
}

export interface FakeRealtime {
  /** Sockets creados, en orden. */
  readonly sockets: FakeSocket[];
  /** Último socket creado (lanza si no hay ninguno). */
  readonly socket: FakeSocket;
  /** Restaura socket.io-client. */
  restore(): void;
}

/** Hace que el cliente de tiempo real use sockets falsos. */
export function installFakeRealtime(options: FakeSocketOptions = {}): FakeRealtime {
  const sockets: FakeSocket[] = [];
  setRealtimeSocketFactory(({ auth }) => {
    const socket = new FakeSocket(auth, options);
    sockets.push(socket);
    return socket;
  });
  return {
    sockets,
    get socket() {
      const last = sockets.at(-1);
      if (!last) throw new Error('Aún no se creó ningún socket.');
      return last;
    },
    restore: () => setRealtimeSocketFactory(null),
  };
}
