import type { SpeechInput, SpeechInputKind } from './types';
import { WebSpeechInput, getRecognitionCtor } from './WebSpeechInput';
import type { WebSpeechInputOptions } from './WebSpeechInput';
import { WhisperInput } from './WhisperInput';
import type { WhisperInputOptions } from './WhisperInput';

export interface CreateSpeechInputOptions {
  /** Motor preferido. Si no está disponible, se usa el otro. */
  prefer?: SpeechInputKind;
  webSpeech?: WebSpeechInputOptions;
  whisper?: WhisperInputOptions;
}

export function isWebSpeechAvailable(): boolean {
  return getRecognitionCtor() !== null;
}

export function isWhisperAvailable(): boolean {
  return (
    typeof MediaRecorder !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    typeof navigator.mediaDevices?.getUserMedia === 'function'
  );
}

/**
 * Elige el motor de ASR según el navegador: Web Speech (con transcripción en vivo) si existe;
 * si no, Whisper vía `POST /api/stt`. Devuelve `null` si no hay ninguno: la UI debe ofrecer
 * entonces las opciones con botones grandes (P08).
 */
export function createSpeechInput(options: CreateSpeechInputOptions = {}): SpeechInput | null {
  const web = isWebSpeechAvailable();
  const whisper = isWhisperAvailable();
  if (options.prefer === 'whisper' && whisper) return new WhisperInput(options.whisper);
  if (web) return new WebSpeechInput(options.webSpeech);
  if (whisper) return new WhisperInput(options.whisper);
  return null;
}
