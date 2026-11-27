import { TTS_RATE_MAX, TTS_RATE_MIN } from '@safemine/shared';
import { savePreferences, useSessionStore } from '../../core/store';
import { clampRate, RATE_STEP, usePushToTalk } from '../../core/voice';
import type { UsePushToTalk, UsePushToTalkOptions } from '../../core/voice';
import { getReportFlowDeps } from './reportFlow';
import { FASTER_MESSAGE, FASTEST_MESSAGE, SLOWER_MESSAGE, SLOWEST_MESSAGE } from './reportCopy';

/** *Push-to-talk* del reporte con el ASR, la retroalimentación y la telemetría del flujo. */
export function useReportTalk(options: UsePushToTalkOptions = {}): UsePushToTalk {
  const deps = getReportFlowDeps();
  return usePushToTalk({
    input: deps.input,
    output: deps.output(),
    feedback: deps.feedback,
    telemetry: deps.telemetry(),
    now: deps.now,
    ...options,
  });
}

/**
 * "Habla más lento" / "habla más rápido" (HU-24, criterio 3): cambia la velocidad un paso,
 * la guarda en el perfil con `savePreferences` y lo confirma por voz ya con la nueva velocidad.
 */
export async function changeSpeechRate(direction: 'lento' | 'rapido'): Promise<void> {
  const output = getReportFlowDeps().output();
  const current = useSessionStore.getState().profile?.ttsRate ?? output.rate;
  const next = clampRate(current + (direction === 'lento' ? -RATE_STEP : RATE_STEP));
  const atLimit =
    next === current || (direction === 'lento' ? current <= TTS_RATE_MIN : current >= TTS_RATE_MAX);
  if (atLimit) {
    void output.speak(direction === 'lento' ? SLOWEST_MESSAGE : FASTEST_MESSAGE);
    return;
  }
  // `savePreferences` aplica el cambio al instante; el guardado en el servidor puede tardar.
  const saving = savePreferences({ ttsRate: next });
  if (!useSessionStore.getState().profile) output.setRate(next);
  void output.speak(direction === 'lento' ? SLOWER_MESSAGE : FASTER_MESSAGE);
  try {
    await saving;
  } catch {
    // Queda aplicado en este equipo; se guardará en el próximo cambio.
  }
}
