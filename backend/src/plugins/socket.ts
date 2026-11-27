/**
 * Socket.IO sobre el mismo servidor HTTP de Fastify (D1, D4), expuesto como `app.io`.
 *
 * El handshake exige un JWT en `auth.token` (cliente: `io(url, { auth: { token } })`).
 * Si es válido, el contenido queda en `socket.data.user`. Las salas `room:{zona}-{turno}`
 * y los eventos los implementa BE2 (módulo realtime); cuando B2 tipe los eventos en
 * `@safemine/shared`, basta con reemplazar los tipos de abajo.
 */
import type { FastifyInstance } from 'fastify';
import { Server } from 'socket.io';
import type { AuthTokenPayload } from './auth';

/* eslint-disable @typescript-eslint/no-explicit-any -- tipos provisionales hasta que B2/BE2 tipen los eventos */
export type ClientToServerEvents = Record<string, (...args: any[]) => void>;
export type ServerToClientEvents = Record<string, (...args: any[]) => void>;
/* eslint-enable @typescript-eslint/no-explicit-any */
export type InterServerEvents = Record<string, never>;
export interface SocketData {
  user: AuthTokenPayload;
}

export type AppSocketServer = Server<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
>;

declare module 'fastify' {
  interface FastifyInstance {
    io: AppSocketServer;
  }
}

export interface SocketOptions {
  /** Permite CORS (solo en desarrollo, cuando la PWA corre en Vite :5173). */
  cors: boolean;
}

/** Crea el servidor Socket.IO, autentica el handshake y lo cierra junto con Fastify. */
export function registerSocket(app: FastifyInstance, options: SocketOptions): AppSocketServer {
  const io: AppSocketServer = new Server(app.server, {
    cors: options.cors ? { origin: true, credentials: true } : undefined,
  });

  io.use((socket, next) => {
    const token: unknown = socket.handshake.auth?.token;
    if (typeof token !== 'string' || token.length === 0) {
      next(new Error('No autorizado: falta el token en auth.token.'));
      return;
    }
    try {
      socket.data.user = app.jwt.verify<AuthTokenPayload>(token);
      next();
    } catch {
      next(new Error('No autorizado: el token no es válido o venció.'));
    }
  });

  app.decorate('io', io);

  // Cierre ordenado: primero se desconectan los clientes y luego se cierra el motor de Socket.IO.
  // El servidor HTTP lo cierra Fastify.
  app.addHook('preClose', async () => {
    io.local.disconnectSockets(true);
  });
  app.addHook('onClose', async () => {
    io.engine.close();
  });

  return io;
}
