/**
 * Conversión de filas de Prisma al formato de la API (`@safemine/shared`) y utilidades puras del
 * módulo de reportes (BE7).
 */
import type { Severity } from '@safemine/shared';
import {
  RiskType,
  confirmationMode,
  type ConfirmationMode,
  type MissingField,
  type Report,
  type ReportEvent,
  type Role,
} from '@safemine/shared';
import type { Report as DbReport, ReportEvent as DbReportEvent } from '../../db/generated/client';
import { normalizeZone } from '../triage';

/** Quién consulta un reporte; decide si se oculta el autor de un reporte anónimo (RF-27). */
export interface ReportViewer {
  id: string;
  role: Role;
}

/** Roles que pueden leer cualquier reporte con `GET /reports/:id`. */
export const SUPERVISION_ROLES: readonly Role[] = ['supervisor', 'hse'];

/** Severidad por defecto si una fila antigua no tiene la de la IA (no debería pasar con BE7). */
const FALLBACK_SEVERITY: Severity = 'ambar';

/**
 * Fila de la base → `Report` de la API.
 * - Sin `viewer` se usa la vista de la sala: un reporte anónimo oculta su autor.
 * - El autor y HSE siempre ven `autorId` (RF-27: anónimo para la sala, visible para HSE).
 */
export function toApiReport(row: DbReport, viewer?: ReportViewer): Report {
  const tipo = RiskType.safeParse(row.tipo);
  const verAutor =
    !row.anonimo || (viewer !== undefined && (viewer.role === 'hse' || viewer.id === row.autorId));
  return {
    id: row.id,
    autorId: verAutor ? row.autorId : null,
    zonaId: row.zonaId,
    tipo: tipo.success ? tipo.data : 'otro',
    ubicacion: row.ubicacion,
    descripcion: row.descripcion.slice(0, 500),
    transcripcion: row.transcripcion,
    personasAfectadas: row.personasAfectadas,
    severidadIA: row.severidadIA ?? FALLBACK_SEVERITY,
    severidadFinal: row.severidadFinal,
    confianza: Math.min(1, Math.max(0, row.confianza ?? 0)),
    emergencia: row.emergencia,
    anonimo: row.anonimo,
    provisional: row.provisional,
    estado: row.estado,
    protocoloId: row.protocoloId,
    creadoEn: row.creadoEn.toISOString(),
    actualizadoEn: row.actualizadoEn.toISOString(),
  };
}

export function toApiReportEvent(row: DbReportEvent): ReportEvent {
  return {
    id: row.id,
    reportId: row.reportId,
    actorId: row.actorId,
    deEstado: row.deEstado,
    aEstado: row.aEstado,
    nota: row.nota,
    en: row.en.toISOString(),
  };
}

/** Campos que todavía faltan en un reporte guardado (misma semántica que `TriageResult.faltantes`). */
export function missingFields(
  row: Pick<DbReport, 'zonaId' | 'tipo' | 'descripcion'>,
): MissingField[] {
  const faltan: MissingField[] = [];
  if (!row.zonaId) faltan.push('zona');
  if (!row.tipo || row.tipo === 'otro') faltan.push('tipo');
  if (row.descripcion.trim() === '') faltan.push('descripcion');
  return faltan;
}

/** Modo de confirmación de un borrador guardado, tal como lo dejó el triage. */
export function storedConfirmationMode(row: DbReport): ConfirmationMode {
  return confirmationMode(row.severidadIA ?? FALLBACK_SEVERITY, row.confianza ?? 0, {
    esEmergencia: row.emergencia,
    faltantes: missingFields(row),
  });
}

/**
 * Modo de confirmación tras una corrección del autor (HU-06, criterio 4: "se vuelve a pedir
 * confirmación"):
 * - si aún falta un campo → `aclaracion`;
 * - si es emergencia → `ninguna` (no se frena una alerta roja);
 * - en otro caso → `explicita`: después de corregir nunca se envía solo (sin `implicita`), y como
 *   el dato lo dio el propio operario ya no se pide aclaración por confianza baja.
 */
export function correctedConfirmationMode(row: DbReport): ConfirmationMode {
  if (missingFields(row).length > 0) return 'aclaracion';
  if (row.emergencia) return 'ninguna';
  return 'explicita';
}

/** Zona en el formato corto del triage ("Zona 3" → "3"). */
export function shortZone(nombre: string | null | undefined): string | null {
  return normalizeZone(nombre ?? null);
}

/** Nota JSON que guarda un `ReportEvent` de creación o de corrección (las transiciones usan texto). */
export type ReportEventNote =
  | { accion: 'creado'; fuente: string; provisional: boolean }
  | {
      accion: 'correccion';
      campo: string;
      anterior: unknown;
      nuevo: unknown;
      anteriorTexto?: string | null;
      nuevoTexto?: string | null;
    };

/** Lee la nota de un evento si es de creación o de corrección; `null` si es texto libre. */
export function parseReportEventNote(nota: string | null): ReportEventNote | null {
  if (!nota || !nota.startsWith('{')) return null;
  try {
    const value = JSON.parse(nota) as { accion?: unknown };
    return value.accion === 'creado' || value.accion === 'correccion'
      ? (value as ReportEventNote)
      : null;
  } catch {
    return null;
  }
}
