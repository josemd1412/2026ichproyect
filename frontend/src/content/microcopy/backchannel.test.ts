import { describe, expect, it } from 'vitest';
import { BACKCHANNEL_VARIANTS, createVariantPicker, pickBackchannel } from './backchannel';

describe('backchannel', () => {
  it('tiene las 3 variantes de la guía de voz §7', () => {
    expect(BACKCHANNEL_VARIANTS).toEqual([
      'Entendido, lo reviso…',
      'Ok, dame un segundo…',
      'Recibido, lo estoy ordenando…',
    ]);
    for (const phrase of BACKCHANNEL_VARIANTS) {
      expect(phrase.split(' ').length).toBeLessThanOrEqual(12);
    }
  });

  it('nunca repite la frase anterior (azar real, 500 tiradas)', () => {
    let previous = pickBackchannel();
    for (let i = 0; i < 500; i++) {
      const next = pickBackchannel();
      expect(next).not.toBe(previous);
      expect(BACKCHANNEL_VARIANTS).toContain(next);
      previous = next;
    }
  });

  it('no repite aunque el azar devuelva siempre lo mismo', () => {
    for (const value of [0, 0.5, 0.999]) {
      const pick = createVariantPicker(BACKCHANNEL_VARIANTS, () => value);
      let previous = pick();
      for (let i = 0; i < 10; i++) {
        const next = pick();
        expect(next).not.toBe(previous);
        previous = next;
      }
    }
  });

  it('usa todas las variantes', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 100; i++) seen.add(pickBackchannel());
    expect(seen.size).toBe(BACKCHANNEL_VARIANTS.length);
  });

  it('es síncrono e inmediato (≤ 700 ms sin backend)', () => {
    const t0 = performance.now();
    pickBackchannel();
    expect(performance.now() - t0).toBeLessThan(50);
  });

  it('con una sola variante la devuelve siempre', () => {
    const pick = createVariantPicker(['Única']);
    expect([pick(), pick()]).toEqual(['Única', 'Única']);
  });
});
