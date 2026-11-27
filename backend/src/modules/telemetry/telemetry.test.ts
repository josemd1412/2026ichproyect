/**
 * Bandera verde de BE13 (telemetría conversacional) con `app.inject` y SQLite temporal.
 *
 * Cubre HU-26: criterio 1 (registro anonimizado con etapa del fallo, turnos, latencias y
 * confianza), criterio 2 (fallos por etapa y turnos promedio en el resumen) y criterio 3 (WER por
 * grupo y brecha ≤ 5 pp o problema registrado). También RNF-05 (p50/p90 por etapa) y RNF-09.
 */
import type { DraftResponse, TelemetryEventInput, TriageResult } from '@safemine/shared';
import type { FastifyInstance } from 'fastify';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runSeed } from '../../../prisma/seed/index';
import { buildApp } from '../../app';
import { loadConfig } from '../../config/env';
import { createPrismaClient, type PrismaClient } from '../../db/client';
import { BACKEND_DIR } from '../../db/database-url';
import { discoverModules } from '../../plugins/modules';
import { MockProvider, type LlmProvider } from '../llm-gateway';
import llmGateway from '../llm-gateway/routes';
import { onReportEvent, type ReportDomainEvent } from '../reports';
import reportRoutes from '../reports/routes';
import {
  recordTelemetry,
  SERVER_SESSION_PREFIX,
  STAGE_LLM_RETRY,
  STAGE_WER,
  type TelemetrySummary,
} from './index';
import telemetryRoutes from './routes';

const PRISMA_BIN = resolve(BACKEND_DIR, 'node_modules', '.bin', 'prisma');
const MODULES_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const NOW = new Date('2026-11-26T15:00:00.000Z');

function llmResult(partial: Partial<TriageResult> = {}): TriageResult {
  return {
    tipo: 'derrame',
    zona: 'Zona 3',
    ubicacion: 'chute',
    descripcion: 'Derrame de aceite cerca del chute',
    personasAfectadas: null,
    severidad: 'ambar',
    esEmergencia: false,
    confianza: 0.87,
    emocionInferida: 'calma',
    faltantes: [],
    ...partial,
  };
}

function event(partial: Partial<TelemetryEventInput> = {}): TelemetryEventInput {
  return {
    sesionAnonima: 'sesion-a',
    reportId: null,
    etapa: 'asr',
    fallo: false,
    latenciaMs: 320,
    turno: 1,
    confianza: 0.91,
    grupoAuditoria: null,
    en: '2026-11-20T10:00:00.000Z',
    ...partial,
  };
}

async function waitFor<T>(fn: () => Promise<T | null | undefined | false>, ms = 3000): Promise<T> {
  const start = Date.now();
  for (;;) {
    const value = await fn();
    if (value) return value;
    if (Date.now() - start > ms) throw new Error('Tiempo agotado esperando la condición');
    await new Promise((r) => setTimeout(r, 20));
  }
}

describe('Telemetría conversacional (BE13)', () => {
  let dir: string;
  let prisma: PrismaClient;
  let app: FastifyInstance;
  let mock = new MockProvider();
  const proxy: LlmProvider = {
    name: 'mock',
    model: '',
    completeJson: (input) => mock.completeJson(input),
    health: async () => true,
  };
  const tokens = { op: '', sup: '', hse: '', admin: '' };
  const auth = (token: string) => ({ authorization: `Bearer ${token}` });

  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), 'safemine-telemetry-'));
    const url = `file:${join(dir, 'test.db')}`;
    execFileSync(PRISMA_BIN, ['migrate', 'deploy'], {
      cwd: BACKEND_DIR,
      env: { ...process.env, DATABASE_URL: url },
      stdio: 'pipe',
    });
    prisma = createPrismaClient(url);
    await runSeed(prisma, () => {});
    const op = await prisma.user.findUniqueOrThrow({ where: { codigo: 'OP001' } });
    const sup = await prisma.user.findUniqueOrThrow({ where: { codigo: 'SUP001' } });
    const hse = await prisma.user.findUniqueOrThrow({ where: { codigo: 'HSE001' } });

    const config = loadConfig({
      NODE_ENV: 'test',
      JWT_SECRET: 'secreto-de-prueba',
      DATABASE_URL: url,
    });
    const noDir = join(dir, 'no-existe');
    app = await buildApp({
      config,
      modulesDir: noDir,
      staticDir: noDir,
      extraModules: [
        async (api) => {
          await api.register(llmGateway, { provider: proxy });
          await api.register(reportRoutes, { prisma, now: () => NOW });
          await api.register(telemetryRoutes, { prisma });
        },
      ],
    });
    await app.ready();
    tokens.op = app.jwt.sign({ sub: op.id, role: 'operario' });
    tokens.sup = app.jwt.sign({ sub: sup.id, role: 'supervisor' });
    tokens.hse = app.jwt.sign({ sub: hse.id, role: 'hse' });
    tokens.admin = app.jwt.sign({ sub: 'admin-ti', role: 'admin' });
  }, 60_000);

  afterAll(async () => {
    await app?.close();
    await prisma?.$disconnect();
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  const post = (payload: object, token = tokens.op) =>
    app.inject({ method: 'POST', url: '/api/telemetry', headers: auth(token), payload });

  const summary = async (query: string, token = tokens.hse) => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/telemetry/summary${query}`,
      headers: auth(token),
    });
    expect(res.statusCode, res.body).toBe(200);
    return res.json<TelemetrySummary>();
  };

  it('el registro automático encuentra el módulo telemetry', async () => {
    const names = (await discoverModules(MODULES_DIR)).map((m) => m.name);
    expect(names).toContain('telemetry');
  });

  describe('POST /api/telemetry', () => {
    it('guarda un evento válido sin datos personales y responde 202', async () => {
      const res = await post(event({ sesionAnonima: 'sesion-unico', latenciaMs: 410 }));
      expect(res.statusCode, res.body).toBe(202);
      expect(res.json()).toEqual({ aceptados: 1 });

      const rows = await prisma.telemetryEvent.findMany({
        where: { sesionAnonima: 'sesion-unico' },
      });
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ etapa: 'asr', latenciaMs: 410, turno: 1, confianza: 0.91 });
      // La fila no tiene columnas de usuario, IP ni transcripción.
      expect(Object.keys(rows[0]!).sort()).toEqual(
        [
          'bargeIn',
          'confianza',
          'en',
          'etapa',
          'fallo',
          'grupoAuditoria',
          'id',
          'latenciaMs',
          'reportId',
          'sesionAnonima',
          'turno',
        ].sort(),
      );
    });

    it('guarda un lote válido', async () => {
      const eventos = [
        event({ sesionAnonima: 'sesion-lote', turno: 1 }),
        event({ sesionAnonima: 'sesion-lote', turno: 2, etapa: 'llm', fallo: true }),
        event({ sesionAnonima: 'sesion-lote', turno: 2, etapa: 'logica', bargeIn: true }),
      ];
      const res = await post({ eventos });
      expect(res.statusCode, res.body).toBe(202);
      expect(res.json()).toEqual({ aceptados: 3 });
      expect(await prisma.telemetryEvent.count({ where: { sesionAnonima: 'sesion-lote' } })).toBe(
        3,
      );
    });

    it.each([
      ['userId', { userId: 'u-123' }],
      ['nombre', { nombre: 'Juan Quispe' }],
      ['transcripcion', { transcripcion: 'hay un derrame' }],
    ])('rechaza un evento con el campo personal "%s" y no guarda nada', async (_campo, extra) => {
      const sesion = `sesion-rechazo-${_campo}`;
      const res = await post({
        eventos: [
          event({ sesionAnonima: sesion }),
          { ...event({ sesionAnonima: sesion }), ...extra },
        ],
      });
      expect(res.statusCode).toBe(400);
      expect(await prisma.telemetryEvent.count({ where: { sesionAnonima: sesion } })).toBe(0);

      const suelto = await post({ ...event({ sesionAnonima: sesion }), ...extra });
      expect(suelto.statusCode).toBe(400);
      expect(await prisma.telemetryEvent.count({ where: { sesionAnonima: sesion } })).toBe(0);
    });

    it('rechaza un lote de más de 100 eventos', async () => {
      const eventos = Array.from({ length: 101 }, () => event({ sesionAnonima: 'sesion-grande' }));
      expect((await post({ eventos })).statusCode).toBe(400);
      expect(await prisma.telemetryEvent.count({ where: { sesionAnonima: 'sesion-grande' } })).toBe(
        0,
      );
    });

    it('exige autenticación (401)', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/telemetry', payload: event() });
      expect(res.statusCode).toBe(401);
    });

    it('anula un reportId desconocido en lugar de fallar', async () => {
      const res = await post(event({ sesionAnonima: 'sesion-offline', reportId: 'no-existe' }));
      expect(res.statusCode, res.body).toBe(202);
      const row = await prisma.telemetryEvent.findFirstOrThrow({
        where: { sesionAnonima: 'sesion-offline' },
      });
      expect(row.reportId).toBeNull();
    });

    it('calcula el WER de werMuestra y descarta los textos', async () => {
      const res = await post(
        event({
          sesionAnonima: 'sesion-wer-texto',
          grupoAuditoria: 'selva-f',
          werMuestra: { referencia: 'derrame en la zona tres', hipotesis: 'derrame en zona tren' },
        }),
      );
      expect(res.statusCode, res.body).toBe(202);
      const rows = await prisma.telemetryEvent.findMany({
        where: { sesionAnonima: 'sesion-wer-texto' },
      });
      expect(rows.map((r) => r.etapa).sort()).toEqual(['asr', STAGE_WER]);
      expect(rows.find((r) => r.etapa === STAGE_WER)!.confianza).toBeCloseTo(2 / 5);
      expect(JSON.stringify(rows)).not.toMatch(/derrame|tren/);
    });

    it('rechaza el WER fuera de una sesión de auditoría o en otra etapa', async () => {
      expect((await post(event({ wer: 0.1 }))).statusCode).toBe(400);
      expect((await post(event({ wer: 0.1, etapa: 'llm', grupoAuditoria: 'g' }))).statusCode).toBe(
        400,
      );
      expect(
        (
          await post(
            event({
              wer: 0.1,
              grupoAuditoria: 'g',
              werMuestra: { referencia: 'a', hipotesis: 'a' },
            }),
          )
        ).statusCode,
      ).toBe(400);
    });

    it('recordTelemetry registra eventos desde otro módulo y valida el esquema estricto', async () => {
      await recordTelemetry(event({ sesionAnonima: 'sesion-interna', etapa: 'logica' }), {
        prisma,
      });
      expect(
        await prisma.telemetryEvent.count({ where: { sesionAnonima: 'sesion-interna' } }),
      ).toBe(1);
      await expect(
        recordTelemetry({ ...event(), userId: 'x' } as TelemetryEventInput, { prisma }),
      ).rejects.toThrow(/formato/);
    });
  });

  describe('telemetría del triage (listener de `creado`)', () => {
    it('registra la latencia del LLM y de la lógica, la confianza y el respaldo por reglas', async () => {
      const creados: ReportDomainEvent<'creado'>[] = [];
      const off = onReportEvent('creado', (e) => {
        creados.push(e);
      });
      try {
        // 1. El LLM responde bien.
        mock = new MockProvider({ responses: [llmResult()] });
        const ok = await app.inject({
          method: 'POST',
          url: '/api/reports/draft',
          headers: auth(tokens.op),
          payload: { texto: 'Derrame de aceite en zona 3 cerca del chute' },
        });
        expect(ok.statusCode, ok.body).toBe(200);
        const okId = ok.json<DraftResponse>().report.id;

        // 2. El LLM devuelve dos salidas inválidas: 1 reintento y respaldo por reglas.
        mock = new MockProvider({ responses: [{ basura: true }, { basura: true }] });
        const fallback = await app.inject({
          method: 'POST',
          url: '/api/reports/draft',
          headers: auth(tokens.op),
          payload: { texto: 'Hay un derrame de aceite en la zona 2' },
        });
        expect(fallback.statusCode, fallback.body).toBe(200);
        const fbId = fallback.json<DraftResponse>().report.id;

        const okRows = await waitFor(async () => {
          const rows = await prisma.telemetryEvent.findMany({ where: { reportId: okId } });
          return rows.length >= 2 && rows;
        });
        const okTelemetry = creados.find((e) => e.reportId === okId)!.telemetria;
        const llm = okRows.find((r) => r.etapa === 'llm')!;
        const logica = okRows.find((r) => r.etapa === 'logica')!;
        expect(llm.sesionAnonima.startsWith(SERVER_SESSION_PREFIX)).toBe(true);
        expect(llm.sesionAnonima).not.toContain(ok.json<DraftResponse>().report.autorId!);
        expect(llm).toMatchObject({
          fallo: false,
          latenciaMs: Math.round(okTelemetry.latenciaLlmMs),
          confianza: 0.87,
          turno: null,
        });
        expect(logica.latenciaMs).toBe(
          Math.max(0, Math.round(okTelemetry.latenciaMs - okTelemetry.latenciaLlmMs)),
        );
        expect(logica.fallo).toBe(false);

        const fbRows = await waitFor(async () => {
          const rows = await prisma.telemetryEvent.findMany({ where: { reportId: fbId } });
          return rows.length >= 3 && rows;
        });
        const fbTelemetry = creados.find((e) => e.reportId === fbId)!.telemetria;
        expect(fbTelemetry.fuente).toBe('reglas');
        expect(fbTelemetry.reintentos).toBe(1);
        expect(fbRows.find((r) => r.etapa === 'llm')).toMatchObject({
          fallo: true,
          confianza: null,
        });
        expect(fbRows.filter((r) => r.etapa === STAGE_LLM_RETRY)).toHaveLength(1);

        const s = await summary('?from=2026-11-26&to=2026-11-26');
        expect(s.respaldoReglasPct).toBe(50);
        expect(s.reintentosLlm).toBe(1);
        expect(s.fallosPorEtapa.find((f) => f.etapa === 'llm')).toEqual({
          etapa: 'llm',
          fallos: 1,
          total: 2,
        });
      } finally {
        off();
      }
    });
  });

  describe('GET /api/telemetry/summary', () => {
    beforeAll(async () => {
      const day = '2026-01-10T12:00:00.000Z';
      // 10 eventos ASR con latencias 100…1000. Sesión 1: turnos 1, 2, 3; sesión 2: turno 1.
      const turnos = [1, 1, 2, 2, 3, 3, 1, 1, 1, 1];
      const eventos: TelemetryEventInput[] = turnos.map((turno, i) =>
        event({
          sesionAnonima: i < 6 ? 'resumen-s1' : 'resumen-s2',
          turno,
          latenciaMs: (i + 1) * 100,
          fallo: i === 0 || i === 7,
          en: day,
        }),
      );
      eventos.push(
        event({
          sesionAnonima: 'resumen-s1',
          etapa: 'logica',
          turno: 3,
          latenciaMs: 40,
          fallo: true,
          en: day,
        }),
        // Barge-in: cuenta aparte, no en fallos ni latencias de la lógica.
        event({
          sesionAnonima: 'resumen-s2',
          etapa: 'logica',
          turno: 1,
          latenciaMs: 5000,
          bargeIn: true,
          en: day,
        }),
      );
      // Auditoría de equidad (otro día): costa-f = 0.15, sierra-m = (0.5 + 0.3) / 2 = 0.4.
      const audit = '2026-01-11T12:00:00.000Z';
      eventos.push(
        event({ sesionAnonima: 'aud-1', grupoAuditoria: 'costa-f', wer: 0.1, en: audit }),
        event({ sesionAnonima: 'aud-1', grupoAuditoria: 'costa-f', wer: 0.2, turno: 2, en: audit }),
        event({
          sesionAnonima: 'aud-2',
          grupoAuditoria: 'sierra-m',
          werMuestra: { referencia: 'el gato come pescado', hipotesis: 'el pato come' },
          en: audit,
        }),
        event({
          sesionAnonima: 'aud-2',
          grupoAuditoria: 'sierra-m',
          wer: 0.3,
          turno: 2,
          en: audit,
        }),
      );
      const res = await post({ eventos });
      expect(res.statusCode, res.body).toBe(202);
    });

    it('calcula p50/p90, fallos por etapa, turnos promedio y barge-in con datos conocidos', async () => {
      const s = await summary('?from=2026-01-10&to=2026-01-10');
      expect(s.desde).toBe('2026-01-10');
      expect(s.totalEventos).toBe(12);
      expect(s.totalDialogos).toBe(2);
      expect(s.turnosPromedioPorDialogo).toBe(2);
      expect(s.fallosPorEtapa).toEqual([
        { etapa: 'asr', fallos: 2, total: 10 },
        { etapa: 'llm', fallos: 0, total: 0 },
        { etapa: 'logica', fallos: 1, total: 1 },
      ]);
      expect(s.latenciaP90Ms).toEqual([
        { etapa: 'asr', p90: 900 },
        { etapa: 'llm', p90: null },
        { etapa: 'logica', p90: 40 },
      ]);
      expect(s.latenciaP50Ms.find((l) => l.etapa === 'asr')?.p50).toBe(500);
      expect(s.bargeIns).toBe(1);
      expect(s.respaldoReglasPct).toBeNull();
      expect(s.werPorGrupo).toEqual([]);
    });

    it('calcula el WER por grupo y registra la brecha > 5 pp como problema (RNF-20)', async () => {
      const s = await summary('?from=2026-01-11&to=2026-01-11');
      expect(s.werPorGrupo).toEqual([
        { grupo: 'costa-f', wer: 0.15, muestras: 2 },
        { grupo: 'sierra-m', wer: 0.4, muestras: 2 },
      ]);
      expect(s.equidadWer.brechaPp).toBe(25);
      expect(s.equidadWer.cumple).toBe(false);
      expect(s.equidadWer.problema).toMatch(/sierra-m/);
      // Las muestras de WER no se cuentan como eventos extra.
      expect(s.totalEventos).toBe(4);
    });

    it('el periodo abarca varios días', async () => {
      const s = await summary('?from=2026-01-10&to=2026-01-11');
      expect(s.totalEventos).toBe(16);
      expect(s.werPorGrupo).toHaveLength(2);
    });

    it('el admin también accede; operario y supervisor reciben 403; sin token, 401', async () => {
      await summary('', tokens.admin);
      for (const token of [tokens.op, tokens.sup]) {
        const res = await app.inject({
          method: 'GET',
          url: '/api/telemetry/summary',
          headers: auth(token),
        });
        expect(res.statusCode).toBe(403);
      }
      const anon = await app.inject({ method: 'GET', url: '/api/telemetry/summary' });
      expect(anon.statusCode).toBe(401);
    });

    it('rechaza un periodo invertido', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/api/telemetry/summary?from=2026-02-01&to=2026-01-01',
        headers: auth(tokens.hse),
      });
      expect(res.statusCode).toBe(400);
      const malformado = await app.inject({
        method: 'GET',
        url: '/api/telemetry/summary?from=ayer',
        headers: auth(tokens.hse),
      });
      expect(malformado.statusCode).toBe(400);
      expect(malformado.json()).toMatchObject({ error: 'periodo_invalido' });
    });
  });
});
