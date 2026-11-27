/**
 * Cálculo del resumen de telemetría (D14, HU-26 criterios 2 y 3, RNF-05, RNF-19, RNF-20).
 * Funciones puras sobre las filas guardadas: no tocan la base, así se prueban con datos conocidos.
 *
 * Codificación en la tabla `TelemetryEvent` (sin columnas nuevas en `schema.prisma`):
 * - Filas de etapa (`asr`, `llm`, `logica`): un evento por etapa con latencia, fallo y confianza.
 *   Las filas con `bargeIn = true` son interrupciones (RF-28): cuentan en `bargeIns`, pero no en
 *   fallos ni latencias (su latencia es el tiempo de corte del TTS, no de la etapa).
 * - Filas del servidor (triage): `sesionAnonima` empieza con `servidor:` y `turno` es `null`.
 *   La fila `llm` con `fallo = true` significa que el LLM falló y respondió el respaldo por reglas.
 * - `asr_wer`: una muestra de WER de la auditoría de equidad; el valor va en `confianza`.
 * - `llm_reintento`: un reintento del LLM (salida que no cumplió el esquema) dentro del triage.
 */
import { TELEMETRY_STAGES, TelemetrySummaryResponse, type TelemetryStage } from '@safemine/shared';
import { z } from 'zod';

/** Prefijo de `sesionAnonima` en los eventos que registra el servidor. */
export const SERVER_SESSION_PREFIX = 'servidor:';
/** Etapa interna: muestra de WER (valor en `confianza`). */
export const STAGE_WER = 'asr_wer';
/** Etapa interna: un reintento del LLM. */
export const STAGE_LLM_RETRY = 'llm_reintento';
/** Diferencia máxima de WER entre grupos, en puntos porcentuales (RNF-20). */
export const WER_GAP_THRESHOLD_PP = 5;

/** Campos de una fila guardada que usa el resumen. */
export interface StoredTelemetryRow {
  sesionAnonima: string;
  reportId: string | null;
  etapa: string;
  fallo: boolean;
  latenciaMs: number | null;
  turno: number | null;
  confianza: number | null;
  bargeIn: boolean | null;
  grupoAuditoria: string | null;
}

/**
 * Respuesta del resumen. Es la del contrato (`TelemetrySummaryResponse`) más campos adicionales:
 * un cliente que solo conoce el contrato la sigue leyendo sin cambios.
 */
export const TelemetrySummary = TelemetrySummaryResponse.extend({
  desde: z.string().nullable(),
  hasta: z.string().nullable(),
  latenciaP50Ms: z.array(
    z.object({ etapa: z.enum(TELEMETRY_STAGES), p50: z.number().min(0).nullable() }),
  ),
  /** % de triages del servidor resueltos por el respaldo de reglas (el LLM falló o no respondió). */
  respaldoReglasPct: z.number().min(0).max(100).nullable(),
  /** Reintentos del LLM registrados por el triage. */
  reintentosLlm: z.number().int().min(0),
  /** Comparación de WER entre grupos (HU-26, criterio 3). */
  equidadWer: z.object({
    brechaPp: z.number().min(0).nullable(),
    umbralPp: z.number(),
    cumple: z.boolean().nullable(),
    problema: z.string().nullable(),
  }),
});
export type TelemetrySummary = z.infer<typeof TelemetrySummary>;

const round = (value: number, digits: number) => {
  const f = 10 ** digits;
  return Math.round(value * f) / f;
};

/** Percentil por el método del rango más cercano (*nearest rank*). `null` si no hay datos. */
export function percentile(values: readonly number[], p: number): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.ceil((p / 100) * sorted.length);
  return sorted[Math.min(sorted.length, Math.max(1, rank)) - 1]!;
}

const isStage = (etapa: string): etapa is TelemetryStage =>
  (TELEMETRY_STAGES as readonly string[]).includes(etapa);

/** Arma el resumen a partir de las filas del periodo. */
export function summarizeTelemetry(
  rows: readonly StoredTelemetryRow[],
  period: { desde: string | null; hasta: string | null } = { desde: null, hasta: null },
): TelemetrySummary {
  const stageRows = rows.filter((r) => isStage(r.etapa));
  const measured = stageRows.filter((r) => r.bargeIn !== true);

  const byStage = (etapa: TelemetryStage) => measured.filter((r) => r.etapa === etapa);
  const latencies = (etapa: TelemetryStage) =>
    byStage(etapa)
      .map((r) => r.latenciaMs)
      .filter((v): v is number => v !== null);

  // Diálogos: eventos del cliente (tienen turno), agrupados por sesión anónima y reporte.
  const dialogs = new Map<string, Set<number>>();
  for (const r of stageRows) {
    if (r.turno === null || r.sesionAnonima.startsWith(SERVER_SESSION_PREFIX)) continue;
    const key = `${r.sesionAnonima}\u0001${r.reportId ?? ''}`;
    const turns = dialogs.get(key) ?? new Set<number>();
    turns.add(r.turno);
    dialogs.set(key, turns);
  }
  const turnCounts = [...dialogs.values()].map((s) => s.size);

  const serverLlm = measured.filter(
    (r) => r.etapa === 'llm' && r.sesionAnonima.startsWith(SERVER_SESSION_PREFIX),
  );

  // WER por grupo de auditoría (RNF-20).
  const werGroups = new Map<string, number[]>();
  for (const r of rows) {
    if (r.etapa !== STAGE_WER || r.grupoAuditoria === null || r.confianza === null) continue;
    const list = werGroups.get(r.grupoAuditoria) ?? [];
    list.push(r.confianza);
    werGroups.set(r.grupoAuditoria, list);
  }
  const werPorGrupo = [...werGroups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([grupo, values]) => ({
      grupo,
      wer: round(values.reduce((s, v) => s + v, 0) / values.length, 4),
      muestras: values.length,
    }));

  let equidadWer: TelemetrySummary['equidadWer'] = {
    brechaPp: null,
    umbralPp: WER_GAP_THRESHOLD_PP,
    cumple: null,
    problema: null,
  };
  if (werPorGrupo.length >= 2) {
    const max = werPorGrupo.reduce((a, b) => (b.wer > a.wer ? b : a));
    const min = werPorGrupo.reduce((a, b) => (b.wer < a.wer ? b : a));
    const brechaPp = round((max.wer - min.wer) * 100, 2);
    const cumple = brechaPp <= WER_GAP_THRESHOLD_PP;
    equidadWer = {
      brechaPp,
      umbralPp: WER_GAP_THRESHOLD_PP,
      cumple,
      problema: cumple
        ? null
        : `El WER del grupo "${max.grupo}" supera al de "${min.grupo}" en ${brechaPp} puntos ` +
          `porcentuales (máximo ${WER_GAP_THRESHOLD_PP}). Registrar como problema a corregir (RNF-20).`,
    };
  }

  return {
    desde: period.desde,
    hasta: period.hasta,
    totalEventos: stageRows.length,
    totalDialogos: dialogs.size,
    fallosPorEtapa: TELEMETRY_STAGES.map((etapa) => ({
      etapa,
      fallos: byStage(etapa).filter((r) => r.fallo).length,
      total: byStage(etapa).length,
    })),
    turnosPromedioPorDialogo:
      turnCounts.length === 0
        ? null
        : round(turnCounts.reduce((s, n) => s + n, 0) / turnCounts.length, 2),
    latenciaP50Ms: TELEMETRY_STAGES.map((etapa) => ({
      etapa,
      p50: percentile(latencies(etapa), 50),
    })),
    latenciaP90Ms: TELEMETRY_STAGES.map((etapa) => ({
      etapa,
      p90: percentile(latencies(etapa), 90),
    })),
    respaldoReglasPct:
      serverLlm.length === 0
        ? null
        : round((serverLlm.filter((r) => r.fallo).length / serverLlm.length) * 100, 1),
    reintentosLlm: rows.filter((r) => r.etapa === STAGE_LLM_RETRY).length,
    werPorGrupo,
    equidadWer,
    bargeIns: stageRows.filter((r) => r.bargeIn === true).length,
  };
}
