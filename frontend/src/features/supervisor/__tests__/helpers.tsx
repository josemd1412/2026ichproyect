import { act } from '@testing-library/react';
import type { Protocol, Report, ServerToClientEventName } from '@safemine/shared';
import { discoverFeatureRoutes } from '../../../app/featureRoutes';
import { renderApp } from '../../../app/__tests__/renderApp';
import type { ServerEventPayload } from '../../../core/realtime';
import { installFakeRealtime, type FakeRealtime } from '../../../core/realtime/testing';
import { mockFetch, type MockReply, type RecordedCall } from '../../operario/__tests__/helpers';

export const ROOM_ID = 'room-z3-dia';
export const CHANNEL = 'room:zona-3-dia';

let seq = 0;

/** Reporte de la sala de prueba (zona z3, turno de día). */
export function makeReport(overrides: Partial<Report> = {}): Report {
  seq += 1;
  return {
    id: `r${seq}`,
    autorId: 'u-op001',
    zonaId: 'z3',
    tipo: 'derrame',
    ubicacion: 'Nivel 2, rampa norte',
    descripcion: 'Derrame de aceite en la rampa',
    transcripcion: 'hay un derrame de aceite en la rampa del nivel dos',
    personasAfectadas: 0,
    severidadIA: 'ambar',
    severidadFinal: null,
    confianza: 0.82,
    emergencia: false,
    anonimo: false,
    provisional: false,
    estado: 'ENVIADO',
    protocoloId: null,
    creadoEn: '2026-11-26T14:00:00.000Z',
    ...overrides,
  };
}

export const PROTOCOL: Protocol = {
  id: 'p-inc',
  codigo: 'P-INC-01',
  tipo: 'incendio',
  titulo: 'Amago de incendio',
  pasosInmediatos: ['Activa la alarma', 'Evacúa hacia el punto de reunión'],
  detalle: '',
  activo: true,
};

type Handler = (call: RecordedCall) => MockReply | undefined;

/**
 * Backend simulado del supervisor: la lista de la sala y las rutas de BE8 (`ack`, `assign`,
 * `close`, `void`), que aplican la transición sobre la copia en memoria, más el cambio de
 * severidad al instante (`PATCH /severity`, EVF.6), que no cambia el estado.
 */
export function mockSupervisorApi(initial: Report[], extra?: Handler) {
  const db = new Map(initial.map((r) => [r.id, { ...r }]));
  return mockFetch((call) => {
    const custom = extra?.(call);
    if (custom) return custom;
    const { url, method, body } = call;
    if (method === 'GET' && url === `/api/rooms/${ROOM_ID}/reports`) {
      return { body: { reports: [...db.values()].filter((r) => r.estado !== 'ANULADO') } };
    }
    const match = /^\/api\/reports\/([^/]+)\/(ack|assign|close|void)$/.exec(url);
    if (method === 'POST' && match) {
      const [, id, action] = match;
      const current = db.get(id!);
      if (!current) return { status: 404, body: { error: 'no_encontrado', mensaje: 'No existe' } };
      const b = (body ?? {}) as { severidadFinal?: Report['severidadFinal']; responsable?: string };
      const estado = {
        ack: 'RECIBIDO',
        assign: 'EN_ATENCION',
        close: 'CERRADO',
        void: 'ANULADO',
      }[action!] as Report['estado'];
      const next: Report = {
        ...current,
        estado,
        severidadFinal: b.severidadFinal ?? current.severidadFinal,
      };
      db.set(id!, next);
      if (action === 'assign') {
        return {
          body: {
            report: next,
            accion: {
              id: 'a1',
              reportId: id,
              responsable: b.responsable,
              accion: 'x',
              estado: 'pendiente',
            },
          },
        };
      }
      return { body: { report: next } };
    }
    const severity = /^\/api\/reports\/([^/]+)\/severity$/.exec(url);
    if (method === 'PATCH' && severity) {
      const current = db.get(severity[1]!);
      if (!current) return { status: 404, body: { error: 'no_encontrado', mensaje: 'No existe' } };
      const b = body as { severidadFinal: Report['severidadFinal'] };
      const next: Report = { ...current, severidadFinal: b.severidadFinal };
      db.set(current.id, next);
      return { body: { report: next } };
    }
    if (method === 'GET' && url === `/api/protocols/${PROTOCOL.id}`) {
      return { body: { protocol: PROTOCOL } };
    }
    return { status: 404, body: { error: 'no_encontrado', mensaje: 'No encontramos eso.' } };
  });
}

/** Renderiza la app real (todas las features) como supervisora en la ruta indicada. */
export function renderSupervisor(path = '/supervisor', width = 360) {
  return renderApp({ routes: discoverFeatureRoutes(), role: 'supervisor', width, path });
}

/** El servidor emite un evento al socket falso (dentro de `act`). */
export function serverEmit<E extends ServerToClientEventName>(
  fake: FakeRealtime,
  event: E,
  payload: ServerEventPayload<E>,
): void {
  act(() => fake.socket.serverEmit(event, payload));
}

export { installFakeRealtime };
