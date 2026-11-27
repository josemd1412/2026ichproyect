import { create } from 'zustand';
import type { ParsedCommand } from '../../core/voice';
import { parseCommand } from '../../core/voice';
import { api } from '../../core/api';
import { pickPhrase } from '../../content/microcopy/catalog';
import { HELP_REQUEST_NOTE } from '../../content/microcopy/help';
import type { HelpContext } from '../../content/microcopy/help';
import { supervisorName } from './zoneCatalog';

/**
 * Frustración y derivación a una persona (guía de voz §6; HU-14 criterios 3 y 4; RF-19; CU-06 1a y
 * 4b). "Nunca se deja al operario en un bucle":
 *
 * 1. Un comando no entendido en P02 o P04 suma un fallo; uno entendido reinicia la cuenta.
 * 2. Al 2.º fallo seguido se abre P08 automáticamente ("Te muestro unas opciones.").
 * 3. Si vuelve a fallar después de la ayuda, o se detecta frustración, P08 pregunta
 *    "¿Quieres que avise a tu supervisor?" y, si acepta, llama a `POST /api/rooms/me/help`.
 */

/** Fallos seguidos que abren la ayuda (HU-14, criterio 3). */
export const MISSES_BEFORE_HELP = 2;

export interface HelpFlowState {
  /** Comandos no entendidos seguidos. */
  misses: number;
  /** Ya se mostró la ayuda en esta racha de fallos. */
  helped: boolean;
  /** P08 está preguntando "¿Quieres que avise a tu supervisor?". */
  offer: boolean;
  /** Aviso al supervisor en curso. */
  sending: boolean;
}

const INITIAL: HelpFlowState = { misses: 0, helped: false, offer: false, sending: false };

export const useHelpFlow = create<HelpFlowState>()(() => ({ ...INITIAL }));

/** Qué hacer tras un fallo. */
export type MissOutcome = 'none' | 'open-help' | 'offer-supervisor';

/** Un comando se entendió: se reinicia la racha de fallos. */
export function noteUnderstood(): void {
  const s = useHelpFlow.getState();
  if (s.misses !== 0 || s.helped) useHelpFlow.setState({ misses: 0, helped: false });
}

/** Un comando no se entendió. Devuelve si hay que abrir la ayuda u ofrecer al supervisor. */
export function noteMiss(): MissOutcome {
  const s = useHelpFlow.getState();
  if (s.helped) {
    useHelpFlow.setState({ misses: 0, offer: true });
    return 'offer-supervisor';
  }
  const misses = s.misses + 1;
  if (misses >= MISSES_BEFORE_HELP) {
    useHelpFlow.setState({ misses: 0, helped: true });
    return 'open-help';
  }
  useHelpFlow.setState({ misses });
  return 'none';
}

/** P08 se mostró (por voz, por el botón "?" o automáticamente). */
export function markHelpShown(): void {
  if (!useHelpFlow.getState().helped) useHelpFlow.setState({ helped: true, misses: 0 });
}

/** Ofrecer la derivación (frustración detectada). */
export function offerSupervisor(): void {
  useHelpFlow.setState({ offer: true, misses: 0 });
}

export function dismissOffer(): void {
  useHelpFlow.setState({ offer: false });
}

/**
 * Avisa al supervisor de la sala (`POST /api/rooms/me/help`) y devuelve la frase para decir:
 * "Listo, le avisé a {supervisor}." o, si no se pudo, una alternativa sin culpa (usar la radio).
 */
export async function requestSupervisorHelp(): Promise<{ ok: boolean; mensaje: string }> {
  if (useHelpFlow.getState().sending) return { ok: false, mensaje: '' };
  useHelpFlow.setState({ sending: true });
  try {
    await api.call('helpRequest', { body: { mensaje: HELP_REQUEST_NOTE } });
    useHelpFlow.setState({ ...INITIAL });
    const supervisor = supervisorName() ?? 'tu supervisor';
    return { ok: true, mensaje: pickPhrase('derivacionHecha', { supervisor }) };
  } catch {
    useHelpFlow.setState({ sending: false });
    return { ok: false, mensaje: pickPhrase('derivacionFallida') };
  }
}

/** Tests y cierre de sesión. */
export function resetHelpFlow(): void {
  useHelpFlow.setState({ ...INITIAL });
}

// ── Clasificación de comandos ─────────────────────────────────────────────

/** Expresiones de frustración (guía de voz §6). Se buscan en la transcripción sin tildes. */
const FRUSTRATION = [
  /\bno (me )?(entiendes|entiende|entendiste|escuchas)\b/,
  /\bno (funciona|sirve|anda)\b/,
  /\bya te (dije|lo dije)\b/,
  /\b(otra vez|de nuevo) (lo mismo|no)\b/,
  /\bque dificil\b/,
  /\bno puedo con esto\b/,
  /\b(maldita|carajo|demonios)\b/,
];

function fold(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[¿?¡!.,;:…"']/g, ' ');
}

/** ¿La transcripción expresa frustración con el asistente? */
export function detectsFrustration(texto: string): boolean {
  const text = fold(texto);
  return FRUSTRATION.some((pattern) => pattern.test(text));
}

/**
 * ¿El comando tiene sentido en la pantalla? En P02 (sin reporte en curso) "sí", "corregir" o
 * "cancelar" no aplican; en P04 un texto libre que no es una corrección no se entiende.
 */
export function isUnderstood(context: HelpContext, comando: ParsedCommand): boolean {
  if (comando.intencion === 'repetir') return false;
  if (context === 'P02') {
    switch (comando.intencion) {
      case 'texto_libre':
        return comando.texto.trim().length > 0;
      case 'emergencia':
      case 'ayuda':
      case 'estado_reporte':
      case 'habla_mas_lento':
      case 'habla_mas_rapido':
        return true;
      default:
        return false;
    }
  }
  if (context === 'P04' && comando.intencion === 'texto_libre') {
    const asCorrection = parseCommand(`corregir ${comando.texto}`);
    return asCorrection.intencion === 'corregir' && asCorrection.campo !== null;
  }
  return true;
}
