import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  VIBRATION_PATTERNS,
  createFeedback,
  playBeep,
  resetAudioContextForTests,
  vibrate,
} from '.';

function stubVibrate(impl?: (p: number[]) => boolean) {
  const fn = vi.fn(impl ?? (() => true));
  Object.defineProperty(navigator, 'vibrate', { configurable: true, value: fn });
  return fn;
}

class FakeAudioContext {
  static created = 0;
  state = 'suspended';
  currentTime = 0;
  destination = {};
  oscillators: Array<{ start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn> }> = [];
  resume = vi.fn(async () => {
    this.state = 'running';
  });
  constructor() {
    FakeAudioContext.created++;
  }
  createOscillator() {
    const param = { setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() };
    const osc = { type: '', frequency: param, connect: vi.fn(), start: vi.fn(), stop: vi.fn() };
    this.oscillators.push(osc);
    return osc;
  }
  createGain() {
    return {
      gain: { setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() },
      connect: vi.fn(),
    };
  }
}

afterEach(() => {
  delete (navigator as unknown as Record<string, unknown>).vibrate;
  delete (window as unknown as Record<string, unknown>).AudioContext;
  resetAudioContextForTests();
});

describe('vibración', () => {
  it('usa los patrones corta, doble y larga', () => {
    const fn = stubVibrate();
    vibrate('corta');
    vibrate('doble');
    vibrate('larga');
    expect(fn.mock.calls.map((c) => c[0])).toEqual([
      [...VIBRATION_PATTERNS.corta],
      [...VIBRATION_PATTERNS.doble],
      [...VIBRATION_PATTERNS.larga],
    ]);
    // corta < larga y doble tiene dos pulsos
    expect(VIBRATION_PATTERNS.doble.filter((_, i) => i % 2 === 0)).toHaveLength(2);
    expect(VIBRATION_PATTERNS.larga[0]!).toBeGreaterThan(VIBRATION_PATTERNS.corta[0]!);
  });

  it('no lanza error si navigator.vibrate no existe', () => {
    expect('vibrate' in navigator).toBe(false);
    expect(vibrate('corta')).toBe(false);
  });

  it('no lanza error si navigator.vibrate falla', () => {
    stubVibrate(() => {
      throw new Error('bloqueado');
    });
    expect(vibrate('doble')).toBe(false);
  });
});

describe('bips con WebAudio', () => {
  it('genera el bip con un oscilador, sin archivos de audio', () => {
    (window as unknown as Record<string, unknown>).AudioContext = FakeAudioContext;
    expect(playBeep('apertura')).toBe(true);
    expect(playBeep('aviso')).toBe(true);
    expect(FakeAudioContext.created).toBe(1); // contexto compartido
  });

  it('devuelve false sin WebAudio, sin lanzar error', () => {
    expect(playBeep('cierre')).toBe(false);
  });

  it('en modo silencio no suena pero sí vibra', () => {
    (window as unknown as Record<string, unknown>).AudioContext = FakeAudioContext;
    const fn = stubVibrate();
    const feedback = createFeedback({ isSilent: () => true });
    expect(feedback.beep('apertura')).toBe(false);
    expect(feedback.vibrate('corta')).toBe(true);
    expect(fn).toHaveBeenCalled();
  });
});
