import { useEffect } from 'react';
import { io } from 'socket.io-client';
import { ReportUpdatedPayload } from '@safemine/shared';
import { getAuthToken, useSessionStore } from '../../core/store';
import { applyReportUpdate, loadMyReports } from './myReports';

/**
 * Acuses del operario (HU-09, CU-05; informe §10.3 Flujo 2 paso 4).
 *
 * El backend avisa al autor con `report:updated` en su canal `user:{id}` (al conectar, cada socket
 * entra a ese canal). Aquí hay un cliente Socket.IO mínimo y propio de la feature, compartido por
 * todas las pantallas del operario mientras dure la sesión, más un *polling* de
 * `GET /api/reports?mine=1` como respaldo en P06 y P07.
 *
 * TODO(FE4): migrar a `core/realtime` (`useRealtime`) cuando FE4 esté integrado en `main`, y
 * quitar este cliente local. La interfaz pública (`useOperatorAcks`) no debería cambiar.
 */

/** Lo mínimo que se usa de un socket (permite un doble en los tests). */
export interface AckSocket {
  on(event: 'report:updated', listener: (payload: unknown) => void): unknown;
  disconnect(): unknown;
}

export type AckSocketFactory = (token: string) => AckSocket | null;

/** Intervalo del *polling* de respaldo. */
export const ACK_POLL_MS = 5000;

/** En los tests (Vitest, `MODE=test`) no se abre un socket real salvo que se inyecte uno. */
const defaultFactory: AckSocketFactory = (token) =>
  import.meta.env.MODE === 'test'
    ? null
    : (io({ auth: { token }, transports: ['websocket', 'polling'] }) as unknown as AckSocket);

let factory: AckSocketFactory = defaultFactory;
let socket: AckSocket | null = null;
let socketToken: string | null = null;
let unsubscribeSession: (() => void) | null = null;

function closeSocket(): void {
  socket?.disconnect();
  socket = null;
  socketToken = null;
}

function ensureSocket(): void {
  const token = getAuthToken();
  if (!token) {
    closeSocket();
    return;
  }
  if (socket && socketToken === token) return;
  closeSocket();
  socket = factory(token);
  socketToken = token;
  socket?.on('report:updated', (raw) => {
    const parsed = ReportUpdatedPayload.safeParse(raw);
    if (parsed.success) applyReportUpdate(parsed.data);
  });
  // Al cerrar sesión o cambiar de usuario se cierra el socket.
  unsubscribeSession ??= useSessionStore.subscribe(() => {
    if (socketToken !== null && getAuthToken() !== socketToken) closeSocket();
  });
}

/**
 * Escucha los acuses del operario. `poll`: además consulta la lista cada `ACK_POLL_MS`
 * (P06 y P07, por si el socket está caído).
 */
export function useOperatorAcks({ poll = false }: { poll?: boolean } = {}): void {
  const token = useSessionStore((s) => s.token);
  useEffect(() => {
    ensureSocket();
  }, [token]);
  useEffect(() => {
    if (!poll) return;
    const timer = setInterval(() => void loadMyReports(), ACK_POLL_MS);
    return () => clearInterval(timer);
  }, [poll]);
}

/** Tests: inyecta un socket simulado. */
export function configureOperatorAcks(options: { socketFactory?: AckSocketFactory }): void {
  closeSocket();
  factory = options.socketFactory ?? defaultFactory;
}

/** Tests: cierra el socket y vuelve a la fábrica por defecto. */
export function resetOperatorAcks(): void {
  closeSocket();
  unsubscribeSession?.();
  unsubscribeSession = null;
  factory = defaultFactory;
}
