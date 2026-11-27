import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent } from 'react';
import { defaultFeedback } from '../feedback';
import type { Feedback } from '../feedback';
import { getTelemetry } from '../telemetry';
import type { TelemetryClient } from '../telemetry';
import { parseCommand } from './CommandParser';
import type { ParsedCommand } from './CommandParser';
import { createSpeechInput } from './createSpeechInput';
import { getSpeechOutput } from './SpeechOutput';
import type { SpeechOutput } from './SpeechOutput';
import { SpeechInputError } from './types';
import type { SpeechInput, SpeechResult } from './types';

/** Mensaje de HU-02 (criterio 4) cuando se suelta el botón antes de 1 s. */
export const TOO_SHORT_MESSAGE = 'Mantén presionado mientras hablas';
/** Mensaje cuando no se reconoció voz (guía de voz §7, "No entendió"). */
export const NO_SPEECH_MESSAGE = 'Se cortó un poco. ¿Lo dices otra vez?';
/** Duración mínima de la captura (HU-02, criterios 3 y 4). */
export const MIN_CAPTURE_MS = 1000;

/** Teclas físicas de volumen (solo algunos navegadores las entregan a la página). */
export const VOLUME_KEYS = new Set(['AudioVolumeUp', 'AudioVolumeDown', 'VolumeUp', 'VolumeDown']);
const ACTIVATION_KEYS = new Set([' ', 'Spacebar', 'Enter']);

export type PushToTalkState = 'inactivo' | 'escuchando' | 'procesando';

export interface PushToTalkResult extends SpeechResult {
  /** Intención determinista (o `texto_libre`) calculada sin red. */
  comando: ParsedCommand;
  /** Milisegundos que se mantuvo presionado. */
  duracionMs: number;
  /** Número de turno de diálogo (para la telemetría). */
  turno: number;
}

export interface UsePushToTalkOptions {
  /** Motor de ASR. Si se omite, se crea con `createSpeechInput()` al primer uso. */
  input?: SpeechInput | null;
  /** TTS compartido (para el *barge-in*). Por defecto, `getSpeechOutput()`. */
  output?: SpeechOutput | null;
  feedback?: Feedback;
  telemetry?: TelemetryClient;
  minDurationMs?: number;
  /** Escuchar las teclas de volumen del dispositivo (RF-03). Por defecto `true`. */
  volumeKeys?: boolean;
  disabled?: boolean;
  now?: () => number;
  /**
   * Se llama al soltar con ≥ 1 s de audio, antes de esperar al ASR. Es el momento de mostrar
   * "Procesando…" y, si corresponde, reproducir el *backchannel* (≤ 700 ms, RNF-05).
   */
  onRelease?: () => void;
  onPartial?: (texto: string) => void;
  onResult?: (result: PushToTalkResult) => void;
  /** Captura descartada por ser < 1 s (no se crea ningún reporte). */
  onTooShort?: () => void;
  onError?: (error: SpeechInputError) => void;
  /** Se canceló el TTS al presionar (*barge-in*, RF-28). */
  onBargeIn?: () => void;
}

export interface PushToTalkBindings {
  onPointerDown: (event: ReactPointerEvent<HTMLElement>) => void;
  onPointerUp: (event: ReactPointerEvent<HTMLElement>) => void;
  onPointerCancel: (event: ReactPointerEvent<HTMLElement>) => void;
  onKeyDown: (event: ReactKeyboardEvent<HTMLElement>) => void;
  onKeyUp: (event: ReactKeyboardEvent<HTMLElement>) => void;
  onContextMenu: (event: { preventDefault(): void }) => void;
}

export interface UsePushToTalk {
  state: PushToTalkState;
  /** Transcripción parcial en vivo. */
  partial: string;
  /** Mensaje para mostrar en pantalla (y que se dice por voz), o `null`. */
  message: string | null;
  press: () => void;
  release: () => void;
  /** Props para el botón: `<button {...bind}>`. */
  bind: PushToTalkBindings;
}

/**
 * *Push-to-talk* (RF-03, HU-02): mantener presionado para hablar, con toque largo, mouse,
 * teclado (espacio/Enter) o las teclas de volumen donde el navegador las entregue.
 *
 * - Al presionar: si el asistente está hablando lo corta (*barge-in*); bip de apertura y
 *   vibración corta antes de abrir el micrófono (≤ 300 ms, no depende de la red).
 * - Al soltar: bip de cierre. Si duró < 1 s se descarta con "Mantén presionado mientras hablas".
 */
export function usePushToTalk(options: UsePushToTalkOptions = {}): UsePushToTalk {
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const [state, setState] = useState<PushToTalkState>('inactivo');
  const [partial, setPartial] = useState('');
  const [message, setMessage] = useState<string | null>(null);

  const stateRef = useRef<PushToTalkState>('inactivo');
  const pressedAtRef = useRef(0);
  const turnRef = useRef(0);
  const sessionRef = useRef(0);
  const lazyInputRef = useRef<SpeechInput | null | undefined>(undefined);
  const mountedRef = useRef(true);

  const updateState = useCallback((next: PushToTalkState) => {
    stateRef.current = next;
    if (mountedRef.current) setState(next);
  }, []);

  const deps = useCallback(() => {
    const o = optionsRef.current;
    let input = o.input;
    if (input === undefined) {
      if (lazyInputRef.current === undefined) lazyInputRef.current = createSpeechInput();
      input = lazyInputRef.current;
    }
    return {
      input,
      output: o.output === undefined ? getSpeechOutput() : o.output,
      feedback: o.feedback ?? defaultFeedback,
      telemetry: o.telemetry ?? getTelemetry(),
      now: o.now ?? (() => performance.now()),
      minDurationMs: o.minDurationMs ?? MIN_CAPTURE_MS,
    };
  }, []);

  const fail = useCallback(
    (error: unknown, session: number) => {
      if (session !== sessionRef.current) return;
      const err = error instanceof SpeechInputError ? error : new SpeechInputError('desconocido');
      const { feedback, telemetry, now } = deps();
      feedback.beep('aviso');
      telemetry.trackLatency('asr', Math.max(0, now() - pressedAtRef.current), {
        fallo: true,
        turno: turnRef.current,
      });
      updateState('inactivo');
      optionsRef.current.onError?.(err);
    },
    [deps, updateState],
  );

  const press = useCallback(() => {
    if (stateRef.current !== 'inactivo' || optionsRef.current.disabled) return;
    const { input, output, feedback, telemetry, now } = deps();
    const session = ++sessionRef.current;
    pressedAtRef.current = now();

    // 1. Barge-in: cortar al asistente antes que cualquier otra cosa (RF-28, ≤ 200 ms).
    if (output?.speaking) {
      const t0 = now();
      output.cancel();
      telemetry.trackBargeIn(now() - t0, { turno: turnRef.current });
      optionsRef.current.onBargeIn?.();
    }

    // 2. Retroalimentación local inmediata (≤ 300 ms, sin red).
    feedback.beep('apertura');
    feedback.vibrate('corta');
    setMessage(null);
    setPartial('');
    updateState('escuchando');

    if (!input) {
      fail(new SpeechInputError('no_soportado'), session);
      return;
    }
    // 3. Abrir el micrófono (asíncrono; no retrasa el bip ni la vibración).
    input
      .start({
        onPartial: (texto) => {
          if (session !== sessionRef.current || !mountedRef.current) return;
          setPartial(texto);
          optionsRef.current.onPartial?.(texto);
        },
        onError: (error) => fail(error, session),
      })
      .catch((error: unknown) => fail(error, session));
  }, [deps, fail, updateState]);

  const release = useCallback(() => {
    if (stateRef.current !== 'escuchando') return;
    const { input, output, feedback, telemetry, now, minDurationMs } = deps();
    const session = sessionRef.current;
    const duracionMs = Math.max(0, now() - pressedAtRef.current);
    feedback.beep('cierre');

    if (duracionMs < minDurationMs) {
      // HU-02, criterio 4: no se crea reporte y se avisa (texto + voz si no hay modo silencio).
      sessionRef.current++;
      input?.abort();
      setPartial('');
      setMessage(TOO_SHORT_MESSAGE);
      updateState('inactivo');
      void output?.speak(TOO_SHORT_MESSAGE);
      optionsRef.current.onTooShort?.();
      return;
    }

    updateState('procesando');
    optionsRef.current.onRelease?.();
    if (!input) return;
    input
      .stop()
      .then((result) => {
        if (session !== sessionRef.current) return;
        const turno = ++turnRef.current;
        const vacio = result.texto.trim().length === 0;
        telemetry.trackLatency('asr', result.latenciaMs, {
          fallo: vacio,
          confianza: result.confianza,
          turno,
        });
        updateState('inactivo');
        if (vacio) {
          if (mountedRef.current) setMessage(NO_SPEECH_MESSAGE);
          void output?.speak(NO_SPEECH_MESSAGE);
          return;
        }
        const comando = parseCommand(result.texto, { confianza: result.confianza });
        optionsRef.current.onResult?.({ ...result, comando, duracionMs, turno });
      })
      .catch((error: unknown) => fail(error, session));
  }, [deps, fail, updateState]);

  // Teclas físicas de volumen (RF-03). En la mayoría de navegadores móviles no llegan a la página.
  useEffect(() => {
    mountedRef.current = true;
    if (options.volumeKeys === false || typeof window === 'undefined') {
      return () => {
        mountedRef.current = false;
      };
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (!VOLUME_KEYS.has(event.key)) return;
      event.preventDefault();
      if (!event.repeat) press();
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (!VOLUME_KEYS.has(event.key)) return;
      event.preventDefault();
      release();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      mountedRef.current = false;
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [options.volumeKeys, press, release]);

  // Al desmontar con el micrófono abierto, se cierra sin procesar.
  useEffect(
    () => () => {
      if (stateRef.current === 'escuchando') {
        sessionRef.current++;
        const o = optionsRef.current;
        (o.input === undefined ? lazyInputRef.current : o.input)?.abort();
      }
    },
    [],
  );

  const bind = useMemo<PushToTalkBindings>(
    () => ({
      onPointerDown: (event) => {
        if (event.button !== undefined && event.button > 0) return; // solo botón principal
        event.preventDefault();
        try {
          // Con la captura, soltar fuera del botón también cuenta como soltar.
          event.currentTarget.setPointerCapture?.(event.pointerId);
        } catch {
          // Sin soporte de captura.
        }
        press();
      },
      onPointerUp: () => release(),
      onPointerCancel: () => release(),
      onKeyDown: (event) => {
        if (!ACTIVATION_KEYS.has(event.key)) return;
        event.preventDefault();
        if (!event.repeat) press();
      },
      onKeyUp: (event) => {
        if (!ACTIVATION_KEYS.has(event.key)) return;
        event.preventDefault();
        release();
      },
      // Evita el menú contextual del toque largo en el celular.
      onContextMenu: (event) => event.preventDefault(),
    }),
    [press, release],
  );

  return { state, partial, message, press, release, bind };
}
