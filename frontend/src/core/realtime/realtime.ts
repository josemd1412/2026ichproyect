import { io } from 'socket.io-client';
import { RealtimeClient } from './client';
import type { RealtimeSocket, SocketFactory } from './client';

/**
 * Instancia compartida del cliente de tiempo real. La URL es la misma origen: en desarrollo el
 * *proxy* de Vite lleva `/socket.io` al backend; en producción el backend sirve la PWA.
 */

export const defaultSocketFactory: SocketFactory = ({ auth }) =>
  io({
    autoConnect: false,
    auth,
    reconnection: true,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
  }) as unknown as RealtimeSocket;

let factory: SocketFactory = defaultSocketFactory;
let client: RealtimeClient | null = null;

/** Cliente compartido (se crea la primera vez que se pide). */
export function getRealtimeClient(): RealtimeClient {
  if (!client) client = new RealtimeClient({ factory: (options) => factory(options) });
  return client;
}

/** Cierra la conexión y descarta el cliente compartido (logout y tests). */
export function resetRealtime(): void {
  client?.stop();
  client = null;
}

/** Cambia cómo se crean los sockets (tests: socket falso). `null` vuelve a socket.io-client. */
export function setRealtimeSocketFactory(next: SocketFactory | null): void {
  resetRealtime();
  factory = next ?? defaultSocketFactory;
}
