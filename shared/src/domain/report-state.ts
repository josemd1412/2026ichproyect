import type { ReportState } from './enums.js';

/**
 * Máquina de estados del reporte (arquitectura §7):
 * `BORRADOR → ENVIADO → RECIBIDO → EN_ATENCION → CERRADO`, y `ANULADO` (deshacer, falsa alarma
 * o duplicado) desde cualquier estado distinto de `CERRADO`. `CERRADO` y `ANULADO` son finales.
 * Cada transición se registra en `REPORT_EVENT` (RNF-08).
 */
export const REPORT_TRANSITIONS: Readonly<Record<ReportState, readonly ReportState[]>> = {
  BORRADOR: ['ENVIADO', 'ANULADO'],
  ENVIADO: ['RECIBIDO', 'ANULADO'],
  RECIBIDO: ['EN_ATENCION', 'ANULADO'],
  EN_ATENCION: ['CERRADO', 'ANULADO'],
  CERRADO: [],
  ANULADO: [],
};

/** Estados finales: no admiten más transiciones. */
export const FINAL_REPORT_STATES: readonly ReportState[] = ['CERRADO', 'ANULADO'];

/** Indica si el reporte puede pasar de `from` a `to`. Una transición a sí mismo no es válida. */
export function canTransition(from: ReportState, to: ReportState): boolean {
  return REPORT_TRANSITIONS[from]?.includes(to) ?? false;
}

/** Ventana para deshacer un reporte enviado (RF-25): 10 s. */
export const UNDO_WINDOW_MS = 10_000;
