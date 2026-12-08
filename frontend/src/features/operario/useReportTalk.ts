import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { TTS_RATE_MAX, TTS_RATE_MIN } from '@safemine/shared';
import type { HelpContext } from '../../content/microcopy/help';
import { savePreferences, useSessionStore } from '../../core/store';
import { clampRate, NO_SPEECH_MESSAGE, RATE_STEP, usePushToTalk } from '../../core/voice';
import type { PushToTalkResult, UsePushToTalk, UsePushToTalkOptions } from '../../core/voice';
import { helpPath } from './P08Help.paths';
import type { HelpLocationState } from './P08Help.paths';
import {
  detectsFrustration,
  isUnderstood,
  noteMiss,
  noteUnderstood,
  offerSupervisor,
} from './P08helpState';
import { getReportFlowDeps } from './reportFlow';
import {
  FASTER_MESSAGE,
  FASTEST_MESSAGE,
  SLOWER_MESSAGE,
  SLOWEST_MESSAGE,
  VOICE_OFF_MESSAGE,
} from './reportCopy';

export interface ReportTalkOptions extends UsePushToTalkOptions {
  /**
   * FE7 (HU-14, criterios 3 y 4): pantalla que cuenta los comandos no entendidos. Al 2.º fallo
   * seguido abre P08; si vuelve a fallar tras la ayuda o hay frustración, P08 ofrece avisar al
   * supervisor. Solo P02 y P04 lo activan.
   */
  helpContext?: HelpContext;
}

/** *Push-to-talk* del reporte con el ASR, la retroalimentación y la telemetría del flujo. */
export function useReportTalk({ helpContext, ...options }: ReportTalkOptions = {}): UsePushToTalk {
  const deps = getReportFlowDeps();
  const navigate = useNavigate();
  // Sin el permiso "usar mi voz" el micrófono no se abre (Ley 29733, P00).
  const voiceOff = useSessionStore((s) => s.profile?.consentimientos?.voz === false);

  function openHelp(state: HelpLocationState) {
    if (!helpContext) return;
    deps.output().cancel();
    navigate(helpPath(helpContext), { state });
  }

  /** Devuelve `true` si el fallo abrió P08 (y la pantalla ya no debe responder). */
  function miss(): boolean {
    const outcome = noteMiss();
    if (outcome === 'none') return false;
    openHelp(outcome === 'open-help' ? { auto: true } : { offer: true });
    return true;
  }

  function onResult(result: PushToTalkResult) {
    if (helpContext && result.comando.intencion !== 'emergencia') {
      if (detectsFrustration(result.texto)) {
        offerSupervisor();
        openHelp({ offer: true });
        return;
      }
      if (!isUnderstood(helpContext, result.comando)) {
        if (miss()) return;
      } else {
        noteUnderstood();
      }
    }
    options.onResult?.(result);
  }

  const ptt = usePushToTalk({
    input: deps.input,
    output: deps.output(),
    feedback: deps.feedback,
    telemetry: deps.telemetry(),
    now: deps.now,
    ...options,
    disabled: voiceOff || options.disabled,
    onResult,
  });

  // "Se cortó un poco. ¿Lo dices otra vez?": el ASR no devolvió texto, también es un fallo.
  const noSpeech = ptt.message === NO_SPEECH_MESSAGE;
  useEffect(() => {
    if (helpContext && noSpeech) miss();
    // `miss` cambia en cada render; solo importa cada vez que aparece el aviso.
  }, [helpContext, noSpeech]);

  if (!voiceOff) return ptt;
  const explain = () => void deps.output().speak(VOICE_OFF_MESSAGE);
  return { ...ptt, press: explain, bind: { ...ptt.bind, onClick: explain } };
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
