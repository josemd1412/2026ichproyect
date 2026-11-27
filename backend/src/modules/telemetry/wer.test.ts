import { describe, expect, it } from 'vitest';
import { percentile, summarizeTelemetry, type StoredTelemetryRow } from './summary';
import { normalizeWords, wordEditDistance, wordErrorRate } from './wer';

describe('wordErrorRate (RNF-20)', () => {
  it.each([
    ['iguales', 'el gato come pescado', 'el gato come pescado', 0],
    ['una sustitución', 'el gato come pescado', 'el pato come pescado', 1 / 4],
    ['un borrado', 'el gato come pescado', 'el gato pescado', 1 / 4],
    ['una inserción', 'el gato come pescado', 'el gato si come pescado', 1 / 4],
    ['ejemplo clásico', 'the cat sat on the mat', 'the cat sit on mat', 2 / 6],
    ['todo distinto', 'uno dos tres', 'cuatro cinco seis', 1],
    ['hipótesis vacía', 'uno dos tres', '', 1],
    ['más inserciones que palabras', 'hola', 'hola que tal amigo', 3],
  ])('%s', (_caso, ref, hyp, esperado) => {
    expect(wordErrorRate(ref, hyp)).toBeCloseTo(esperado, 10);
  });

  it('ignora tildes, mayúsculas y puntuación, pero conserva la ñ', () => {
    expect(
      wordErrorRate('¿Está el camión en la Zona Tres?', 'esta el camion en la zona tres'),
    ).toBe(0);
    expect(wordErrorRate('pingüino', 'pinguino')).toBe(0);
    expect(wordErrorRate('el año', 'el ano')).toBe(1 / 2);
    // ñ descompuesta (n + tilde combinable) equivale a la precompuesta.
    expect(wordErrorRate('año', 'año')).toBe(0);
  });

  it('referencia vacía', () => {
    expect(wordErrorRate('', '')).toBe(0);
    expect(wordErrorRate('¡!', 'hola')).toBe(1);
  });

  it('normalizeWords y wordEditDistance', () => {
    expect(normalizeWords('  Derrame,   ZONA 3. ')).toEqual(['derrame', 'zona', '3']);
    expect(wordEditDistance(['a', 'b', 'c'], ['a', 'c', 'd'])).toBe(2);
  });
});

describe('percentile (nearest rank)', () => {
  it('p50 y p90 de 1…10', () => {
    const values = [10, 1, 9, 2, 8, 3, 7, 4, 6, 5];
    expect(percentile(values, 50)).toBe(5);
    expect(percentile(values, 90)).toBe(9);
    expect(percentile([42], 90)).toBe(42);
    expect(percentile([], 90)).toBeNull();
  });
});

describe('summarizeTelemetry', () => {
  const row = (partial: Partial<StoredTelemetryRow>): StoredTelemetryRow => ({
    sesionAnonima: 's',
    reportId: null,
    etapa: 'asr',
    fallo: false,
    latenciaMs: 100,
    turno: 1,
    confianza: null,
    bargeIn: null,
    grupoAuditoria: null,
    ...partial,
  });

  it('brecha de WER ≤ 5 pp: cumple y no registra problema', () => {
    const s = summarizeTelemetry([
      row({ etapa: 'asr_wer', grupoAuditoria: 'costa', confianza: 0.1 }),
      row({ etapa: 'asr_wer', grupoAuditoria: 'selva', confianza: 0.14 }),
    ]);
    expect(s.equidadWer).toMatchObject({ brechaPp: 4, cumple: true, problema: null });
    expect(s.totalEventos).toBe(0);
  });

  it('turnos por diálogo: agrupa por sesión y reporte, y excluye al servidor', () => {
    const s = summarizeTelemetry([
      row({ sesionAnonima: 'a', reportId: 'r1', turno: 1 }),
      row({ sesionAnonima: 'a', reportId: 'r1', turno: 2 }),
      row({ sesionAnonima: 'a', reportId: 'r2', turno: 1 }),
      row({ sesionAnonima: 'servidor:x', reportId: 'r2', turno: null, etapa: 'llm' }),
    ]);
    expect(s.totalDialogos).toBe(2);
    expect(s.turnosPromedioPorDialogo).toBe(1.5);
    expect(s.respaldoReglasPct).toBe(0);
  });
});
