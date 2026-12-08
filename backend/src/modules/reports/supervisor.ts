/**
 * Utilidades puras de reportes para la gestión del supervisor (BE8; HU-15, HU-16, RF-12, RF-14).
 * Las usa `modules/alerts`; viven aquí porque trabajan sobre filas de `Report`.
 */
import type { CorrectiveAction, CorrectiveActionState, Severity } from '@safemine/shared';
import type {
  CorrectiveAction as DbCorrectiveAction,
  Report as DbReport,
} from '../../db/generated/client';

/** Orden del semáforo para el dashboard: rojo → ámbar → verde (HU-15, criterio 3). */
export const SEVERITY_RANK: Readonly<Record<Severity, number>> = { rojo: 0, ambar: 1, verde: 2 };

/** Etiquetas legibles de la severidad, para las notas de la bitácora. */
export const SEVERITY_LABELS: Readonly<Record<Severity, string>> = {
  rojo: 'rojo',
  ambar: 'ámbar',
  verde: 'verde',
};

/**
 * Severidad vigente: la que fijó el supervisor (RF-12); si no la cambió, roja para una emergencia
 * y, en lo demás, la de la IA.
 */
export function effectiveSeverity(
  row: Pick<DbReport, 'severidadFinal' | 'severidadIA' | 'emergencia'>,
): Severity {
  if (row.severidadFinal) return row.severidadFinal;
  if (row.emergencia) return 'rojo';
  return row.severidadIA ?? 'ambar';
}

/** Si el reporte es una alerta roja (va también a la brigada y se escala sin acuse). */
export function isRedAlert(
  row: Pick<DbReport, 'severidadFinal' | 'severidadIA' | 'emergencia'>,
): boolean {
  return effectiveSeverity(row) === 'rojo';
}

/** Momento desde el que se cuenta la antigüedad de un reporte enviado. */
export function sentAt(row: Pick<DbReport, 'enviadoEn' | 'creadoEn'>): Date {
  return row.enviadoEn ?? row.creadoEn;
}

/**
 * Orden del dashboard (HU-15, criterio 3): primero las de peligro y, dentro de cada grupo, la más
 * reciente primero. Ámbar y verde van juntas, ordenadas por fecha.
 */
export function compareForSupervisor(a: DbReport, b: DbReport): number {
  const byDanger = Number(!isRedAlert(a)) - Number(!isRedAlert(b));
  if (byDanger !== 0) return byDanger;
  const byDate = b.creadoEn.getTime() - a.creadoEn.getTime();
  if (byDate !== 0) return byDate;
  return a.id.localeCompare(b.id);
}

/** Orden de la brigada: la alerta modificada más recientemente va primero (RF-11). */
export function compareForBrigade(a: DbReport, b: DbReport): number {
  const byChange = b.actualizadoEn.getTime() - a.actualizadoEn.getTime();
  return byChange !== 0 ? byChange : a.id.localeCompare(b.id);
}

const ACTION_STATES: Readonly<Record<DbCorrectiveAction['estado'], CorrectiveActionState>> = {
  PENDIENTE: 'pendiente',
  EN_CURSO: 'en_curso',
  HECHA: 'completada',
};

/** Fila de `CorrectiveAction` → formato de la API. */
export function toApiCorrectiveAction(row: DbCorrectiveAction): CorrectiveAction {
  return {
    id: row.id,
    reportId: row.reportId,
    responsable: row.responsable,
    accion: row.accion,
    estado: ACTION_STATES[row.estado],
  };
}

/**
 * Nota de la bitácora cuando el supervisor ajusta la severidad (HU-16, criterio 2). La original de
 * la IA se conserva en `severidadIA`; aquí solo se deja constancia del cambio.
 */
export function severityChangeNote(
  row: Pick<DbReport, 'severidadFinal' | 'severidadIA' | 'emergencia'>,
  nueva: Severity | undefined,
): string | null {
  if (!nueva) return null;
  const actual = row.severidadFinal ?? row.severidadIA ?? 'ambar';
  if (nueva === actual) return null;
  return `Severidad ajustada de ${SEVERITY_LABELS[actual]} a ${SEVERITY_LABELS[nueva]}.`;
}

/** Une notas no vacías en un solo texto (o `null`). */
export function joinNotes(...notas: (string | null | undefined)[]): string | null {
  const partes = notas.map((n) => n?.trim()).filter((n): n is string => Boolean(n));
  return partes.length > 0 ? partes.join(' ') : null;
}
