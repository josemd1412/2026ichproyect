import { describe, expect, expectTypeOf, it } from 'vitest';
import {
  apiContract,
  buildPath,
  type EndpointBody,
  type EndpointQuery,
  type EndpointResponse,
} from './contract.js';
import {
  AnalyticsQuery,
  AssignRequest,
  AuthPinRequest,
  DraftRequest,
  HealthResponse,
  MyReportsQuery,
  ProfilePatchRequest,
  ReportPatchRequest,
  TelemetryRequest,
  VoidRequest,
} from './schemas.js';
import { reportValido } from '../testing/fixtures.js';

describe('apiContract', () => {
  const endpoints = Object.entries(apiContract);

  it('cubre todas las rutas de la arquitectura §8', () => {
    const rutas = new Set(endpoints.map(([, e]) => `${e.method} ${e.path}`));
    const esperadas = [
      'POST /api/auth/pin',
      'POST /api/auth/qr',
      'GET /api/me/profile',
      'PATCH /api/me/profile',
      'POST /api/reports/draft',
      'PATCH /api/reports/:id',
      'POST /api/reports/:id/confirm',
      'POST /api/reports/:id/undo',
      'POST /api/reports/emergency',
      'GET /api/reports',
      'GET /api/zones',
      'GET /api/rooms/:id/reports',
      'POST /api/reports/:id/ack',
      'POST /api/reports/:id/assign',
      'POST /api/reports/:id/close',
      'POST /api/reports/:id/void',
      'POST /api/reports/:id/recognize',
      'GET /api/analytics',
      'GET /api/analytics/export.csv',
      'GET /api/protocols',
      'POST /api/protocols',
      'PATCH /api/protocols/:id',
      'DELETE /api/protocols/:id',
      'GET /api/vocab',
      'POST /api/vocab',
      'PATCH /api/vocab/:id',
      'DELETE /api/vocab/:id',
      'POST /api/stt',
      'POST /api/telemetry',
      'GET /api/telemetry/summary',
      'GET /api/health',
    ];
    for (const r of esperadas) expect(rutas, r).toContain(r);
  });

  it('no repite método + ruta', () => {
    const claves = endpoints.map(([, e]) => `${e.method} ${e.path}`);
    expect(new Set(claves).size).toBe(claves.length);
  });

  it('toda ruta con :id declara el esquema de params', () => {
    for (const [nombre, e] of endpoints) {
      if (e.path.includes(':')) expect('params' in e, nombre).toBe(true);
    }
  });

  it('restringe los catálogos, analytics y el resumen de telemetría a HSE', () => {
    expect(apiContract.analytics.access).toEqual(['hse', 'admin']);
    expect(apiContract.createProtocol.access).toEqual(['hse']);
    expect(apiContract.telemetrySummary.access).toEqual(['hse', 'admin']);
    expect(apiContract.health.access).toBe('publico');
  });
});

describe('esquemas de request', () => {
  it('AuthPinRequest exige un PIN de 4 dígitos', () => {
    expect(AuthPinRequest.safeParse({ userId: 'u1', pin: '1234' }).success).toBe(true);
    expect(AuthPinRequest.safeParse({ userId: 'u1', pin: '123' }).success).toBe(false);
    expect(AuthPinRequest.safeParse({ userId: 'u1', pin: '12a4' }).success).toBe(false);
  });

  it('DraftRequest exige texto no vacío', () => {
    expect(DraftRequest.safeParse({ texto: 'derrame en zona 3', zonaActual: 'z3' }).success).toBe(
      true,
    );
    expect(DraftRequest.safeParse({ texto: '   ' }).success).toBe(false);
    expect(DraftRequest.safeParse({}).success).toBe(false);
  });

  it('ReportPatchRequest acepta un solo campo y rechaza el body vacío', () => {
    expect(ReportPatchRequest.safeParse({ zonaId: 'z4' }).success).toBe(true);
    expect(ReportPatchRequest.safeParse({}).success).toBe(false);
    expect(ReportPatchRequest.safeParse({ tipo: 'inundacion' }).success).toBe(false);
  });

  it('ProfilePatchRequest valida el tema y rangos de voz', () => {
    expect(ProfilePatchRequest.safeParse({ tema: 'sol' }).success).toBe(true);
    expect(ProfilePatchRequest.safeParse({ tema: 'azul' }).success).toBe(false);
    expect(ProfilePatchRequest.safeParse({ ttsVolume: 2 }).success).toBe(false);
    expect(ProfilePatchRequest.safeParse({}).success).toBe(false);
  });

  it('AssignRequest y VoidRequest validan sus campos', () => {
    expect(AssignRequest.safeParse({ responsable: 'Ana', accion: 'Limpiar' }).success).toBe(true);
    expect(AssignRequest.safeParse({ responsable: '', accion: 'Limpiar' }).success).toBe(false);
    expect(VoidRequest.safeParse({ motivo: 'falsa_alarma' }).success).toBe(true);
    expect(VoidRequest.safeParse({ motivo: 'aburrido' }).success).toBe(false);
  });

  it('changeSeverity (EVF.6) exige una severidad válida y es solo de supervisión', () => {
    const { body, access, method, path } = apiContract.changeSeverity;
    expect(`${method} ${path}`).toBe('PATCH /api/reports/:id/severity');
    expect(access).toEqual(['supervisor', 'hse']);
    expect(body.safeParse({ severidadFinal: 'rojo', nota: 'Hay gas' }).success).toBe(true);
    expect(body.safeParse({ severidadFinal: 'morado' }).success).toBe(false);
    expect(body.safeParse({}).success).toBe(false);
  });

  it('MyReportsQuery convierte mine=1 en booleano', () => {
    expect(MyReportsQuery.parse({ mine: '1' })).toEqual({ mine: true });
    expect(MyReportsQuery.parse({ mine: 'false' })).toEqual({ mine: false });
    expect(MyReportsQuery.safeParse({ mine: 'si' }).success).toBe(false);
  });

  it('AnalyticsQuery exige fechas ISO', () => {
    expect(AnalyticsQuery.safeParse({ from: '2026-11-01', to: '2026-11-30' }).success).toBe(true);
    expect(AnalyticsQuery.safeParse({ from: '01/11/2026', to: '2026-11-30' }).success).toBe(false);
  });

  it('TelemetryRequest acepta 1 a 100 eventos', () => {
    const e = {
      sesionAnonima: 's1',
      reportId: null,
      etapa: 'llm',
      fallo: true,
      latenciaMs: 8000,
      turno: 2,
      confianza: null,
      grupoAuditoria: null,
      en: '2026-11-26T10:00:00Z',
    };
    expect(TelemetryRequest.safeParse({ eventos: [e] }).success).toBe(true);
    expect(TelemetryRequest.safeParse({ eventos: [] }).success).toBe(false);
    expect(TelemetryRequest.safeParse({ eventos: Array(101).fill(e) }).success).toBe(false);
  });
});

describe('esquemas de response', () => {
  it('confirmReport valida reconocimiento y ventana de deshacer', () => {
    const ok = apiContract.confirmReport.response.safeParse({
      report: { ...reportValido, estado: 'ENVIADO' },
      reconocimiento: { mensaje: 'Gracias', racha: 3, insigniasNuevas: [] },
      deshacerHasta: '2026-11-26T10:00:10Z',
    });
    expect(ok.success).toBe(true);
  });

  it('HealthResponse rechaza un proveedor de LLM desconocido', () => {
    const base = { status: 'ok', db: 'ok', llm: { provider: 'mock', status: 'unknown' } };
    expect(HealthResponse.safeParse(base).success).toBe(true);
    expect(
      HealthResponse.safeParse({ ...base, llm: { provider: 'gpt', status: 'ok' } }).success,
    ).toBe(false);
    expect(HealthResponse.safeParse({ ...base, status: 'degraded', db: 'down' }).success).toBe(
      true,
    );
  });
});

describe('tipos derivados del contrato', () => {
  it('infieren body, query y response', () => {
    expectTypeOf<EndpointBody<'createDraft'>>().toHaveProperty('texto');
    expectTypeOf<EndpointBody<'getProfile'>>().toEqualTypeOf<undefined>();
    expectTypeOf<EndpointQuery<'listReports'>['mine']>().toEqualTypeOf<boolean | undefined>();
    expectTypeOf<EndpointResponse<'health'>>().toHaveProperty('llm');
  });
});

describe('buildPath', () => {
  it('sustituye y codifica los parámetros', () => {
    expect(buildPath(apiContract.confirmReport.path, { id: 'a b' })).toBe(
      '/api/reports/a%20b/confirm',
    );
  });

  it('lanza un error si falta un parámetro', () => {
    expect(() => buildPath('/api/reports/:id')).toThrow(/id/);
  });
});
