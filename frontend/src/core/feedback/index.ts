import { playBeep } from './beep';
import type { BeepKind } from './beep';
import { vibrate } from './vibration';
import type { VibrationPattern } from './vibration';

export { playBeep, BEEP_TONES, resetAudioContextForTests } from './beep';
export type { BeepKind } from './beep';
export { vibrate, stopVibration, VIBRATION_PATTERNS } from './vibration';
export type { VibrationPattern } from './vibration';

/** Retroalimentación multimodal local (no depende de la red, ≤ 300 ms; RNF-05). */
export interface Feedback {
  vibrate(pattern: VibrationPattern): boolean;
  beep(kind: BeepKind): boolean;
}

export interface FeedbackOptions {
  /**
   * Modo silencio (RF-02): solo pantalla y vibración, sin sonidos.
   * Es una función para leer siempre la preferencia actual del perfil.
   */
  isSilent?: () => boolean;
  /** Volumen de los bips (0–1). */
  beepVolume?: () => number;
}

export function createFeedback(options: FeedbackOptions = {}): Feedback {
  return {
    vibrate: (pattern) => vibrate(pattern),
    beep: (kind) => {
      if (options.isSilent?.()) return false;
      return playBeep(kind, options.beepVolume?.() ?? 0.35);
    },
  };
}

/** Retroalimentación por defecto (con sonido). */
export const defaultFeedback: Feedback = createFeedback();
