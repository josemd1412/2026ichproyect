/** Resultado final de una captura de voz. */
export interface SpeechResult {
  /** Transcripción final (puede ser vacía si no hubo voz). */
  texto: string;
  /** Confianza del ASR (0–1), o `null` si el motor no la entrega. */
  confianza: number | null;
  /** Milisegundos entre `stop()` y la transcripción final (latencia de la etapa ASR). */
  latenciaMs: number;
  /** Motor que produjo la transcripción. */
  motor: SpeechInputKind;
}

export type SpeechInputKind = 'webspeech' | 'whisper';

/** Motivos de fallo, sin mensajes técnicos (los textos visibles los arma la UI). */
export type SpeechInputErrorCode =
  | 'permiso_denegado'
  | 'sin_microfono'
  | 'sin_red'
  | 'no_soportado'
  | 'idioma_no_soportado'
  | 'servidor'
  | 'desconocido';

export class SpeechInputError extends Error {
  readonly code: SpeechInputErrorCode;
  constructor(code: SpeechInputErrorCode, message?: string) {
    super(message ?? code);
    this.name = 'SpeechInputError';
    this.code = code;
  }
}

export interface SpeechInputHandlers {
  /** Transcripción parcial acumulada (transcripción en vivo de P03). */
  onPartial?: (texto: string) => void;
  /** Fallo durante la captura (el micrófono ya se liberó). */
  onError?: (error: SpeechInputError) => void;
}

/**
 * Captura de voz con *push-to-talk*: el usuario marca el inicio (`start`) y el fin (`stop`),
 * así el botón actúa como VAD explícito (guía de voz §1, etapa 1). El micrófono solo está
 * abierto entre `start` y `stop`/`abort` (RNF-16).
 */
export interface SpeechInput {
  readonly kind: SpeechInputKind;
  /** `true` entre `start()` y el final de `stop()`/`abort()`. */
  readonly listening: boolean;
  /** Abre el micrófono y empieza a reconocer. Rechaza con `SpeechInputError`. */
  start(handlers?: SpeechInputHandlers): Promise<void>;
  /** Cierra el micrófono y resuelve con la transcripción final. */
  stop(): Promise<SpeechResult>;
  /** Cierra el micrófono y descarta el audio (p. ej., toque de < 1 s). */
  abort(): void;
}

/**
 * Restricciones de audio para el micrófono (guía de voz §1, etapa 1): cancelación de eco
 * (necesaria para el *barge-in*), supresión de ruido y control automático de ganancia.
 */
export const AUDIO_CONSTRAINTS: MediaTrackConstraints = {
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
  channelCount: 1,
};

/** Traduce el error de `getUserMedia` a un código propio. */
export function mapMediaError(error: unknown): SpeechInputError {
  const name = (error as { name?: string } | null)?.name;
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return new SpeechInputError('permiso_denegado');
  }
  if (name === 'NotFoundError' || name === 'OverconstrainedError' || name === 'NotReadableError') {
    return new SpeechInputError('sin_microfono');
  }
  return new SpeechInputError('desconocido');
}

export function stopStream(stream: MediaStream | null): void {
  stream?.getTracks().forEach((track) => {
    try {
      track.stop();
    } catch {
      // Pista ya detenida.
    }
  });
}
