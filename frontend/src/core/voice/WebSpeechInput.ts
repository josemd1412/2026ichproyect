import { AUDIO_CONSTRAINTS, SpeechInputError, mapMediaError, stopStream } from './types';
import type { SpeechInput, SpeechInputHandlers, SpeechResult } from './types';

/**
 * Tipos mínimos de la Web Speech API (no todas las versiones de `lib.dom` los incluyen).
 */
export interface RecognitionAlternative {
  transcript: string;
  confidence: number;
}
export interface RecognitionResult {
  readonly isFinal: boolean;
  readonly length: number;
  [index: number]: RecognitionAlternative;
}
export interface RecognitionEvent {
  readonly resultIndex: number;
  readonly results: { readonly length: number; [index: number]: RecognitionResult };
}
export interface RecognitionErrorEvent {
  readonly error: string;
}
export interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: RecognitionEvent) => void) | null;
  onerror: ((event: RecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
  start(track?: MediaStreamTrack): void;
  stop(): void;
  abort(): void;
}
export type RecognitionCtor = new () => Recognition;

/** Devuelve el constructor de `SpeechRecognition` del navegador, si existe. */
export function getRecognitionCtor(): RecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: RecognitionCtor;
    webkitSpeechRecognition?: RecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export interface WebSpeechInputOptions {
  /** Idioma principal (español peruano). */
  lang?: string;
  /** Idioma de respaldo si el navegador no soporta el principal. */
  fallbackLang?: string;
  recognitionCtor?: RecognitionCtor | null;
  mediaDevices?: Pick<MediaDevices, 'getUserMedia'> | null;
  now?: () => number;
  /** Motor de Android. Por defecto se deduce del `userAgent`. */
  android?: boolean;
}

/**
 * ASR en *streaming* con la Web Speech API (guía de voz §1, etapa 3): resultados parciales para
 * la transcripción en vivo (RF-04) y resultado final al cerrar el micrófono.
 *
 * Limitaciones del navegador (ver `README.md` de esta carpeta):
 * - En Chrome el reconocimiento se hace en servidores de Google: sin red falla con `sin_red`.
 * - El motor abre su propio micrófono. Se pide además `getUserMedia` con AEC, supresión de ruido
 *   y AGC; si el navegador acepta una pista en `start(track)`, se le pasa esa pista procesada.
 * - En Android el micrófono no se comparte: no se llama a `getUserMedia`, porque el motor se
 *   quedaría sin audio. Además corta tras cada pausa, así que se reanuda hasta que el usuario cierra.
 * - Firefox no implementa `SpeechRecognition`: ahí se usa `WhisperInput`.
 */
export class WebSpeechInput implements SpeechInput {
  readonly kind = 'webspeech' as const;
  private readonly Ctor: RecognitionCtor | null;
  private readonly mediaDevices: Pick<MediaDevices, 'getUserMedia'> | null;
  private readonly now: () => number;
  private langs: string[];

  private recognition: Recognition | null = null;
  private stream: MediaStream | null = null;
  private handlers: SpeechInputHandlers = {};
  private finals: RecognitionAlternative[] = [];
  private interim = '';
  private startPromise: Promise<void> | null = null;
  private endPromise: Promise<void> | null = null;
  private resolveEnd: (() => void) | null = null;
  private failure: SpeechInputError | null = null;
  private active = false;
  private stopping = false;
  private readonly android: boolean;

  constructor(options: WebSpeechInputOptions = {}) {
    this.Ctor =
      options.recognitionCtor !== undefined ? options.recognitionCtor : getRecognitionCtor();
    this.mediaDevices =
      options.mediaDevices !== undefined
        ? options.mediaDevices
        : typeof navigator !== 'undefined'
          ? (navigator.mediaDevices ?? null)
          : null;
    this.now = options.now ?? (() => performance.now());
    this.android =
      options.android ?? (typeof navigator !== 'undefined' && /android/i.test(navigator.userAgent));
    this.langs = [options.lang ?? 'es-PE', options.fallbackLang ?? 'es-ES'];
  }

  get listening(): boolean {
    return this.active;
  }

  /** Idioma con el que se está reconociendo (cambia a `es-ES` si `es-PE` no está disponible). */
  get lang(): string {
    return this.langs[0]!;
  }

  start(handlers: SpeechInputHandlers = {}): Promise<void> {
    if (!this.Ctor) return Promise.reject(new SpeechInputError('no_soportado'));
    if (this.active) return this.startPromise ?? Promise.resolve();
    this.active = true;
    this.handlers = handlers;
    this.finals = [];
    this.interim = '';
    this.failure = null;
    this.stopping = false;
    this.endPromise = new Promise<void>((resolve) => {
      this.resolveEnd = resolve;
    });
    this.startPromise = this.openAndRecognize();
    return this.startPromise;
  }

  private async openAndRecognize(): Promise<void> {
    let track: MediaStreamTrack | undefined;
    if (this.mediaDevices && !this.android) {
      try {
        this.stream = await this.mediaDevices.getUserMedia({ audio: AUDIO_CONSTRAINTS });
        track = this.stream.getAudioTracks()[0];
      } catch (error) {
        this.finish();
        throw mapMediaError(error);
      }
    }
    // Se soltó el botón (abort) mientras se pedía el micrófono.
    if (!this.active) {
      stopStream(this.stream);
      this.stream = null;
      return;
    }
    this.launch(track);
  }

  private launch(track?: MediaStreamTrack): void {
    const recognition = new this.Ctor!();
    recognition.lang = this.lang;
    // En Android el modo continuo repite resultados: se usa frase a frase y se reanuda.
    recognition.continuous = !this.android;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    recognition.onresult = (event) => this.handleResult(event);
    recognition.onerror = (event) => this.handleError(event, track);
    recognition.onend = () => {
      if (this.recognition !== recognition) return;
      if (this.android && this.active && !this.stopping && !this.failure) {
        // Pausa del hablante: se conserva lo dicho y se sigue escuchando.
        if (this.interim) this.finals.push({ transcript: this.interim, confidence: 0 });
        this.interim = '';
        this.launch();
        return;
      }
      this.finish();
    };
    this.recognition = recognition;
    try {
      if (track) recognition.start(track);
      else recognition.start();
    } catch {
      // Navegadores que no aceptan una pista como argumento.
      try {
        recognition.start();
      } catch {
        this.failure = new SpeechInputError('desconocido');
        this.finish();
      }
    }
  }

  private handleResult(event: RecognitionEvent): void {
    let interim = '';
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const result = event.results[i]!;
      const alternative = result[0];
      if (!alternative) continue;
      if (result.isFinal) this.finals.push(alternative);
      else interim += alternative.transcript;
    }
    this.interim = interim;
    this.handlers.onPartial?.(this.currentText());
  }

  private handleError(event: RecognitionErrorEvent, track?: MediaStreamTrack): void {
    switch (event.error) {
      case 'no-speech':
      case 'aborted':
        return; // Sin voz: se resuelve con texto vacío.
      case 'language-not-supported':
        if (this.langs.length > 1) {
          // es-PE no disponible: se reintenta con es-ES (fallback).
          this.langs = this.langs.slice(1);
          const previous = this.recognition;
          this.recognition = null;
          if (previous) previous.onend = null;
          this.launch(track);
          return;
        }
        this.failure = new SpeechInputError('idioma_no_soportado');
        break;
      case 'not-allowed':
      case 'service-not-allowed':
        this.failure = new SpeechInputError('permiso_denegado');
        break;
      case 'audio-capture':
        if (this.stream) {
          // Algunos Android no comparten el micrófono entre getUserMedia y el motor:
          // se libera nuestra pista y se reintenta solo con el micrófono del motor.
          stopStream(this.stream);
          this.stream = null;
          const previous = this.recognition;
          this.recognition = null;
          if (previous) previous.onend = null;
          this.launch();
          return;
        }
        this.failure = new SpeechInputError('sin_microfono');
        break;
      case 'network':
        this.failure = new SpeechInputError('sin_red');
        break;
      default:
        this.failure = new SpeechInputError('desconocido');
    }
    this.handlers.onError?.(this.failure);
  }

  private currentText(): string {
    return [...this.finals.map((a) => a.transcript), this.interim]
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  private finish(): void {
    stopStream(this.stream);
    this.stream = null;
    this.recognition = null;
    this.active = false;
    this.resolveEnd?.();
    this.resolveEnd = null;
  }

  async stop(): Promise<SpeechResult> {
    const stoppedAt = this.now();
    this.stopping = true;
    try {
      await this.startPromise;
    } catch (error) {
      throw error instanceof SpeechInputError ? error : new SpeechInputError('desconocido');
    }
    if (this.recognition) {
      try {
        this.recognition.stop();
      } catch {
        this.finish();
      }
    }
    await this.endPromise;
    if (this.failure) throw this.failure;
    // Si el motor no marcó como final la última parte, se usa lo que había en vivo.
    const texto = this.currentText();
    const confidences = this.finals.map((a) => a.confidence).filter((c) => c > 0 && c <= 1);
    const confianza =
      confidences.length > 0 ? confidences.reduce((a, b) => a + b, 0) / confidences.length : null;
    return { texto, confianza, latenciaMs: Math.max(0, this.now() - stoppedAt), motor: this.kind };
  }

  abort(): void {
    const recognition = this.recognition;
    this.active = false;
    if (recognition) {
      recognition.onresult = null;
      try {
        recognition.abort();
      } catch {
        // Ya estaba detenido.
      }
    }
    this.finals = [];
    this.interim = '';
    this.finish();
  }
}
