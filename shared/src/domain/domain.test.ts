import { describe, expect, it } from 'vitest';
import { REPORT_STATES } from './enums.js';
import { canTransition, FINAL_REPORT_STATES } from './report-state.js';
import { confirmationMode, confirmationModeFor } from './confirmation.js';

describe('canTransition', () => {
  it('acepta el flujo principal BORRADOR → ENVIADO → RECIBIDO → EN_ATENCION → CERRADO', () => {
    expect(canTransition('BORRADOR', 'ENVIADO')).toBe(true);
    expect(canTransition('ENVIADO', 'RECIBIDO')).toBe(true);
    expect(canTransition('RECIBIDO', 'EN_ATENCION')).toBe(true);
    expect(canTransition('EN_ATENCION', 'CERRADO')).toBe(true);
  });

  it('permite ANULADO desde cualquier estado no final', () => {
    for (const from of ['BORRADOR', 'ENVIADO', 'RECIBIDO', 'EN_ATENCION'] as const) {
      expect(canTransition(from, 'ANULADO')).toBe(true);
    }
  });

  it('no permite salir de CERRADO ni de ANULADO', () => {
    for (const from of FINAL_REPORT_STATES) {
      for (const to of REPORT_STATES) expect(canTransition(from, to)).toBe(false);
    }
    expect(canTransition('CERRADO', 'ANULADO')).toBe(false);
  });

  it('rechaza saltos, retrocesos y transiciones a sí mismo', () => {
    expect(canTransition('BORRADOR', 'RECIBIDO')).toBe(false);
    expect(canTransition('ENVIADO', 'CERRADO')).toBe(false);
    expect(canTransition('RECIBIDO', 'ENVIADO')).toBe(false);
    expect(canTransition('ENVIADO', 'ENVIADO')).toBe(false);
  });
});

describe('confirmationMode (guía de voz §4)', () => {
  it('emergencia → ninguna, sin importar severidad ni confianza', () => {
    expect(confirmationMode('rojo', 0.2, { esEmergencia: true })).toBe('ninguna');
    expect(confirmationMode('verde', 0.95, { esEmergencia: true, faltantes: ['zona'] })).toBe(
      'ninguna',
    );
  });

  it('confianza < 0.6 → aclaración', () => {
    expect(confirmationMode('verde', 0.59)).toBe('aclaracion');
    expect(confirmationMode('ambar', 0.3)).toBe('aclaracion');
    expect(confirmationMode('rojo', 0)).toBe('aclaracion');
  });

  it('con campos faltantes → aclaración aunque la confianza sea alta', () => {
    expect(confirmationMode('verde', 0.9, { faltantes: ['zona'] })).toBe('aclaracion');
  });

  it('verde con confianza ≥ 0.8 → implícita (límite incluido)', () => {
    expect(confirmationMode('verde', 0.8)).toBe('implicita');
    expect(confirmationMode('verde', 1)).toBe('implicita');
  });

  it('verde entre 0.6 y 0.8 → explícita (0.6 incluido)', () => {
    expect(confirmationMode('verde', 0.6)).toBe('explicita');
    expect(confirmationMode('verde', 0.79)).toBe('explicita');
  });

  it('ámbar y rojo con confianza ≥ 0.6 → explícita', () => {
    expect(confirmationMode('ambar', 0.95)).toBe('explicita');
    expect(confirmationMode('rojo', 0.7)).toBe('explicita');
    expect(confirmationMode('rojo', 0.99)).toBe('explicita');
  });

  it('confianza NaN se trata como baja', () => {
    expect(confirmationMode('verde', Number.NaN)).toBe('aclaracion');
  });

  it('confirmationModeFor aplica la regla a un TriageResult', () => {
    expect(
      confirmationModeFor({
        severidad: 'verde',
        confianza: 0.9,
        esEmergencia: false,
        faltantes: [],
      }),
    ).toBe('implicita');
    expect(
      confirmationModeFor({ severidad: 'rojo', confianza: 0.4, esEmergencia: true, faltantes: [] }),
    ).toBe('ninguna');
  });
});
