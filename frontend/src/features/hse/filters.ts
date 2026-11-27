import type { AnalyticsQuery } from '@safemine/shared';

/**
 * Filtros de H01 (HU-19, CU-09): rango de fechas, zona y turno. Viven en la *query* de la URL
 * (`?desde=2026-11-01&hasta=2026-11-30&zona=z3&turno=t-dia`) para compartir la vista con el
 * comité de SST. Sin fechas en la URL se usan los últimos 30 días, igual que el backend (BE11).
 */

export interface HseFilters {
  desde: string;
  hasta: string;
  zona: string | null;
  turno: string | null;
}

export const HSE_FILTER_KEYS = ['desde', 'hasta', 'zona', 'turno'] as const;
export type HseFilterKey = (typeof HSE_FILTER_KEYS)[number];

/** Días del rango por defecto (HU-19: "últimos 30 días"). */
export const DEFAULT_RANGE_DAYS = 30;

/** Desfase de la hora del sitio (Perú, UTC−5) respecto de UTC, en minutos. */
const SITE_UTC_OFFSET_MIN = -300;
const DAY_MS = 24 * 60 * 60 * 1000;
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Día local del sitio (`YYYY-MM-DD`) de un instante. */
export function siteDay(instant: Date): string {
  return new Date(instant.getTime() + SITE_UTC_OFFSET_MIN * 60 * 1000).toISOString().slice(0, 10);
}

export function addDays(day: string, days: number): string {
  return new Date(Date.parse(`${day}T00:00:00.000Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

function isDay(value: string | null): value is string {
  return !!value && ISO_DAY.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00.000Z`));
}

/** Rango por defecto: los 30 días que terminan hoy (hora del sitio). */
export function defaultRange(now: Date = new Date()): { desde: string; hasta: string } {
  const hasta = siteDay(now);
  return { desde: addDays(hasta, -(DEFAULT_RANGE_DAYS - 1)), hasta };
}

/** Lee los filtros de la URL; las fechas inválidas se reemplazan por el rango por defecto. */
export function parseHseFilters(params: URLSearchParams, now: Date = new Date()): HseFilters {
  const range = defaultRange(now);
  const hastaParam = params.get('hasta');
  const desdeParam = params.get('desde');
  const hasta = isDay(hastaParam) ? hastaParam : range.hasta;
  const desde = isDay(desdeParam) ? desdeParam : addDays(hasta, -(DEFAULT_RANGE_DAYS - 1));
  return {
    desde,
    hasta,
    zona: params.get('zona') || null,
    turno: params.get('turno') || null,
  };
}

/** Copia de `params` con un filtro cambiado (vacío = quitarlo). */
export function withHseFilter(
  params: URLSearchParams,
  key: HseFilterKey,
  value: string,
): URLSearchParams {
  const next = new URLSearchParams(params);
  if (value) next.set(key, value);
  else next.delete(key);
  return next;
}

/** Copia de `params` sin filtros (vuelve a los últimos 30 días, todas las zonas y turnos). */
export function withoutHseFilters(params: URLSearchParams): URLSearchParams {
  const next = new URLSearchParams(params);
  for (const key of HSE_FILTER_KEYS) next.delete(key);
  return next;
}

/** El rango es válido si "desde" no es posterior a "hasta". */
export function isValidRange(filters: Pick<HseFilters, 'desde' | 'hasta'>): boolean {
  return filters.desde <= filters.hasta;
}

/** Query de `GET /api/analytics` y de la exportación CSV. */
export function toAnalyticsQuery(filters: HseFilters): AnalyticsQuery {
  return {
    from: filters.desde,
    to: filters.hasta,
    ...(filters.zona ? { zonaId: filters.zona } : {}),
    ...(filters.turno ? { turnoId: filters.turno } : {}),
  };
}

/** Texto de la *query* (`from=…&to=…&zonaId=…`). */
export function toQueryString(query: AnalyticsQuery): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== '') search.set(key, String(value));
  }
  return search.toString();
}
