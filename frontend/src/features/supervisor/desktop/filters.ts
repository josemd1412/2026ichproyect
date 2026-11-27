import {
  REPORT_STATES,
  RISK_TYPES,
  SEVERITIES,
  type AssignedRoom,
  type Report,
  type ReportState,
  type RiskType,
  type Severity,
} from '@safemine/shared';
import { effectiveSeverity, zoneLabel } from '../labels';

/**
 * Filtros del S01 completo (HU-17 criterio 2): zona, estado, tipo y severidad. Viven en la *query*
 * de la URL (`?zona=z3&estado=ENVIADO&tipo=gas&severidad=rojo`) para poder compartir la vista, y
 * se aplican sobre los reportes ya cargados, sin volver a pedirlos al servidor.
 */

/** Estados que puede ver la sala (los borradores nunca llegan; los anulados salen de la lista). */
export const FILTER_STATES = REPORT_STATES.filter(
  (s): s is Exclude<ReportState, 'BORRADOR' | 'ANULADO'> => s !== 'BORRADOR' && s !== 'ANULADO',
);

export interface DesktopFilters {
  zona: string | null;
  estado: ReportState | null;
  tipo: RiskType | null;
  severidad: Severity | null;
}

export const FILTER_KEYS = ['zona', 'estado', 'tipo', 'severidad'] as const;
export type FilterKey = (typeof FILTER_KEYS)[number];

/** Valor de zona para los reportes sin zona (p. ej., emergencia sin ubicación). */
export const NO_ZONE = 'sin-zona';

function pick<T extends string>(value: string | null, allowed: readonly T[]): T | null {
  return value && (allowed as readonly string[]).includes(value) ? (value as T) : null;
}

/** Lee los filtros de la URL; los valores desconocidos se ignoran. */
export function parseFilters(params: URLSearchParams): DesktopFilters {
  const zona = params.get('zona');
  return {
    zona: zona ? zona : null,
    estado: pick(params.get('estado'), FILTER_STATES),
    tipo: pick(params.get('tipo'), RISK_TYPES),
    severidad: pick(params.get('severidad'), SEVERITIES),
  };
}

/** Devuelve una copia de `params` con el filtro cambiado (vacío = quitarlo). */
export function withFilter(
  params: URLSearchParams,
  key: FilterKey,
  value: string,
): URLSearchParams {
  const next = new URLSearchParams(params);
  if (value) next.set(key, value);
  else next.delete(key);
  return next;
}

/** Copia de `params` sin ningún filtro. */
export function withoutFilters(params: URLSearchParams): URLSearchParams {
  const next = new URLSearchParams(params);
  for (const key of FILTER_KEYS) next.delete(key);
  return next;
}

export function hasFilters(filters: DesktopFilters): boolean {
  return FILTER_KEYS.some((key) => filters[key] !== null);
}

export function zoneKey(report: Report): string {
  return report.zonaId ?? NO_ZONE;
}

export function applyFilters(reports: readonly Report[], filters: DesktopFilters): Report[] {
  return reports.filter(
    (r) =>
      (!filters.zona || zoneKey(r) === filters.zona) &&
      (!filters.estado || r.estado === filters.estado) &&
      (!filters.tipo || r.tipo === filters.tipo) &&
      (!filters.severidad || effectiveSeverity(r) === filters.severidad),
  );
}

/** Nombre visible de una zona: el del catálogo, el de la sala o un texto genérico. */
export function zoneName(
  key: string,
  names: Readonly<Record<string, string>>,
  sala: AssignedRoom | null,
): string {
  if (key === NO_ZONE) return 'Zona sin indicar';
  if (names[key]) return names[key];
  if (sala && sala.zonaId === key) return sala.zonaNombre;
  return zoneLabel({ zonaId: key } as Report, sala);
}

export interface ZoneGroup {
  key: string;
  name: string;
  reports: Report[];
}

/**
 * Agrupa por zona (Gestalt: proximidad, informe §8.2). Como los reportes ya vienen ordenados
 * rojo → ámbar → verde y por antigüedad, cada grupo conserva ese orden y los grupos quedan
 * ordenados por su alerta más grave.
 */
export function groupByZone(
  reports: readonly Report[],
  names: Readonly<Record<string, string>>,
  sala: AssignedRoom | null,
): ZoneGroup[] {
  const groups = new Map<string, ZoneGroup>();
  for (const r of reports) {
    const key = zoneKey(r);
    let group = groups.get(key);
    if (!group) {
      group = { key, name: zoneName(key, names, sala), reports: [] };
      groups.set(key, group);
    }
    group.reports.push(r);
  }
  return [...groups.values()];
}

export function countBy<K extends string>(reports: readonly Report[], key: (r: Report) => K) {
  const counts = new Map<K, number>();
  for (const r of reports) counts.set(key(r), (counts.get(key(r)) ?? 0) + 1);
  return counts;
}
