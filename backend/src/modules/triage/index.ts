/**
 * Interfaz pública del módulo de triage (BE6). BE7 la usa en `POST /reports/draft`:
 *
 *   const out = await triage(transcripcion, { zonaActual, zonasValidas, vocabularioArea }, { llm: app.llm });
 *   // out.resultado, out.modoConfirmacion, out.protocoloId, out.mensaje, out.telemetria
 */
export {
  MAX_LLM_RETRIES,
  triage,
  triageTimeoutMs,
  type ProtocolFinder,
  type SafetyAdjustment,
  type TriageContext,
  type TriageDeps,
  type TriageFailureReason,
  type TriageFailureStage,
  type TriageOutcome,
  type TriageProtocol,
  type TriageSource,
  type TriageTelemetry,
} from './triage';
export {
  RISK_LABELS,
  SAFETY_FIRST,
  SEVERITY_LABELS,
  buildMessageParts,
  joinMessage,
  type MessageParts,
} from './message';
export { normalizeLlmOutput, normalizeZone, applyConsistency } from './normalize';
export { TRIAGE_JSON_SCHEMA, buildSystemPrompt } from './prompt';
