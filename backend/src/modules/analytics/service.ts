/**
 * Analítica HSE (BE11, RF-24, HU-19, CU-09): carga los reportes de un rango y calcula los
 * indicadores de H01. Los cálculos son funciones puras sobre las filas cargadas, para probarlos con
 * casos conocidos.
 *
 * Reglas:
 * - Los borradores (BORRADOR) no son reportes enviados y no cuentan. Los ANULADO sí (porEstado).
 * - El rango filtra por `creadoEn` en hora local (ver `period.ts`).
 * - Severidad de los conteos: la final si existe; si no, la de la IA.
 * - Precisión de la IA (plan de evaluación §3): solo reportes con `severidadFinal`; coincide si es
 *   igual a `severidadIA`.
 * - Turno: el de la sala (zona × turno) del reporte; sin sala, el turno cuyo horario contiene la
 *   hora local de envío (o de creación).
 */
import {
  REPORT_STATES,
  RISK_TYPES,
  RiskType,
  SEVERITIES,
  type AnalyticsResponse,
  type ReportState,
  type Severity,
} from '@safemine/shared';
import { getPrisma, type PrismaClient } from '../../db/client';
import type { Prisma } from '../../db/generated/client';
import { daysOf, localDay, localHour, type Period } from './period';

/** Etiqueta para reportes sin zona o sin turno identificable. */
export const NO_ZONE = 'Sin zona';
export const NO_SHIFT = 'Sin turno';

export interface AnalyticsFilters {
  zonaId?: string | undefined;
  turnoId?: string | undefined;
}

const reportInclude = {
  zona: true,
  sala: { include: { turno: true } },
  autor: { select: { id: true, codigo: true, nombre: true } },
  protocolo: { select: { codigo: true } },
  eventos: {
    orderBy: { en: 'asc' },
    include: { actor: { select: { codigo: true, nombre: true } } },
  },
  acciones: { orderBy: { creadoEn: 'asc' } },
} satisfies Prisma.ReportInclude;

export type AnalyticsReportRow = Prisma.ReportGetPayload<{ include: typeof reportInclude }>;

export interface ShiftInfo {
  id: string;
  nombre: string;
  horaInicio: string;
  horaFin: string;
}

/** Reporte cargado con su turno ya resuelto. */
export interface LoadedReport {
  row: AnalyticsReportRow;
  turno: ShiftInfo | null;
}

function hourOf(hhmm: string): number {
  const [h = '0', m = '0'] = hhmm.split(':');
  return Number(h) + Number(m) / 60;
}

/** Turno cuyo horario contiene la hora local del instante (el turno noche cruza la medianoche). */
export function shiftAt(instant: Date, shifts: readonly ShiftInfo[]): ShiftInfo | null {
  const h = localHour(instant) + instant.getUTCMinutes() / 60;
  for (const shift of shifts) {
    const start = hourOf(shift.horaInicio);
    const end = hourOf(shift.horaFin);
    const inside = start <= end ? h >= start && h < end : h >= start || h < end;
    if (inside) return shift;
  }
  return null;
}

/** Carga los reportes enviados del rango con zona, sala, turno, autor, eventos y acciones. */
export async function loadReports(
  period: Period,
  filters: AnalyticsFilters,
  prisma: PrismaClient = getPrisma(),
): Promise<LoadedReport[]> {
  const [rows, shifts] = await Promise.all([
    prisma.report.findMany({
      where: {
        estado: { not: 'BORRADOR' },
        creadoEn: { gte: period.start, lt: period.end },
        ...(filters.zonaId ? { zonaId: filters.zonaId } : {}),
      },
      include: reportInclude,
      orderBy: { creadoEn: 'asc' },
    }),
    prisma.shift.findMany({ orderBy: { horaInicio: 'asc' } }),
  ]);
  const loaded = rows.map((row) => ({
    row,
    turno: row.sala?.turno ?? shiftAt(row.enviadoEn ?? row.creadoEn, shifts),
  }));
  return filters.turnoId ? loaded.filter((r) => r.turno?.id === filters.turnoId) : loaded;
}

/** Severidad vigente: la final si el supervisor la fijó; si no, la de la IA. */
export function currentSeverity(row: Pick<AnalyticsReportRow, 'severidadFinal' | 'severidadIA'>) {
  return row.severidadFinal ?? row.severidadIA;
}

/** El reporte se clasificó con el respaldo de reglas (sin LLM o con datos incompletos). */
export function classifiedByRules(row: Pick<AnalyticsReportRow, 'provisional' | 'fuenteTriage'>) {
  return row.provisional || row.fuenteTriage === 'reglas';
}

/** Primer acuse (transición a RECIBIDO) del reporte, si existe. */
export function firstAck(row: Pick<AnalyticsReportRow, 'eventos'>): Date | null {
  return row.eventos.find((e) => e.aEstado === 'RECIBIDO')?.en ?? null;
}

/** Minutos de ENVIADO a CERRADO; `null` si falta alguna marca o el orden es inválido. */
export function closeMinutes(row: Pick<AnalyticsReportRow, 'enviadoEn' | 'cerradoEn'>) {
  if (!row.enviadoEn || !row.cerradoEn) return null;
  const ms = row.cerradoEn.getTime() - row.enviadoEn.getTime();
  return ms >= 0 ? ms / 60_000 : null;
}

/** Segundos de ENVIADO al primer acuse; `null` si no hubo acuse. */
export function ackSeconds(row: Pick<AnalyticsReportRow, 'enviadoEn' | 'eventos'>) {
  const ack = firstAck(row);
  if (!row.enviadoEn || !ack) return null;
  const ms = ack.getTime() - row.enviadoEn.getTime();
  return ms >= 0 ? ms / 1000 : null;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export function mean(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  return round2(values.reduce((a, b) => a + b, 0) / values.length);
}

export function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const value = sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
  return round2(value);
}

const percent = (part: number, whole: number) =>
  whole === 0 ? null : round2((part / whole) * 100);

/** Cuenta por clave; las claves de `order` aparecen siempre (en 0) y en ese orden. */
function countBy<K extends string>(keys: readonly K[], order: readonly K[] = []) {
  const counts = new Map<K, number>(order.map((k) => [k, 0]));
  for (const key of keys) counts.set(key, (counts.get(key) ?? 0) + 1);
  const ordered = [...counts.entries()].map(([clave, total]) => ({ clave, total }));
  if (order.length > 0) return ordered;
  return ordered.sort((a, b) => b.total - a.total || a.clave.localeCompare(b.clave));
}

/** Precisión de la IA y matriz de confusión 3×3 (filas: severidad IA; columnas: final). */
export function aiAccuracy(
  rows: readonly Pick<AnalyticsReportRow, 'severidadIA' | 'severidadFinal'>[],
): AnalyticsResponse['precisionIA'] {
  const cells = new Map<string, number>();
  let evaluados = 0;
  let coincidencias = 0;
  for (const { severidadIA, severidadFinal } of rows) {
    if (!severidadFinal || !severidadIA) continue;
    evaluados += 1;
    if (severidadIA === severidadFinal) coincidencias += 1;
    const key = `${severidadIA}:${severidadFinal}`;
    cells.set(key, (cells.get(key) ?? 0) + 1);
  }
  const matriz = SEVERITIES.flatMap((ia) =>
    SEVERITIES.map((final) => ({ ia, final, total: cells.get(`${ia}:${final}`) ?? 0 })),
  );
  return { evaluados, coincidencias, porcentaje: percent(coincidencias, evaluados), matriz };
}

/** Calcula los indicadores de H01 a partir de los reportes cargados. */
export function computeAnalytics(period: Period, reports: readonly LoadedReport[]) {
  const rows = reports.map((r) => r.row);
  const severities = rows.map(currentSeverity).filter((s): s is Severity => s !== null);
  const tipos = rows.map((r) => {
    const tipo = RiskType.safeParse(r.tipo);
    return tipo.success ? tipo.data : 'otro';
  });
  const closes = rows.map(closeMinutes).filter((n): n is number => n !== null);
  const acks = rows.map(ackSeconds).filter((n): n is number => n !== null);
  const porReglas = rows.filter(classifiedByRules).length;

  const perDay = new Map(daysOf(period).map((d) => [d, 0]));
  for (const row of rows) {
    const day = localDay(row.creadoEn);
    if (perDay.has(day)) perDay.set(day, perDay.get(day)! + 1);
  }

  const response: AnalyticsResponse = {
    desde: period.desde,
    hasta: period.hasta,
    total: rows.length,
    porSeveridad: countBy<Severity>(severities, SEVERITIES),
    porTipo: countBy(tipos, RISK_TYPES),
    porZona: countBy(rows.map((r) => r.zona?.nombre ?? NO_ZONE)),
    porTurno: countBy(reports.map((r) => r.turno?.nombre ?? NO_SHIFT)),
    porEstado: countBy<ReportState>(
      rows.map((r) => r.estado),
      REPORT_STATES.filter((s) => s !== 'BORRADOR'),
    ),
    emergencias: rows.filter((r) => r.emergencia).length,
    tiempoMedioAcuseS: mean(acks),
    tiempoMedioCierreMin: mean(closes),
    tiempoMedianaCierreMin: median(closes),
    cerrados: closes.length,
    precisionIA: aiAccuracy(rows),
    clasificadosPorReglas: porReglas,
    porcentajeReglas: percent(porReglas, rows.length),
    serieDiaria: [...perDay.entries()].map(([fecha, total]) => ({ fecha, total })),
  };
  return response;
}
