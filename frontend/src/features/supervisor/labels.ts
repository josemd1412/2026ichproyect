import type {
  AssignedRoom,
  PresenceUser,
  Report,
  ReportState,
  RiskType,
  Severity,
  VoidReason,
} from '@safemine/shared';
import type { RiskStatus } from '../../design-system';

/** Textos y utilidades de presentación del supervisor (español, calmados y sin culpas). */

export const RISK_TYPE_LABELS: Record<RiskType, string> = {
  derrame: 'Derrame',
  caida_objetos: 'Caída de objetos',
  derrumbe: 'Derrumbe',
  incendio: 'Incendio',
  electrico: 'Riesgo eléctrico',
  gas: 'Gas',
  acto_inseguro: 'Acto inseguro',
  condicion_insegura: 'Condición insegura',
  epp_faltante: 'Falta de EPP',
  persona_herida: 'Persona herida',
  otro: 'Otro riesgo',
};

export const STATE_LABELS: Record<ReportState, string> = {
  BORRADOR: 'Borrador',
  ENVIADO: 'Nuevo',
  RECIBIDO: 'Recibido',
  EN_ATENCION: 'En atención',
  CERRADO: 'Cerrado',
  ANULADO: 'Anulado',
};

/** Severidad del semáforo → estado visual del design system (forma + símbolo + texto). */
export const SEVERITY_STATUS: Record<Severity, RiskStatus> = {
  verde: 'controlado',
  ambar: 'precaucion',
  rojo: 'peligro',
};

export const SEVERITY_LABELS: Record<Severity, string> = {
  verde: 'Controlado',
  ambar: 'Precaución',
  rojo: 'Peligro',
};

export const VOID_REASON_LABELS: Record<Exclude<VoidReason, 'deshacer'>, string> = {
  falsa_alarma: 'Falsa alarma',
  duplicado: 'Duplicado',
};

/** Severidad vigente: la final del supervisor si existe; si no, la sugerida por la IA. */
export function effectiveSeverity(report: Report): Severity {
  return report.severidadFinal ?? report.severidadIA;
}

/** Rojo o emergencia: alerta bloqueante (S02 a pantalla completa, HU-15 criterio 2). */
export function isRedAlert(report: Report): boolean {
  return report.emergencia || effectiveSeverity(report) === 'rojo';
}

/** Mismo orden que el servidor: primero peligro y, dentro de cada grupo, la más reciente. */
export function compareReports(a: Report, b: Report): number {
  const byDanger = Number(!isRedAlert(a)) - Number(!isRedAlert(b));
  if (byDanger !== 0) return byDanger;
  const byDate = Date.parse(b.creadoEn) - Date.parse(a.creadoEn);
  if (byDate !== 0) return byDate;
  return a.id.localeCompare(b.id);
}

/** Orden de la brigada, igual que el servidor: la última modificada primero. */
export function compareForBrigade(a: Report, b: Report): number {
  const when = (r: Report) => Date.parse(r.actualizadoEn ?? r.creadoEn);
  return when(b) - when(a) || a.id.localeCompare(b.id);
}

/** Hora local "HH:MM". */
export function formatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit', hour12: false });
}

/** Fecha local "DD/MM/AAAA". */
export function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('es-PE', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

/** Zona del reporte: el nombre de la sala si coincide; los ids internos no son legibles. */
export function zoneLabel(report: Report, sala: AssignedRoom | null): string {
  if (!report.zonaId) return 'Zona sin indicar';
  if (sala && report.zonaId === sala.zonaId) return sala.zonaNombre;
  return 'Otra zona';
}

/** Autor visible: anónimo si así se envió (RF-27); si no, el nombre de la presencia. */
export function authorLabel(report: Report, presence: readonly PresenceUser[]): string {
  if (report.anonimo || !report.autorId) return 'Operario anónimo';
  return presence.find((p) => p.userId === report.autorId)?.nombre ?? 'Operario de la sala';
}

/** "1 operario conectado" / "N operarios conectados". */
export function connectedLabel(count: number): string {
  return count === 1 ? '1 operario conectado' : `${count} operarios conectados`;
}
