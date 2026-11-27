/**
 * Interfaz pública del módulo de telemetría (BE13; D14, HU-26, RNF-19, RNF-20):
 *
 *   // Registrar un evento anónimo desde otro módulo (se valida con el esquema estricto):
 *   await recordTelemetry({ sesionAnonima, reportId, etapa: 'logica', fallo: false, latenciaMs: 12,
 *     turno: 1, confianza: null, grupoAuditoria: null, en: new Date().toISOString() });
 *
 * La telemetría del triage se registra sola: `routes.ts` se suscribe al evento `creado` de reportes.
 */
export {
  TelemetryValidationError,
  checkAuditRules,
  getTelemetrySummary,
  recordTelemetry,
  recordTelemetryBatch,
  recordTriageTelemetry,
  type SummaryPeriod,
  type TelemetryServiceOptions,
  type TriageTelemetryInput,
} from './service';
export {
  SERVER_SESSION_PREFIX,
  STAGE_LLM_RETRY,
  STAGE_WER,
  TelemetrySummary,
  WER_GAP_THRESHOLD_PP,
  percentile,
  summarizeTelemetry,
  type StoredTelemetryRow,
} from './summary';
export { normalizeWords, wordEditDistance, wordErrorRate } from './wer';
export {
  TELEMETRY_BODY_LIMIT,
  TELEMETRY_RATE_LIMIT,
  TelemetryBody,
  type TelemetryRoutesOptions,
} from './routes';
