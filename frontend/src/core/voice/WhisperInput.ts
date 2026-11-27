import { SttResponse } from '@safemine/shared';
import { AUDIO_CONSTRAINTS, SpeechInputError, mapMediaError, stopStream } from './types';
import type { SpeechInput, SpeechInputHandlers, SpeechResult } from './types';

type RecorderCtor = typeof MediaRecorder;

export interface WhisperInputOptions {
  endpoint?: string;
  fetch?: typeof fetch;
  mediaDevices?: Pick<MediaDevices, 'getUserMedia'> | null;
  recorderCtor?: RecorderCtor | null;
  /** Token JWT para `POST /api/stt` (acceso "todos"). */
  getAuthToken?: () => string | null | undefined;
  /** Tiempo máximo de espera del servidor. */
  timeoutMs?: number;
  now?: () => number;
}

const MIME_CANDIDATES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/mp4',
  'audio/ogg;codecs=opus',
];

function pickMimeType(Recorder: RecorderCtor): string | undefined {
  if (typeof Recorder.isTypeSupported !== 'function') return undefined;
  return MIME_CANDIDATES.find((type) => Recorder.isTypeSupported(type));
}

function extensionFor(mime: string): string {
  if (mime.includes('mp4')) return 'm4a';
  if (mime.includes('ogg')) return 'ogg';
  return 'webm';
}

/**
 * Alternativa de ASR con Whisper (arquitectura D7): graba con `MediaRecorder` y envía el audio a
 * `POST /api/stt` (campo `audio`, `multipart/form-data`). El audio no se guarda (RNF-09).
 *
 * Limitaciones: no hay transcripción parcial en vivo (solo el resultado final) y requiere red.
 */
export class WhisperInput implements SpeechInput {
  readonly kind = 'whisper' as const;
  private readonly endpoint: string;
  private readonly fetchFn: typeof fetch | null;
  private readonly mediaDevices: Pick<MediaDevices, 'getUserMedia'> | null;
  private readonly Recorder: RecorderCtor | null;
  private readonly options: WhisperInputOptions;
  private readonly now: () => number;

  private stream: MediaStream | null = null;
  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private startPromise: Promise<void> | null = null;
  private active = false;

  constructor(options: WhisperInputOptions = {}) {
    this.options = options;
    this.endpoint = options.endpoint ?? '/api/stt';
    this.fetchFn = options.fetch ?? (typeof fetch === 'function' ? fetch : null);
    this.mediaDevices =
      options.mediaDevices !== undefined
        ? options.mediaDevices
        : typeof navigator !== 'undefined'
          ? (navigator.mediaDevices ?? null)
          : null;
    this.Recorder =
      options.recorderCtor !== undefined
        ? options.recorderCtor
        : typeof MediaRecorder !== 'undefined'
          ? MediaRecorder
          : null;
    this.now = options.now ?? (() => performance.now());
  }

  get listening(): boolean {
    return this.active;
  }

  start(_handlers: SpeechInputHandlers = {}): Promise<void> {
    if (!this.Recorder || !this.mediaDevices) {
      return Promise.reject(new SpeechInputError('no_soportado'));
    }
    if (this.active) return this.startPromise ?? Promise.resolve();
    this.active = true;
    this.chunks = [];
    this.startPromise = this.open();
    return this.startPromise;
  }

  private async open(): Promise<void> {
    try {
      this.stream = await this.mediaDevices!.getUserMedia({ audio: AUDIO_CONSTRAINTS });
    } catch (error) {
      this.release();
      throw mapMediaError(error);
    }
    if (!this.active) {
      this.release();
      return;
    }
    const mimeType = pickMimeType(this.Recorder!);
    const recorder = new this.Recorder!(this.stream, mimeType ? { mimeType } : undefined);
    recorder.ondataavailable = (event: BlobEvent) => {
      if (event.data && event.data.size > 0) this.chunks.push(event.data);
    };
    this.recorder = recorder;
    recorder.start();
  }

  private release(): void {
    stopStream(this.stream);
    this.stream = null;
    this.recorder = null;
    this.active = false;
  }

  private stopRecorder(): Promise<Blob> {
    const recorder = this.recorder;
    return new Promise<Blob>((resolve) => {
      const done = () => {
        const type = recorder?.mimeType || this.chunks[0]?.type || 'audio/webm';
        resolve(new Blob(this.chunks, { type }));
      };
      if (!recorder || recorder.state === 'inactive') return done();
      recorder.onstop = done;
      try {
        recorder.stop();
      } catch {
        done();
      }
    });
  }

  async stop(): Promise<SpeechResult> {
    await this.startPromise;
    const blob = await this.stopRecorder();
    this.release();
    const sentAt = this.now();
    if (blob.size === 0) return { texto: '', confianza: null, latenciaMs: 0, motor: this.kind };
    if (!this.fetchFn) throw new SpeechInputError('no_soportado');

    const form = new FormData();
    form.append('audio', blob, `audio.${extensionFor(blob.type)}`);
    const headers: Record<string, string> = {};
    const token = this.options.getAuthToken?.();
    if (token) headers.Authorization = `Bearer ${token}`;

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = setTimeout(() => controller?.abort(), this.options.timeoutMs ?? 10_000);
    let response: Response;
    try {
      response = await this.fetchFn(this.endpoint, {
        method: 'POST',
        body: form,
        headers,
        signal: controller?.signal,
      });
    } catch {
      throw new SpeechInputError('sin_red');
    } finally {
      clearTimeout(timer);
    }
    if (!response.ok) throw new SpeechInputError('servidor');
    const parsed = SttResponse.safeParse(await response.json().catch(() => null));
    if (!parsed.success) throw new SpeechInputError('servidor');
    return {
      texto: parsed.data.texto.trim(),
      confianza: parsed.data.confianza,
      latenciaMs: Math.max(0, this.now() - sentAt),
      motor: this.kind,
    };
  }

  abort(): void {
    const recorder = this.recorder;
    if (recorder) {
      recorder.ondataavailable = null;
      recorder.onstop = null;
      try {
        if (recorder.state !== 'inactive') recorder.stop();
      } catch {
        // Ya detenido.
      }
    }
    this.chunks = [];
    this.release();
  }
}
