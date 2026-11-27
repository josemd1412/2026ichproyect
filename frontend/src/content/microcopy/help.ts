import type { RiskType } from '@safemine/shared';

/**
 * Textos de P08 – Ayuda contextual (HU-14, RF-19, CU-06; informe §10.3 Flujo 4).
 *
 * Revelación progresiva (guía de voz §5): la ayuda lee solo 3 ejemplos para la pantalla desde la
 * que se llegó, no la lista completa. El asistente se identifica como IA (guía de voz §9).
 */

/** Pantallas desde las que se puede pedir ayuda (las que cuentan fallos son P02 y P04). */
export type HelpContext = 'P02' | 'P04' | 'P05' | 'P07';

export const HELP_CONTEXTS: readonly HelpContext[] = ['P02', 'P04', 'P05', 'P07'];

/** 3 ejemplos de comandos válidos por pantalla (HU-14, criterio 1). */
export const HELP_EXAMPLES: Readonly<Record<HelpContext, readonly [string, string, string]>> = {
  // Flujo 4, paso 1: "reporto derrame en zona 3", "emergencia", "qué pasó con mi reporte".
  P02: ['Reporto derrame en zona 3', 'Emergencia', 'Qué pasó con mi reporte'],
  P04: ['Sí, envíalo', 'Corregir, la zona es 4', 'Cancelar'],
  P05: ['Cancelar, para deshacer', 'Emergencia', 'Qué pasó con mi reporte'],
  P07: ['Qué pasó con mi reporte', 'Habla más lento', 'Emergencia'],
};

export const HELP_TITLE = 'Ayuda';
/** Transparencia (guía de voz §3.3 y §9): se identifica como asistente de IA. */
export const HELP_AI_DISCLOSURE = 'Soy Safe, tu asistente de IA.';
export const HELP_EXAMPLES_LEAD = 'Puedes decir:';
export const HELP_CARDS_LEAD = 'O toca el tipo de riesgo:';
export const HELP_BACK_LABEL = 'Volver';
export const HELP_ASK_SUPERVISOR_LABEL = 'Avisar a mi supervisor';
export const HELP_OFFER_YES_LABEL = 'Sí, avísale';
export const HELP_OFFER_NO_LABEL = 'No, gracias';
export const HELP_SENDING_LABEL = 'Avisando…';
export const HELP_TALK_HINT = 'Mantén el botón y cuéntame el riesgo.';
export const HELP_WAIT_REPORT = 'Primero terminemos este reporte.';

/** Frase hablada de la ayuda: "Puedes decir: "…". O "…". O "…"." (oraciones cortas). */
export function helpSpeech(context: HelpContext): string {
  const [a, b, c] = HELP_EXAMPLES[context];
  const quote = (text: string) => `"${text.charAt(0).toLowerCase()}${text.slice(1)}"`;
  return `${HELP_EXAMPLES_LEAD} ${quote(a)}. O ${quote(b)}. O ${quote(c)}.`;
}

/** Tarjeta de riesgo de P08 (modo tarjetas, alternativa táctil sin voz). */
export interface RiskCard {
  /** `null`: la tarjeta "Hablar" (vuelve al botón de voz). */
  tipo: RiskType | null;
  label: string;
  /** Texto con el que se inicia el reporte (CU-06 4a: CU-02 desde el paso 6 con el tipo). */
  seed: string | null;
  icon: 'derrame' | 'fuego' | 'derrumbe' | 'electrico' | 'acto' | 'hablar';
}

/** Las 6 tarjetas de HU-14 (criterio 2) en el orden del informe §10.1. */
export const RISK_CARDS: readonly RiskCard[] = [
  { tipo: 'derrame', label: 'Derrame', seed: 'Reporto un derrame', icon: 'derrame' },
  { tipo: 'incendio', label: 'Fuego', seed: 'Reporto fuego', icon: 'fuego' },
  { tipo: 'derrumbe', label: 'Derrumbe', seed: 'Reporto un derrumbe', icon: 'derrumbe' },
  {
    tipo: 'electrico',
    label: 'Eléctrico',
    seed: 'Reporto un riesgo eléctrico',
    icon: 'electrico',
  },
  {
    tipo: 'acto_inseguro',
    label: 'Acto inseguro',
    seed: 'Reporto un acto inseguro',
    icon: 'acto',
  },
  { tipo: null, label: 'Hablar', seed: null, icon: 'hablar' },
];

/** Mensaje que acompaña el aviso al supervisor (`POST /api/rooms/me/help`). */
export const HELP_REQUEST_NOTE = 'Pide apoyo para usar la app.';
