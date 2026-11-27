/**
 * Servicio de telemetría conversacional (BE13; D14, HU-26, RNF-05, RNF-19, RNF-20).
 *
 * Privacidad (RNF-09, Ley 29733):
 * - Solo se guardan los campos de `TelemetryEventInput` (esquema estricto: un `userId`, `nombre`,
 *   `dni` o cualquier campo extra hace fallar la validación). No se guarda el usuario del JWT,
 *   la IP ni la transcripción.
 * - `werMuestra` (frase de auditoría y lo que reconoció el ASR) solo se usa para calcular el WER:
 *   los textos se descartan y nunca llegan a la base.
 * - Los eventos del servidor (triage) usan una sesión anónima **aleatoria por triage**
 *   (`servidor:<uuid>`). No se deriva del usuario (ni con hash ni con sal): no hay forma de
 *   recalcularla a partir de un id, y agrupa solo las filas de ese triage (llm, lógica, reintentos).
 */
import { TelemetryEventInput, type TriageResult } from '@safemine/shared';
import { randomUUID } from 'node:crypto';
import { getPrisma, type PrismaClient } from '../../db/client';
import type { TriageTelemetry } from '../triage';
import {
  SERVER_SESSION_PREFIX,
  STAGE_LLM_RETRY,
  STAGE_WER,
  summarizeTelemetry,
  type StoredTelemetryRow,
  type TelemetrySummary,
} from './summary';
import { wordErrorRate } from './wer';

/** Fila tal como se inserta en `TelemetryEvent` (sin columnas personales). */
interface TelemetryRowInput extends StoredTelemetryRow {
  en: Date;
}

export interface TelemetryServiceOptions {
  /** Cliente de Prisma (en tests, una base temporal). Por defecto, el compartido. */
  prisma?: PrismaClient;
}

/** Evento rechazado por las reglas de la auditoría (además de la validación del esquema). */
export class TelemetryValidationError extends Error {
  constructor(
    readonly indice: number,
    readonly userMessage: string,
  ) {
    super(userMessage);
    this.name = 'TelemetryValidationError';
  }
}

/** Reglas que el esquema no expresa: el WER solo viaja en eventos `asr` de sesiones de auditoría. */
export function checkAuditRules(event: TelemetryEventInput, indice = 0): void {
  const hasWer = event.wer !== undefined;
  const hasSample = event.werMuestra !== undefined;
  if (!hasWer && !hasSample) return;
  if (hasWer && hasSample) {
    throw new TelemetryValidationError(
      indice,
      `Evento ${indice}: envía "wer" o "werMuestra", no ambos.`,
    );
  }
  if (event.etapa !== 'asr' || event.grupoAuditoria === null) {
    throw new TelemetryValidationError(
      indice,
      `Evento ${indice}: el WER solo se acepta en eventos "asr" de una sesión de auditoría (con grupoAuditoria).`,
    );
  }
}

/** Convierte un evento validado en filas (la de la etapa y, si trae WER, la muestra de WER). */
function toRows(event: TelemetryEventInput): TelemetryRowInput[] {
  const base = {
    sesionAnonima: event.sesionAnonima,
    reportId: event.reportId,
    turno: event.turno,
    grupoAuditoria: event.grupoAuditoria,
    en: new Date(event.en),
  };
  const rows: TelemetryRowInput[] = [
    {
      ...base,
      etapa: event.etapa,
      fallo: event.fallo,
      latenciaMs: event.latenciaMs,
      confianza: event.confianza,
      bargeIn: event.bargeIn ?? null,
    },
  ];
  const wer =
    event.wer ??
    (event.werMuestra
      ? wordErrorRate(event.werMuestra.referencia, event.werMuestra.hipotesis)
      : undefined);
  if (wer !== undefined) {
    rows.push({
      ...base,
      etapa: STAGE_WER,
      fallo: false,
      latenciaMs: null,
      confianza: wer,
      bargeIn: null,
    });
  }
  return rows;
}

/** Inserta filas. Un `reportId` que no existe (p. ej., un borrador aún en la cola offline) queda en `null`. */
async function persist(rows: TelemetryRowInput[], prisma: PrismaClient): Promise<void> {
  if (rows.length === 0) return;
  const ids = [...new Set(rows.map((r) => r.reportId).filter((id): id is string => id !== null))];
  const known =
    ids.length === 0
      ? new Set<string>()
      : new Set(
          (await prisma.report.findMany({ where: { id: { in: ids } }, select: { id: true } })).map(
            (r) => r.id,
          ),
        );
  await prisma.telemetryEvent.createMany({
    data: rows.map((r) => ({
      sesionAnonima: r.sesionAnonima,
      reportId: r.reportId !== null && known.has(r.reportId) ? r.reportId : null,
      etapa: r.etapa,
      fallo: r.fallo,
      latenciaMs: r.latenciaMs,
      turno: r.turno,
      confianza: r.confianza,
      bargeIn: r.bargeIn,
      grupoAuditoria: r.grupoAuditoria,
      en: r.en,
    })),
  });
}

/**
 * Valida y guarda un lote de eventos del cliente. Es todo o nada: si un evento no cumple el
 * esquema estricto o las reglas de auditoría, no se guarda ninguno. Devuelve cuántos se aceptaron.
 */
export async function recordTelemetryBatch(
  events: readonly unknown[],
  options: TelemetryServiceOptions = {},
): Promise<number> {
  const rows: TelemetryRowInput[] = [];
  events.forEach((candidate, indice) => {
    const parsed = TelemetryEventInput.safeParse(candidate);
    if (!parsed.success) {
      throw new TelemetryValidationError(
        indice,
        `Evento ${indice}: no cumple el formato de telemetría (solo se aceptan campos anónimos).`,
      );
    }
    checkAuditRules(parsed.data, indice);
    rows.push(...toRows(parsed.data));
  });
  await persist(rows, options.prisma ?? getPrisma());
  return events.length;
}

/**
 * Registra un evento desde otro módulo del backend (interfaz pública). Se valida igual que los
 * del cliente: el esquema estricto impide pasar datos personales.
 */
export async function recordTelemetry(
  event: TelemetryEventInput,
  options: TelemetryServiceOptions = {},
): Promise<void> {
  await recordTelemetryBatch([event], options);
}

/** Datos del evento `creado` que usa la telemetría del servidor. */
export interface TriageTelemetryInput {
  reportId: string;
  /** Momento del evento (ISO 8601). */
  en: string;
  telemetria: TriageTelemetry;
  resultado: Pick<TriageResult, 'confianza'>;
}

/**
 * Registra la telemetría del triage (listener de `creado`):
 * - `llm`: latencia acumulada del LLM; `fallo` si el LLM falló y respondió el respaldo por reglas.
 *   La confianza es la del LLM (si respondieron las reglas, queda `null`).
 * - `logica`: el resto del triage (reglas, cruce de seguridad, protocolo); `fallo` si falló el protocolo.
 * - Una fila `llm_reintento` por cada reintento del LLM.
 */
export async function recordTriageTelemetry(
  input: TriageTelemetryInput,
  options: TelemetryServiceOptions = {},
): Promise<void> {
  const t = input.telemetria;
  const base = {
    sesionAnonima: `${SERVER_SESSION_PREFIX}${randomUUID()}`,
    reportId: input.reportId,
    turno: null,
    grupoAuditoria: null,
    bargeIn: null,
    en: new Date(input.en),
  };
  const llmFailed = t.fuente === 'reglas' || t.etapaFallo === 'llm';
  const rows: TelemetryRowInput[] = [
    {
      ...base,
      etapa: 'llm',
      fallo: llmFailed,
      latenciaMs: Math.max(0, Math.round(t.latenciaLlmMs)),
      confianza: t.fuente === 'llm' ? input.resultado.confianza : null,
    },
    {
      ...base,
      etapa: 'logica',
      fallo: t.etapaFallo === 'logica',
      latenciaMs: Math.max(0, Math.round(t.latenciaMs - t.latenciaLlmMs)),
      confianza: null,
    },
  ];
  for (let i = 0; i < t.reintentos; i++) {
    rows.push({ ...base, etapa: STAGE_LLM_RETRY, fallo: true, latenciaMs: null, confianza: null });
  }
  await persist(rows, options.prisma ?? getPrisma());
}

export interface SummaryPeriod {
  /** Fecha inicial inclusiva (`YYYY-MM-DD`, UTC). */
  from?: string;
  /** Fecha final inclusiva (`YYYY-MM-DD`, UTC). */
  to?: string;
}

/** Resumen del periodo (por defecto, todo). */
export async function getTelemetrySummary(
  period: SummaryPeriod = {},
  options: TelemetryServiceOptions = {},
): Promise<TelemetrySummary> {
  const prisma = options.prisma ?? getPrisma();
  const en: { gte?: Date; lt?: Date } = {};
  if (period.from) en.gte = new Date(`${period.from}T00:00:00.000Z`);
  if (period.to) {
    const end = new Date(`${period.to}T00:00:00.000Z`);
    end.setUTCDate(end.getUTCDate() + 1);
    en.lt = end;
  }
  const rows = await prisma.telemetryEvent.findMany({
    where: period.from || period.to ? { en } : {},
    select: {
      sesionAnonima: true,
      reportId: true,
      etapa: true,
      fallo: true,
      latenciaMs: true,
      turno: true,
      confianza: true,
      bargeIn: true,
      grupoAuditoria: true,
    },
  });
  return summarizeTelemetry(rows, { desde: period.from ?? null, hasta: period.to ?? null });
}
