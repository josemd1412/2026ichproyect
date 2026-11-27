/**
 * Rango de fechas de la analítica HSE (BE11, RF-24). Las fechas `YYYY-MM-DD` se interpretan en la
 * hora local de la operación (Perú, UTC−5 sin horario de verano), de modo que un reporte del turno
 * noche a las 22:00 cuenta en su día local y no en el siguiente día UTC.
 */

/** Desfase de la hora local de la operación respecto de UTC, en minutos (Perú: UTC−5). */
export const SITE_UTC_OFFSET_MIN = -300;

/** Días por defecto cuando la consulta no trae `from` (HU-19: "últimos 30 días"). */
export const DEFAULT_RANGE_DAYS = 30;

/** Rango máximo permitido (evita series diarias enormes). */
export const MAX_RANGE_DAYS = 366;

const DAY_MS = 24 * 60 * 60 * 1000;
const OFFSET_MS = SITE_UTC_OFFSET_MIN * 60 * 1000;

export interface Period {
  /** Primer día del rango, `YYYY-MM-DD` (hora local). */
  desde: string;
  /** Último día del rango, inclusive. */
  hasta: string;
  /** Inicio del rango en UTC (inclusive). */
  start: Date;
  /** Fin del rango en UTC (exclusivo): medianoche local del día siguiente a `hasta`. */
  end: Date;
}

export class PeriodError extends Error {}

/** Día local (`YYYY-MM-DD`) de un instante. */
export function localDay(instant: Date): string {
  return new Date(instant.getTime() + OFFSET_MS).toISOString().slice(0, 10);
}

/** Hora local (0–23) de un instante. */
export function localHour(instant: Date): number {
  return new Date(instant.getTime() + OFFSET_MS).getUTCHours();
}

/** Medianoche local de un día `YYYY-MM-DD`, como instante UTC. */
export function localMidnight(day: string): Date {
  return new Date(Date.parse(`${day}T00:00:00.000Z`) - OFFSET_MS);
}

function addDays(day: string, days: number): string {
  return new Date(Date.parse(`${day}T00:00:00.000Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Lista de días entre `desde` y `hasta`, ambos inclusive. */
export function daysOf(period: Pick<Period, 'desde' | 'hasta'>): string[] {
  const days: string[] = [];
  for (let day = period.desde; day <= period.hasta; day = addDays(day, 1)) days.push(day);
  return days;
}

/**
 * Resuelve el rango. Sin `to` se usa hoy; sin `from`, los 30 días que terminan en `to`.
 * Lanza `PeriodError` si `from` es posterior a `to` o si el rango supera `MAX_RANGE_DAYS`.
 */
export function resolvePeriod(
  query: { from?: string | undefined; to?: string | undefined },
  now: Date,
): Period {
  const hasta = query.to ?? localDay(now);
  const desde = query.from ?? addDays(hasta, -(DEFAULT_RANGE_DAYS - 1));
  if (desde > hasta) throw new PeriodError('La fecha inicial es posterior a la fecha final.');
  const start = localMidnight(desde);
  const end = localMidnight(addDays(hasta, 1));
  if ((end.getTime() - start.getTime()) / DAY_MS > MAX_RANGE_DAYS) {
    throw new PeriodError(`El rango no puede superar ${MAX_RANGE_DAYS} días.`);
  }
  return { desde, hasta, start, end };
}
