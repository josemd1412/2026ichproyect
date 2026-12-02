import type { ReportState, RiskType } from '@safemine/shared';
import { RISK_LABELS, EMERGENCY_SENT_MESSAGE } from './reportCopy';

/**
 * Textos de la emergencia (P06), el deshacer (P05) y "Mis reportes" (P07). Guía de voz §4 y §7:
 * frases cortas, calmadas, en tuteo y sin culpas (RNF-10).
 */

/** Tiempo que hay que mantener presionado "EMERGENCIA" (HU-07, criterios 1 y 2). */
export const EMERGENCY_HOLD_MS = 2000;
export const EMERGENCY_HOLD_LABEL = 'Emergencia';
export const EMERGENCY_HOLD_HINT = 'Mantén presionado 2 segundos para enviar la alerta.';
export const EMERGENCY_HOLD_RELEASED = 'No se envió. Mantén 2 segundos para enviar la alerta.';

/** Se ve en mayúsculas por CSS; el texto va en minúsculas para lectores de pantalla (RNF-10). */
export const EMERGENCY_HEADING = 'Ayuda en camino';
export const EMERGENCY_SENDING = 'Enviando la alerta…';
export const EMERGENCY_SELF_PROTECTION = EMERGENCY_SENT_MESSAGE;
export const EMERGENCY_OFFLINE_HEADING = 'Sin señal';
export const EMERGENCY_OFFLINE = 'Busca a tu supervisor o usa la radio.';
export const EMERGENCY_RETRYING = 'Sigo intentando enviar la alerta.';
export const EMERGENCY_WAITING_ACK = 'Esperando que la reciban…';
export const EMERGENCY_DETAILS_HINT = 'Si puedes, toca el micrófono y cuenta qué pasa.';
export const EMERGENCY_DETAILS_ADDED = 'Gracias, lo agregué a la alerta.';
export const EMERGENCY_ALREADY_SENT = 'La alerta ya está enviada. Ayuda en camino.';
export const EMERGENCY_CANCEL_HINT = 'Si fue una falsa alarma, toca el botón "Fue falsa alarma".';
export const EMERGENCY_HELP =
  'Ponte a salvo. Puedes contar qué pasa, o tocar "Fue falsa alarma" si te equivocaste.';
export const FALSE_ALARM_LABEL = 'Fue falsa alarma';
export const FALSE_ALARM_CONFIRM = 'Sí, fue falsa alarma';
export const FALSE_ALARM_KEEP = 'No, sigo en peligro';
export const FALSE_ALARM_QUESTION = '¿Seguro que fue una falsa alarma?';
export const FALSE_ALARM_DONE = 'Listo, la marqué como falsa alarma. Tu supervisor lo verá.';
export const BACK_HOME_LABEL = 'Volver al inicio';

/** "Lucía y la brigada recibieron la alerta." (informe §10.3, Flujo 2 paso 4). */
export function emergencyAckMessage(supervisor: string | null): string {
  return `${supervisor ?? 'Tu supervisor'} y la brigada recibieron la alerta.`;
}

// ── Deshacer (P05, HU-08) ──────────────────────────────────────────────────

export const UNDO_DONE = 'Listo, anulé el reporte.';
export const UNDO_NOTICE = 'Reporte anulado';
export const UNDO_NOTHING = 'Ya no hay nada que deshacer.';

// ── Mis reportes (P07, HU-09) ──────────────────────────────────────────────

export const MY_REPORTS_TITLE = 'Mis reportes';
export const MY_REPORTS_EMPTY = 'Aún no tienes reportes enviados.';
export const MY_REPORTS_LOADING = 'Cargando tus reportes…';
export const LAST_STATUS_LABEL = '¿Qué pasó con mi reporte?';

/** Estados que ve el operario en P07 (el borrador no aparece). */
export type VisibleReportState = Exclude<ReportState, 'BORRADOR'>;

/** Texto + ícono del estado: el color nunca es el único canal (RNF-02). */
export const STATE_BADGES: Readonly<Record<VisibleReportState, { label: string; icon: string }>> = {
  ENVIADO: { label: 'Enviado', icon: '➤' },
  RECIBIDO: { label: 'Recibido', icon: '✓' },
  EN_ATENCION: { label: 'En atención', icon: '⚒' },
  CERRADO: { label: 'Cerrado', icon: '■' },
  ANULADO: { label: 'Anulado', icon: '⊘' },
};

/** "derrame", "caída de objetos" (minúscula inicial, para la mitad de una frase). */
export function typeInSentence(tipo: RiskType): string {
  const label = RISK_LABELS[tipo];
  return label.charAt(0).toLowerCase() + label.slice(1);
}

/**
 * Acuse que se dice al llegar un cambio de estado (HU-09, criterio 1):
 * "{Supervisor} recibió / asignó / cerró tu reporte de {tipo}". `null` si no se anuncia.
 */
export function ackMessage(
  estado: ReportState,
  tipo: RiskType,
  supervisor: string | null,
): string | null {
  const quien = supervisor ?? 'Tu supervisor';
  const de = typeInSentence(tipo);
  switch (estado) {
    case 'RECIBIDO':
      return `${quien} recibió tu reporte de ${de}.`;
    case 'EN_ATENCION':
      return `${quien} asignó tu reporte de ${de}. Ya están en eso.`;
    case 'CERRADO':
      return `${quien} cerró tu reporte de ${de}.`;
    default:
      return null;
  }
}

/** Estado del último reporte, para "¿qué pasó con mi reporte?" (HU-09, criterio 2). */
export function statusMessage(
  estado: VisibleReportState,
  tipo: RiskType,
  supervisor: string | null,
): string {
  const quien = supervisor ?? 'Tu supervisor';
  const de = typeInSentence(tipo);
  switch (estado) {
    case 'ENVIADO':
      return `Tu reporte de ${de} está enviado. ${quien} aún no lo abre.`;
    case 'ANULADO':
      return `Tu reporte de ${de} fue anulado.`;
    default:
      return ackMessage(estado, tipo, supervisor) ?? `Tu reporte de ${de} está enviado.`;
  }
}
