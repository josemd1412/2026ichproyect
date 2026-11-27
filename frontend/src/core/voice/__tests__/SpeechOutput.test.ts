import { describe, expect, it, vi } from 'vitest';
import { SpeechOutput, clampRate, pickSpanishVoice } from '../SpeechOutput';
import type { SpeechOutputEvent } from '../SpeechOutput';
import { FakeSynth, FakeUtterance } from './mocks';

function setup(options: { silent?: boolean; rate?: number } = {}) {
  const synth = new FakeSynth();
  const output = new SpeechOutput({
    synth: synth as unknown as SpeechSynthesis,
    utteranceCtor: FakeUtterance as unknown as typeof SpeechSynthesisUtterance,
    ...options,
  });
  const events: SpeechOutputEvent[] = [];
  output.subscribe((e) => events.push(e));
  return { synth, output, events };
}

describe('SpeechOutput', () => {
  it('habla en español con la velocidad y el volumen configurados', () => {
    const { synth, output } = setup({ rate: 1.2 });
    output.setVolume(0.6);
    void output.speak('Entendido, lo reviso…');
    const u = synth.speak.mock.calls[0]![0];
    expect(u.text).toBe('Entendido, lo reviso…');
    expect(u.rate).toBe(1.2);
    expect(u.volume).toBe(0.6);
    expect(u.lang).toBe('es-US'); // prefiere voz latinoamericana sobre es-ES
    expect(output.speaking).toBe(true);
  });

  it('limita la velocidad a 0.8×–1.3×', () => {
    expect(clampRate(2)).toBe(1.3);
    expect(clampRate(0.5)).toBe(0.8);
    const { output } = setup({ rate: 1.3 });
    expect(output.faster()).toBe(1.3);
    expect(output.slower()).toBe(1.2);
  });

  it('cancel() detiene la voz de forma síncrona (barge-in ≤ 200 ms)', async () => {
    const { synth, output, events } = setup();
    const done = output.speak('Derrame en zona 3, severidad media. ¿Lo envío?');
    const t0 = performance.now();
    expect(output.cancel()).toBe(true);
    expect(performance.now() - t0).toBeLessThan(200);
    expect(synth.cancel).toHaveBeenCalled();
    expect(output.speaking).toBe(false);
    await expect(done).resolves.toBeUndefined();
    expect(events.at(-1)).toEqual({
      type: 'cancelado',
      texto: 'Derrame en zona 3, severidad media. ¿Lo envío?',
    });
  });

  it('en modo silencio no habla, pero emite el texto para la pantalla', async () => {
    const { synth, output, events } = setup({ silent: true });
    await output.speak('Enviado. Gracias por cuidar a tu equipo.');
    expect(synth.speak).not.toHaveBeenCalled();
    expect(events).toEqual([
      { type: 'texto', texto: 'Enviado. Gracias por cuidar a tu equipo.', silencio: true },
    ]);
  });

  it('resuelve al terminar la frase y emite inicio y fin', async () => {
    const { synth, output, events } = setup();
    const done = output.speak('Listo.');
    synth.finishCurrent();
    await done;
    expect(events.map((e) => e.type)).toEqual(['texto', 'inicio', 'fin']);
    expect(output.speaking).toBe(false);
  });

  it('sin speechSynthesis solo muestra el texto, sin errores', async () => {
    const output = new SpeechOutput({ synth: null, utteranceCtor: null });
    const listener = vi.fn();
    output.subscribe(listener);
    await output.speak('Hola');
    expect(output.cancel()).toBe(false);
    expect(listener).toHaveBeenCalledWith({ type: 'texto', texto: 'Hola', silencio: true });
  });

  it('elige es-PE si existe', () => {
    const voices = [
      { lang: 'es-ES' },
      { lang: 'es-PE' },
      { lang: 'en-US' },
    ] as SpeechSynthesisVoice[];
    expect(pickSpanishVoice(voices)?.lang).toBe('es-PE');
    expect(pickSpanishVoice([{ lang: 'en-GB' }] as SpeechSynthesisVoice[])).toBeNull();
  });
});
