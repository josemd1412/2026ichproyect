import { useEffect } from 'react';
import { getRealtimeClient, useRealtime } from '../../core/realtime';
import type { RealtimeClient } from '../../core/realtime';
import { applyReportUpdate, loadMyReports } from './myReports';
import { announceRecognition } from './recognitionLive';

/**
 * Acuses y reconocimientos del operario (HU-09, CU-05; HU-13, HU-18, CU-08; informe §10.3
 * Flujo 2 paso 4).
 *
 * Usa la conexión compartida de `core/realtime` (FE4): `useRealtime` la abre con el token y la
 * sala de la sesión, y la cierra cuando ninguna pantalla la usa. El backend avisa al autor en su
 * canal `user:{id}` con `report:updated` (acuses) y `recognition:new` (reconocimientos). Los
 * manejadores se registran una sola vez en el cliente compartido, así varias pantallas pueden
 * llamar a este *hook* sin anunciar dos veces. Como respaldo, `poll` consulta
 * `GET /api/reports?mine=1` (P06 y P07), por si el socket está caído.
 */

/** Intervalo del *polling* de respaldo. */
export const ACK_POLL_MS = 5000;

let registeredOn: RealtimeClient | null = null;
let unsubscribers: Array<() => void> = [];

/** Registra los manejadores en el cliente compartido (otra vez si el cliente cambió). */
function ensureHandlers(): void {
  const client = getRealtimeClient();
  if (registeredOn === client) return;
  for (const off of unsubscribers.splice(0)) off();
  unsubscribers = [
    client.on('report:updated', applyReportUpdate),
    client.on('recognition:new', announceRecognition),
  ];
  registeredOn = client;
}

/**
 * Escucha los acuses y reconocimientos del operario. `poll`: además consulta la lista cada
 * `ACK_POLL_MS` (P06 y P07).
 */
export function useOperatorAcks({ poll = false }: { poll?: boolean } = {}): void {
  useRealtime();
  useEffect(() => {
    ensureHandlers();
  });
  useEffect(() => {
    if (!poll) return;
    const timer = setInterval(() => void loadMyReports(), ACK_POLL_MS);
    return () => clearInterval(timer);
  }, [poll]);
}

/** Tests: quita los manejadores registrados. */
export function resetOperatorAcks(): void {
  for (const off of unsubscribers.splice(0)) off();
  registeredOn = null;
}
