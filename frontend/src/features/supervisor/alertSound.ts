import { useSessionStore } from '../../core/store';

/**
 * Sonidos de alerta del supervisor (HU-15 criterio 1: "sonido según la severidad"), generados con
 * WebAudio, sin archivos.
 *
 * - `alarma`: rojo o emergencia. Tonos alternos de 660 y 990 Hz, fuertes.
 * - `suave`: ámbar o verde. Un tono ascendente corto y bajo.
 * - `ayuda`: pedido de ayuda de un operario. Dos tonos medios.
 *
 * Se usan frecuencias medias (600–1 000 Hz) porque la hipoacusia inducida por ruido afecta primero
 * a 3–6 kHz (informe §2.3). En modo silencio (RF-02) no suenan: quedan la pantalla y la vibración.
 */
export type AlertSound = 'alarma' | 'suave' | 'ayuda';

interface Tone {
  freq: number;
  start: number;
  duration: number;
}

const TONES: Record<AlertSound, { volume: number; tones: Tone[] }> = {
  alarma: {
    volume: 0.8,
    tones: [0, 1, 2, 3, 4, 5].map((i) => ({
      freq: i % 2 === 0 ? 990 : 660,
      start: i * 0.25,
      duration: 0.22,
    })),
  },
  suave: { volume: 0.3, tones: [{ freq: 660, start: 0, duration: 0.18 }] },
  ayuda: {
    volume: 0.5,
    tones: [
      { freq: 784, start: 0, duration: 0.15 },
      { freq: 784, start: 0.25, duration: 0.15 },
    ],
  },
};

type AudioContextCtor = new () => AudioContext;
let context: AudioContext | null = null;

function getContext(): AudioContext | null {
  if (context) return context;
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    AudioContext?: AudioContextCtor;
    webkitAudioContext?: AudioContextCtor;
  };
  const Ctor = w.AudioContext ?? w.webkitAudioContext;
  if (!Ctor) return null;
  context = new Ctor();
  return context;
}

/** Reproduce un sonido de alerta. Nunca lanza: si no hay audio o hay modo silencio, `false`. */
export function playAlertSound(kind: AlertSound): boolean {
  if (useSessionStore.getState().profile?.modoSilencio) return false;
  try {
    const ctx = getContext();
    if (!ctx) return false;
    if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
    const { volume, tones } = TONES[kind];
    const now = ctx.currentTime;
    for (const tone of tones) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t0 = now + tone.start;
      const t1 = t0 + tone.duration;
      osc.type = kind === 'alarma' ? 'square' : 'sine';
      osc.frequency.setValueAtTime(tone.freq, t0);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(volume, t0 + 0.01);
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
