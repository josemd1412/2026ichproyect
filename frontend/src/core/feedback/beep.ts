/**
 * Bips de retroalimentación generados con WebAudio (sin archivos de audio).
 *
 * - `apertura`: tono ascendente al abrir el micrófono.
 * - `cierre`: tono descendente al cerrarlo.
 * - `aviso`: dos tonos graves cortos (audio descartado, algo que repetir).
 *
 * Se usan tonos medios (600–1 000 Hz): la hipoacusia inducida por ruido afecta primero
 * a las frecuencias de 3–6 kHz (informe §2.3).
 */
export type BeepKind = 'apertura' | 'cierre' | 'aviso';

interface Tone {
  /** Frecuencia inicial y final en Hz (rampa lineal). */
  from: number;
  to: number;
  /** Inicio relativo y duración en segundos. */
  start: number;
  duration: number;
}

export const BEEP_TONES: Readonly<Record<BeepKind, readonly Tone[]>> = {
  apertura: [{ from: 660, to: 990, start: 0, duration: 0.12 }],
  cierre: [{ from: 990, to: 660, start: 0, duration: 0.12 }],
  aviso: [
    { from: 520, to: 520, start: 0, duration: 0.09 },
    { from: 520, to: 520, start: 0.14, duration: 0.09 },
  ],
};

type AudioContextCtor = new () => AudioContext;

let sharedContext: AudioContext | null = null;

function getAudioContextCtor(): AudioContextCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    AudioContext?: AudioContextCtor;
    webkitAudioContext?: AudioContextCtor;
  };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

function getContext(): AudioContext | null {
  if (sharedContext) return sharedContext;
  const Ctor = getAudioContextCtor();
  if (!Ctor) return null;
  sharedContext = new Ctor();
  return sharedContext;
}

/**
 * Reproduce un bip. Nunca lanza errores: si WebAudio no existe o el navegador bloquea el audio,
 * devuelve `false`.
 *
 * Nota: los navegadores solo permiten iniciar audio tras un gesto del usuario. El primer bip
 * ocurre al presionar el botón de hablar, que ya es un gesto, así que `resume()` funciona.
 */
export function playBeep(kind: BeepKind, volume = 0.35): boolean {
  try {
    const ctx = getContext();
    if (!ctx) return false;
    if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
    const now = ctx.currentTime;
    const gainValue = Math.min(Math.max(volume, 0), 1);
    for (const tone of BEEP_TONES[kind]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t0 = now + tone.start;
      const t1 = t0 + tone.duration;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(tone.from, t0);
      osc.frequency.linearRampToValueAtTime(tone.to, t1);
      // Envolvente corta para evitar el "clic" al cortar la onda.
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(gainValue, t0 + 0.01);
      gain.gain.linearRampToValueAtTime(0.0001, t1);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t1 + 0.02);
    }
    return true;
  } catch {
    return false;
  }
}

/** Solo para tests: descarta el `AudioContext` compartido. */
export function resetAudioContextForTests(): void {
  sharedContext = null;
}
