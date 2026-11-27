/**
 * Salida de voz (TTS) con `speechSynthesis` (guía de voz §1, etapas 7 y 8).
 *
 * - Velocidad 0.8×–1.3× y volumen configurables (informe §2.3, RF-02).
 * - `cancel()` es síncrono: detiene la voz al instante para el *barge-in* (RF-28, ≤ 200 ms).
 * - En modo silencio no habla: solo emite el evento `texto` para que la UI muestre la frase.
 * - Toda frase se emite también como texto (hipoacusia, RNF-02): la UI se suscribe a `texto`.
 */

export const MIN_RATE = 0.8;
export const MAX_RATE = 1.3;
export const RATE_STEP = 0.1;

export type SpeechOutputEvent =
  | { type: 'texto'; texto: string; silencio: boolean }
  | { type: 'inicio'; texto: string }
  | { type: 'fin'; texto: string }
  | { type: 'cancelado'; texto: string | null };

export type SpeechOutputListener = (event: SpeechOutputEvent) => void;

export interface SpeechOutputOptions {
  synth?: SpeechSynthesis | null;
  /** Constructor de `SpeechSynthesisUtterance` (inyectable para tests). */
  utteranceCtor?: typeof SpeechSynthesisUtterance | null;
  lang?: string;
  rate?: number;
  volume?: number;
  silent?: boolean;
}

export interface SpeakOptions {
  /** Si es `true` (por defecto), corta lo que se esté diciendo antes de hablar. */
  interrupt?: boolean;
}

export function clampRate(rate: number): number {
  if (!Number.isFinite(rate)) return 1;
  return Math.round(Math.min(Math.max(rate, MIN_RATE), MAX_RATE) * 100) / 100;
}

function clampVolume(volume: number): number {
  if (!Number.isFinite(volume)) return 1;
  return Math.min(Math.max(volume, 0), 1);
}

/** Preferencia de voces: español peruano, luego latinoamericano, luego cualquier español. */
const VOICE_PREFERENCE = ['es-pe', 'es-419', 'es-us', 'es-mx', 'es-co', 'es-cl', 'es-ar', 'es-es'];

export function pickSpanishVoice(
  voices: readonly SpeechSynthesisVoice[],
): SpeechSynthesisVoice | null {
  const spanish = voices.filter((v) => v.lang.toLowerCase().replace('_', '-').startsWith('es'));
  if (spanish.length === 0) return null;
  for (const lang of VOICE_PREFERENCE) {
    const match = spanish.find((v) => v.lang.toLowerCase().replace('_', '-') === lang);
    if (match) return match;
  }
  return spanish[0]!;
}

export class SpeechOutput {
  private readonly synth: SpeechSynthesis | null;
  private readonly Utterance: typeof SpeechSynthesisUtterance | null;
  private readonly lang: string;
  private rateValue: number;
  private volumeValue: number;
  private silentValue: boolean;
  private current: { texto: string; utterance: SpeechSynthesisUtterance } | null = null;
  private readonly listeners = new Set<SpeechOutputListener>();

  constructor(options: SpeechOutputOptions = {}) {
    this.synth =
      options.synth !== undefined
        ? options.synth
        : typeof window !== 'undefined' && 'speechSynthesis' in window
          ? window.speechSynthesis
          : null;
    this.Utterance =
      options.utteranceCtor !== undefined
        ? options.utteranceCtor
        : typeof SpeechSynthesisUtterance !== 'undefined'
          ? SpeechSynthesisUtterance
          : null;
    this.lang = options.lang ?? 'es-PE';
    this.rateValue = clampRate(options.rate ?? 1);
    this.volumeValue = clampVolume(options.volume ?? 1);
    this.silentValue = options.silent ?? false;
  }

  /** `true` si el navegador puede hablar. */
  get supported(): boolean {
    return this.synth !== null && this.Utterance !== null;
  }

  /** `true` mientras el asistente está hablando (o tiene una frase en cola). */
  get speaking(): boolean {
    if (this.current) return true;
    try {
      return Boolean(this.synth && (this.synth.speaking || this.synth.pending));
    } catch {
      return false;
    }
  }

  get rate(): number {
    return this.rateValue;
  }
  get volume(): number {
    return this.volumeValue;
  }
  get silent(): boolean {
    return this.silentValue;
  }

  setRate(rate: number): number {
    this.rateValue = clampRate(rate);
    return this.rateValue;
  }
  /** "Habla más lento": baja un paso sin salir del rango 0.8×–1.3×. */
  slower(): number {
    return this.setRate(this.rateValue - RATE_STEP);
  }
  /** "Habla más rápido": sube un paso sin salir del rango 0.8×–1.3×. */
  faster(): number {
    return this.setRate(this.rateValue + RATE_STEP);
  }
  setVolume(volume: number): void {
    this.volumeValue = clampVolume(volume);
  }
  setSilent(silent: boolean): void {
    this.silentValue = silent;
    if (silent) this.cancel();
  }

  subscribe(listener: SpeechOutputListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(event: SpeechOutputEvent): void {
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch {
        // Un listener con fallos no debe cortar la voz.
      }
    }
  }

  /**
   * Dice una frase. Resuelve al terminar, al cancelarse o de inmediato en modo silencio.
   * Nunca rechaza: si el TTS no está disponible, la frase solo se muestra como texto.
   */
  speak(texto: string, options: SpeakOptions = {}): Promise<void> {
    const silencio = this.silentValue || !this.supported;
    this.emit({ type: 'texto', texto, silencio });
    if (silencio || texto.trim().length === 0) return Promise.resolve();
    if (options.interrupt ?? true) this.cancel();

    return new Promise<void>((resolve) => {
      try {
        const utterance = new this.Utterance!(texto);
        utterance.lang = this.lang;
        utterance.rate = this.rateValue;
        utterance.volume = this.volumeValue;
        const voice = this.findVoice();
        if (voice) {
          utterance.voice = voice;
          utterance.lang = voice.lang;
        }
        const finish = (type: 'fin' | null) => {
          if (this.current?.utterance === utterance) {
            this.current = null;
            if (type) this.emit({ type, texto });
          }
          resolve();
        };
        utterance.onstart = () => this.emit({ type: 'inicio', texto });
        utterance.onend = () => finish('fin');
        utterance.onerror = () => finish(null);
        this.current = { texto, utterance };
        this.synth!.speak(utterance);
      } catch {
        this.current = null;
        resolve();
      }
    });
  }

  /**
   * Detiene la voz al instante (*barge-in*, RF-28). Es síncrono para cumplir ≤ 200 ms.
   * Devuelve `true` si había algo hablando.
   */
  cancel(): boolean {
    const wasSpeaking = this.speaking;
    const interrupted = this.current;
    this.current = null;
    try {
      this.synth?.cancel();
    } catch {
      // Sin TTS: no hay nada que detener.
    }
    if (interrupted) {
      // Algunos navegadores no disparan `onend` tras `cancel()`: se resuelve la promesa aquí.
      interrupted.utterance.onend?.call(interrupted.utterance, new Event('end') as never);
    }
    if (wasSpeaking) this.emit({ type: 'cancelado', texto: interrupted?.texto ?? null });
    return wasSpeaking;
  }

  private findVoice(): SpeechSynthesisVoice | null {
    try {
      return pickSpanishVoice(this.synth?.getVoices() ?? []);
    } catch {
      return null;
    }
  }
}

let sharedOutput: SpeechOutput | null = null;

/** Instancia compartida: la UI y `usePushToTalk` deben usar la misma para el *barge-in*. */
export function getSpeechOutput(): SpeechOutput {
  sharedOutput ??= new SpeechOutput();
  return sharedOutput;
}
