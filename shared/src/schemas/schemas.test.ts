import { describe, expect, it } from 'vitest';
import { TriageResult } from './triage.js';
import { Report, TelemetryEventInput } from './entities.js';
import { reportValido, triageValido } from '../testing/fixtures.js';

describe('TriageResult', () => {
  it('acepta un resultado válido', () => {
    expect(TriageResult.safeParse(triageValido).success).toBe(true);
  });

  it('acepta zona null y faltantes (el asistente pregunta la zona)', () => {
    const r = TriageResult.safeParse({ ...triageValido, zona: null, faltantes: ['zona'] });
    expect(r.success).toBe(true);
  });

  it.each([
    ['tipo desconocido', { tipo: 'inundacion' }],
    ['severidad inválida', { severidad: 'naranja' }],
    ['confianza > 1', { confianza: 1.2 }],
    ['confianza < 0', { confianza: -0.1 }],
    ['descripción > 500', { descripcion: 'x'.repeat(501) }],
    ['personas negativas', { personasAfectadas: -1 }],
    ['personas no enteras', { personasAfectadas: 1.5 }],
    ['emoción inválida', { emocionInferida: 'alegria' }],
    ['faltante inválido', { faltantes: ['ubicacion'] }],
  ])('rechaza %s', (_caso, cambio) => {
    expect(TriageResult.safeParse({ ...triageValido, ...cambio }).success).toBe(false);
  });

  it('rechaza si falta un campo obligatorio', () => {
    const { esEmergencia: _omitido, ...sinEmergencia } = triageValido;
    expect(TriageResult.safeParse(sinEmergencia).success).toBe(false);
  });
});

describe('Report', () => {
  it('acepta un reporte válido', () => {
    expect(Report.safeParse(reportValido).success).toBe(true);
  });

  it('rechaza estado y fecha inválidos', () => {
    expect(Report.safeParse({ ...reportValido, estado: 'PENDIENTE' }).success).toBe(false);
    expect(Report.safeParse({ ...reportValido, creadoEn: 'ayer' }).success).toBe(false);
  });
});

describe('TelemetryEventInput', () => {
  const evento = {
    sesionAnonima: 's-abc',
    reportId: null,
    etapa: 'asr',
    fallo: false,
    latenciaMs: 420,
    turno: 1,
    confianza: 0.9,
    grupoAuditoria: null,
    en: '2026-11-26T10:00:00Z',
  };

  it('acepta un evento anónimo válido', () => {
    expect(TelemetryEventInput.safeParse(evento).success).toBe(true);
    expect(TelemetryEventInput.safeParse({ ...evento, bargeIn: true }).success).toBe(true);
  });

  it('rechaza identificadores personales (campos extra) por privacidad', () => {
    expect(TelemetryEventInput.safeParse({ ...evento, userId: 'u1' }).success).toBe(false);
  });

  it('rechaza etapa desconocida y latencia negativa', () => {
    expect(TelemetryEventInput.safeParse({ ...evento, etapa: 'tts' }).success).toBe(false);
    expect(TelemetryEventInput.safeParse({ ...evento, latenciaMs: -5 }).success).toBe(false);
  });
});
