import type { Emotion, Profile } from '@safemine/shared';
import { useSessionStore } from '../../core/store';
import { clampRate } from '../../core/voice';
import type { SpeechOutput } from '../../core/voice';

/**
 * Adaptación emocional en el cliente (HU-12 criterios 1 y 4, RF-17; guía de voz §6).
 *
 * Si el perfil tiene `adaptarEmocion` y la emoción reciente es estrés o miedo, la voz baja 0.1×
 * durante un rato y luego vuelve a la velocidad del perfil. "Primero ponte a salvo" lo antepone
 * el servidor al mensaje del triage: aquí no se repite. Con la adaptación desactivada no se usa
 * ninguna emoción (HU-12, criterio 4).
 */

export const EMOTION_RATE_DROP = 0.1;
/** Cuánto dura la voz más lenta tras detectar estrés o miedo. */
export const EMOTION_PACING_MS = 5 * 60_000;
/** Una emoción declarada vale durante el turno (igual que en el backend). */
export const DECLARED_EMOTION_MS = 12 * 60 * 60_000;

const CALMING: readonly Emotion[] = ['estres', 'miedo'];

let restoreTimer: ReturnType<typeof setTimeout> | null = null;
let pacedOutput: SpeechOutput | null = null;

/** Emoción reciente: la inferida del último triage o, si no hay, la última declarada del perfil. */
export function recentEmotion(
  inferred: Emotion | null | undefined,
  profile: Pick<Profile, 'emociones'> | null,
  now: number = Date.now(),
): Emotion | null {
  if (inferred) return inferred;
  const last = profile?.emociones
    .filter((e) => now - Date.parse(e.en) <= DECLARED_EMOTION_MS)
    .sort((a, b) => Date.parse(b.en) - Date.parse(a.en))[0];
  return last?.emocion ?? null;
}

/** Vuelve a la velocidad del perfil. */
export function restoreSpeechPace(): void {
  if (restoreTimer) clearTimeout(restoreTimer);
  restoreTimer = null;
  const output = pacedOutput;
  pacedOutput = null;
  if (!output) return;
  const rate = useSessionStore.getState().profile?.ttsRate;
  if (rate !== undefined) output.setRate(rate);
}

/**
 * Aplica la adaptación tras un triage. Devuelve `true` si bajó la velocidad.
 */
export function adaptToEmotion(
  inferred: Emotion | null | undefined,
  output: SpeechOutput,
): boolean {
  const profile = useSessionStore.getState().profile;
  if (!profile?.adaptarEmocion) return false;
  const emotion = recentEmotion(inferred, profile);
  if (!emotion || !CALMING.includes(emotion)) return false;
  output.setRate(clampRate(profile.ttsRate - EMOTION_RATE_DROP));
  pacedOutput = output;
  if (restoreTimer) clearTimeout(restoreTimer);
  restoreTimer = setTimeout(restoreSpeechPace, EMOTION_PACING_MS);
  return true;
}
