import { create } from 'zustand';
import type { Protocol, Report, ReportState, Severity } from '@safemine/shared';
import { api, toFriendlyMessage } from '../../core/api';
import { compareForBrigade, compareReports } from './labels';

/**
 * Estado del supervisor (S01–S03): reportes de la sala, alertas rojas pendientes de "Recibido"
 * (S02 bloqueante) y avisos no bloqueantes (ámbar, verde y pedidos de ayuda). Es un *store* de
 * módulo para que el dashboard, el detalle y el *overlay* compartan los mismos datos al navegar.
 * Lo reutiliza la vista desktop (FE8).
 */

export interface BlockingAlert {
  report: Report;
  protocolo: Protocol | null;
}

export type Notice =
  | { kind: 'report'; id: string; report: Report }
  | { kind: 'help'; id: string; operario: { id: string; nombre: string }; mensaje?: string };

/** Filtros de la lista en S01 celular (se combinan). `null` = sin filtrar. */
export interface ListFilter {
  severidad: Severity | null;
  estado: ReportState | null;
}

export const NO_FILTER: ListFilter = { severidad: null, estado: null };

export type LoadStatus = 'idle' | 'loading' | 'ready' | 'error';

interface SupervisorData {
  roomId: string | null;
  reports: Report[];
  status: LoadStatus;
  error: string | null;
  /** Alertas rojas o de emergencia que aún no tienen "Recibido" en este equipo (cola). */
  blocking: BlockingAlert[];
  /** Avisos no bloqueantes, el más reciente primero. */
  notices: Notice[];
  /** Protocolos ya conocidos, por id (llegan con `alert:emergency` o se piden en S03). */
  protocols: Record<string, Protocol>;
  /** Se conserva al abrir un reporte y volver. */
  filter: ListFilter;
  /** Nombres de zona por id; solo la brigada los carga (recibe alertas de varias zonas). */
  zoneNames: Readonly<Record<string, string>>;
}

interface SupervisorActions {
  setFilter(filter: ListFilter): void;
  /** Carga (o recarga) los reportes de la sala desde `GET /api/rooms/:id/reports`. */
  load(roomId: string): Promise<void>;
  /** Inserta o reemplaza un reporte manteniendo el orden del servidor. */
  upsert(report: Report): void;
  remove(reportId: string): void;
  pushBlocking(alert: BlockingAlert): void;
  dismissBlocking(reportId: string): void;
  pushNotice(notice: Notice): void;
  dismissNotice(id: string): void;
  rememberProtocol(protocol: Protocol): void;
}

export type SupervisorState = SupervisorData & SupervisorActions;

const INITIAL: SupervisorData = {
  roomId: null,
  reports: [],
  status: 'idle',
  error: null,
  blocking: [],
  notices: [],
  protocols: {},
  filter: NO_FILTER,
  zoneNames: {},
};

/** Máximo de avisos visibles a la vez (los más antiguos se descartan). */
export const MAX_NOTICES = 3;

/** La brigada ordena por última modificación; la sala, peligro primero y por fecha. */
const orderFor = (roomId: string | null) =>
  roomId === 'brigada' ? compareForBrigade : compareReports;

let loadSeq = 0;

export const useSupervisorStore = create<SupervisorState>()((set, get) => ({
  ...INITIAL,

  setFilter(filter) {
    set({ filter });
  },

  async load(roomId) {
    const seq = ++loadSeq;
    const firstLoad = get().roomId !== roomId || get().status === 'idle';
    set({ roomId, status: firstLoad ? 'loading' : get().status, error: null });
    try {
      const { reports } = await api.call('roomReports', { params: { id: roomId } });
      if (seq !== loadSeq) return;
      set({ reports: [...reports].sort(orderFor(roomId)), status: 'ready', error: null });
    } catch (error) {
      if (seq !== loadSeq) return;
      set({ status: get().reports.length ? 'ready' : 'error', error: toFriendlyMessage(error) });
    }
  },

  upsert(incoming) {
    // La respuesta a una acción propia no trae `accionBrigada`: se conserva la que ya se sabía.
    const previous = get().reports.find((r) => r.id === incoming.id)?.accionBrigada;
    const report =
      previous && !incoming.accionBrigada ? { ...incoming, accionBrigada: previous } : incoming;
    const others = get().reports.filter((r) => r.id !== report.id);
    const blocking = get().blocking.map((a) => (a.report.id === report.id ? { ...a, report } : a));
    set({ reports: [...others, report].sort(orderFor(get().roomId)), blocking });
  },

  remove(reportId) {
    set({
      reports: get().reports.filter((r) => r.id !== reportId),
      blocking: get().blocking.filter((a) => a.report.id !== reportId),
      notices: get().notices.filter((n) => n.kind !== 'report' || n.report.id !== reportId),
    });
  },

  pushBlocking(alert) {
    const { blocking } = get();
    const index = blocking.findIndex((a) => a.report.id === alert.report.id);
    if (alert.protocolo) get().rememberProtocol(alert.protocolo);
    if (index >= 0) {
      // Reemisión (escalamiento a los 30 s): se actualiza sin duplicar la alerta.
      const current = blocking[index]!;
      const next = [...blocking];
      next[index] = { report: alert.report, protocolo: alert.protocolo ?? current.protocolo };
      set({ blocking: next });
      return;
    }
    set({
      blocking: [...blocking, alert],
      notices: get().notices.filter((n) => n.kind !== 'report' || n.report.id !== alert.report.id),
    });
  },

  dismissBlocking(reportId) {
    set({ blocking: get().blocking.filter((a) => a.report.id !== reportId) });
  },

  pushNotice(notice) {
    const rest = get().notices.filter((n) => n.id !== notice.id);
    set({ notices: [notice, ...rest].slice(0, MAX_NOTICES) });
  },

  dismissNotice(id) {
    set({ notices: get().notices.filter((n) => n.id !== id) });
  },

  rememberProtocol(protocol) {
    set({ protocols: { ...get().protocols, [protocol.id]: protocol } });
  },
}));

/** Solo para tests: vacía el estado del supervisor. */
export function resetSupervisorStore(): void {
  loadSeq += 1;
  useSupervisorStore.setState({ ...INITIAL });
}
