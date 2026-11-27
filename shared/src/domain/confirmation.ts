import type { ConfirmationMode, Severity } from './enums.js';

/** Por debajo de esta confianza el asistente pide una aclaración (P04b). */
export const CLARIFICATION_THRESHOLD = 0.6;
/** Desde esta confianza un reporte verde usa confirmación implícita con deshacer. */
export const IMPLICIT_THRESHOLD = 0.8;

export interface ConfirmationOptions {
  /** Emergencia: se envía sin confirmación (RF-10). */
  esEmergencia?: boolean;
  /** Campos que faltan según el triage; si hay alguno, se pide aclaración. */
  faltantes?: readonly string[];
}

/**
 * Decide el modo de confirmación según el riesgo (guía de voz §4, arquitectura §5, RF-08):
 * - Emergencia → `ninguna` (se envía al instante; luego se puede marcar "falsa alarma").
 * - Confianza < 0.6 o con campos faltantes → `aclaracion`.
 * - Verde con confianza ≥ 0.8 → `implicita` (con deshacer de 10 s).
 * - Resto (verde < 0.8, ámbar, rojo) → `explicita`.
 * Una confianza no numérica (NaN) se trata como baja.
 */
export function confirmationMode(
  severidad: Severity,
  confianza: number,
  opciones: ConfirmationOptions = {},
): ConfirmationMode {
  if (opciones.esEmergencia) return 'ninguna';
  const faltan = (opciones.faltantes?.length ?? 0) > 0;
  if (!(confianza >= CLARIFICATION_THRESHOLD) || faltan) return 'aclaracion';
  if (severidad === 'verde' && confianza >= IMPLICIT_THRESHOLD) return 'implicita';
  return 'explicita';
}

/** Atajo para aplicar `confirmationMode` directamente a un resultado del triage. */
export function confirmationModeFor(triage: {
  severidad: Severity;
  confianza: number;
  esEmergencia: boolean;
  faltantes: readonly string[];
}): ConfirmationMode {
  return confirmationMode(triage.severidad, triage.confianza, {
    esEmergencia: triage.esEmergencia,
    faltantes: triage.faltantes,
  });
}
