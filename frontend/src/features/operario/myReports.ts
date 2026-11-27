import { create } from 'zustand';
import type { Report, ReportUpdatedPayload } from '@safemine/shared';
import { api, toFriendlyMessage } from '../../core/api';
import { ackMessage, MY_REPORTS_EMPTY, statusMessage } from './emergencyCopy';
import type { VisibleReportState } from './emergencyCopy';
import { receiveEmergencyUpdate, useEmergency } from './emergency';
import { getReportFlowDeps } from './reportFlow';
import { supervisorName } from './zoneCatalog';

/**
 * "Mis reportes" (P07, HU-09): lista de `GET /api/reports?mine=1` que se actualiza con los acuses
 * (`report:updated` por Socket.IO o, como respaldo, el *polling*). Cada acuse que llega mientras
 * la app está abierta vibra y se dice: "{Supervisor} recibió tu reporte de {tipo}".
 */
export interface MyReportsState {
  reports: Report[];
  loaded: boolean;
  loading: boolean;
  error: string | null;
}

const INITIAL: MyReportsState = { reports: [], loaded: false, loading: false, error: null };

export const useMyReports = create<MyReportsState>()(() => ({ ...INITIAL }));

/** Acuses ya anunciados (`id:estado`): el socket y el *polling* pueden traer el mismo cambio. */
const announced = new Set<string>();

function byNewest(a: Report, b: Report): number {
  return Date.parse(b.creadoEn) - Date.parse(a.creadoEn);
}

/** Agrega o reemplaza un reporte en la lista (sin anunciar nada). */
export function upsertMyReport(report: Report): void {
  const { reports } = useMyReports.getState();
  const index = reports.findIndex((r) => r.id === report.id);
  const next =
    index >= 0 ? reports.map((r) => (r.id === report.id ? report : r)) : [...reports, report];
  useMyReports.setState({ reports: next.sort(byNewest) });
}

/**
 * Aplica un cambio de estado de un reporte propio: actualiza la tarjeta y, si es un acuse del
 * supervisor (recibido, asignado, cerrado), vibra y lo dice. La emergencia en curso lo anuncia
 * a su manera en P06 ("Lucía y la brigada recibieron la alerta").
 */
export function applyReportUpdate(payload: ReportUpdatedPayload): void {
  const { report, deEstado, aEstado } = payload;
  upsertMyReport(report);

  if (useEmergency.getState().report?.id === report.id) {
    receiveEmergencyUpdate(payload);
    return;
  }
  if (deEstado === aEstado) return;
  const key = `${report.id}:${aEstado}`;
  if (announced.has(key)) return;
  const message = ackMessage(aEstado, report.tipo, supervisorName());
  if (!message) return;
  announced.add(key);
  const deps = getReportFlowDeps();
  deps.feedback.vibrate('doble');
  void deps.output().speak(message, { interrupt: false });
}

/**
 * Carga `GET /api/reports?mine=1`. Los cambios de estado respecto de la lista anterior se tratan
 * como acuses (así el *polling* cubre al socket caído).
 */
export async function loadMyReports(): Promise<Report[] | null> {
  const before = new Map(useMyReports.getState().reports.map((r) => [r.id, r.estado]));
  useMyReports.setState({ loading: true });
  let reports: Report[];
  try {
    reports = (await api.call('listReports', { query: { mine: '1' } })).reports;
  } catch (failure) {
    useMyReports.setState({ loading: false, error: toFriendlyMessage(failure) });
    return null;
  }
  const visible = reports.filter((r) => r.estado !== 'BORRADOR').sort(byNewest);
  useMyReports.setState({ reports: visible, loaded: true, loading: false, error: null });
  for (const report of visible) {
    const previous = before.get(report.id);
    if (previous && previous !== report.estado) {
      applyReportUpdate({ report, deEstado: previous, aEstado: report.estado, nota: null });
    }
  }
  return visible;
}

/** Último reporte enviado (el más reciente que no es borrador). */
export function lastReport(): Report | null {
  return useMyReports.getState().reports.find((r) => r.estado !== 'BORRADOR') ?? null;
}

/** "¿Qué pasó con mi reporte?" (HU-09, criterio 2): lee el estado del último. */
export async function speakLastReportStatus(): Promise<string> {
  if (!useMyReports.getState().loaded) await loadMyReports();
  const last = lastReport();
  const text = last
    ? statusMessage(last.estado as VisibleReportState, last.tipo, supervisorName())
    : MY_REPORTS_EMPTY;
  void getReportFlowDeps().output().speak(text);
  return text;
}

/** Tests y cierre de sesión. */
export function resetMyReports(): void {
  announced.clear();
  useMyReports.setState({ ...INITIAL });
}
