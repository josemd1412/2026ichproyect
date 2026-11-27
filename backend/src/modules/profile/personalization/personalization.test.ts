/**
 * Bandera verde de BE9 (personalización continua) con `app.inject`, SQLite temporal (migración +
 * seed) y `MockProvider`. Cubre HU-11 (criterios 1, 2 y 4), HU-12 (criterios 1 y 4), RF-16, RF-17,
 * RNF-09 y CU-12 (incluido el flujo alterno 1a).
 */
import type { DraftResponse, EndpointResponse, TriageResult } from '@safemine/shared';

type VocabListResponse = EndpointResponse<'listMyVocab'>;
import type { FastifyInstance } from 'fastify';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { runSeed } from '../../../../prisma/seed/index';
import { buildApp } from '../../../app';
import { loadConfig } from '../../../config/env';
import { createPrismaClient, type PrismaClient } from '../../../db/client';
import { BACKEND_DIR } from '../../../db/database-url';
import { hashPin } from '../../../db/pin';
import { discoverModules } from '../../../plugins/modules';
import { MockProvider, type LlmProvider } from '../../llm-gateway';
import llmGateway from '../../llm-gateway/routes';
import reportRoutes from '../../reports/routes';
import {
  detectDeclaredEmotions,
  extractPairs,
  getVocabularyContext,
  peakUsageHour,
  personalizationRoutes,
} from './index';

const PRISMA_BIN = resolve(BACKEND_DIR, 'node_modules', '.bin', 'prisma');
const MODULES_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
/** 10:00 en Lima (UTC−5). */
const NOW = new Date('2026-11-26T15:00:00.000Z');

function llmResult(partial: Partial<TriageResult>): TriageResult {
  return {
    tipo: 'derrame',
    zona: 'Zona 3',
    ubicacion: 'chute',
    descripcion: 'Derrame de aceite cerca del chut',
    personasAfectadas: null,
    severidad: 'ambar',
    esEmergencia: false,
    confianza: 0.9,
    emocionInferida: null,
    faltantes: [],
    ...partial,
  };
}

/** Deja correr los listeners del bus (las rutas no esperan a los listeners). */
const settle = () => new Promise((r) => setTimeout(r, 150));

describe('extracción de pares y emociones (unidad)', () => {
  it('saca el término corregido de la descripción y de la transcripción', () => {
    expect(
      extractPairs(
        {
          campo: 'descripcion',
          anterior: 'Derrame cerca del chut',
          nuevo: 'Derrame cerca del chute',
        },
        'derrame cerca del chut',
      ),
    ).toEqual([{ anterior: 'chut', nuevo: 'chute' }]);
    // El LLM reescribió la descripción: el término sale comparando con la transcripción.
    expect(
      extractPairs(
        { campo: 'descripcion', anterior: 'Hay aceite derramado', nuevo: 'Aceite en la tolva' },
        'hay aceite en la tolba',
      ),
    ).toContainEqual({ anterior: 'tolba', nuevo: 'tolva' });
    // Ni las reescrituras completas ni otros campos.
    expect(
      extractPairs({ campo: 'descripcion', anterior: 'Derrame', nuevo: 'Cable pelado' }, 'derrame'),
    ).toEqual([]);
    expect(extractPairs({ campo: 'tipo', anterior: 'derrame', nuevo: 'gas' }, 'x')).toEqual([]);
  });

  it('detecta emociones declaradas y respeta la negación', () => {
    expect(detectDeclaredEmotions('Estoy nervioso, hay un derrame')).toEqual(['estres']);
    expect(detectDeclaredEmotions('estoy apurado')).toEqual(['apuro']);
    expect(detectDeclaredEmotions('Tengo miedo, se cayó una roca')).toEqual(['miedo']);
    expect(detectDeclaredEmotions('no estoy nervioso, solo aviso')).toEqual([]);
    expect(detectDeclaredEmotions('derrame de aceite en zona 3')).toEqual([]);
  });

  it('calcula la franja de mayor uso', () => {
    expect(peakUsageHour({ '07': 3, '14': 5, '22': 1 })).toBe('14');
    expect(peakUsageHour({})).toBeNull();
  });
});

describe('Personalización continua (BE9)', () => {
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
  const useLlm = (...responses: unknown[]) => {
    mock = new MockProvider({ responses });
    return mock;
  };

  const ids = { op1: '', op2: '', op3: '', op4: '' };
  const tokens = { op1: '', op2: '', op3: '', op4: '' };
  const auth = (token: string) => ({ authorization: `Bearer ${token}` });

  async function setProfile(userId: string, data: Record<string, unknown>) {
    await prisma.profile.update({ where: { userId }, data });
  }

  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), 'safemine-personalization-'));
    const url = `file:${join(dir, 'test.db')}`;
    execFileSync(PRISMA_BIN, ['migrate', 'deploy'], {
      cwd: BACKEND_DIR,
      env: { ...process.env, DATABASE_URL: url },
      stdio: 'pipe',
    });
    prisma = createPrismaClient(url);
    await runSeed(prisma, () => {});

    const op1 = await prisma.user.findUniqueOrThrow({ where: { codigo: 'OP001' } });
    ids.op1 = op1.id;
    for (const [key, codigo] of [
      ['op2', 'OP902'],
      ['op3', 'OP903'],
      ['op4', 'OP904'],
    ] as const) {
      const user = await prisma.user.create({
        data: {
          codigo,
          nombre: `Prueba ${codigo}`,
          rol: 'operario',
          pinHash: await hashPin('5555'),
          areaId: op1.areaId,
          roomId: op1.roomId,
          perfil: { create: {} },
        },
      });
      ids[key] = user.id;
    }
    await prisma.profile.upsert({
      where: { userId: op1.id },
      update: {},
      create: { userId: op1.id },
    });
    const allConsents = { voz: true, emociones: true, vocabulario: true };
    await setProfile(ids.op1, {
      consentimientos: allConsents,
      adaptarEmocion: true,
      emociones: [],
    });
    await setProfile(ids.op2, {
      consentimientos: { voz: true, emociones: false, vocabulario: false },
    });
    await setProfile(ids.op3, { consentimientos: allConsents, adaptarEmocion: false });
    await setProfile(ids.op4, { consentimientos: allConsents, adaptarEmocion: true });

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
          // Mismo orden que el cargador real: personalization antes que reports.
          await api.register(personalizationRoutes, { prisma });
          await api.register(reportRoutes, { prisma, now: () => NOW });
        },
      ],
    });
    await app.ready();
    for (const key of ['op1', 'op2', 'op3', 'op4'] as const) {
      tokens[key] = app.jwt.sign({ sub: ids[key], role: 'operario' });
    }
  }, 60_000);

  afterAll(async () => {
    await app?.close();
    await prisma?.$disconnect();
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  async function newDraft(
    token: string,
    texto: string,
    partial: Partial<TriageResult> = {},
    extra: Record<string, unknown> = {},
  ) {
    const llm = useLlm(llmResult(partial));
    const res = await app.inject({
      method: 'POST',
      url: '/api/reports/draft',
      headers: auth(token),
      payload: { texto, ...extra },
    });
    expect(res.statusCode, res.body).toBe(200);
    return { body: res.json<DraftResponse>(), llm };
  }

  async function correctDescription(token: string, id: string, descripcion: string) {
    const res = await app.inject({
      method: 'PATCH',
      url: `/api/reports/${id}`,
      headers: auth(token),
      payload: { descripcion },
    });
    expect(res.statusCode, res.body).toBe(200);
  }

  async function personalTerms(userId: string) {
    return prisma.vocabTerm.findMany({ where: { profileId: userId } });
  }

  it('el cargador real monta personalization antes que reports', async () => {
    const names = (await discoverModules(MODULES_DIR)).map((m) => m.name);
    expect(names).toContain('personalization');
    expect(names.indexOf('personalization')).toBeLessThan(names.indexOf('reports'));
  });

  describe('vocabulario aprendido (HU-11)', () => {
    const texto = 'Hay derrame de aceite en zona 3 cerca del chut';

    it('1 corrección no crea el término; la 2.ª igual sí, y llega al triage del siguiente borrador', async () => {
      const first = await newDraft(tokens.op1, texto);
      await correctDescription(
        tokens.op1,
        first.body.report.id,
        'Derrame de aceite cerca del chute',
      );
      await settle();
      expect(await personalTerms(ids.op1)).toEqual([]);

      const second = await newDraft(tokens.op1, texto);
      await correctDescription(
        tokens.op1,
        second.body.report.id,
        'Derrame de aceite cerca del chute',
      );
      await vi.waitFor(async () => expect(await personalTerms(ids.op1)).toHaveLength(1));
      const [term] = await personalTerms(ids.op1);
      expect(term).toMatchObject({
        termino: 'chute',
        normalizado: 'derrame',
        frecuencia: 2,
        areaId: null,
      });

      // Criterio 2: el término va como contexto al LLM (y a las reglas) en el siguiente borrador.
      const next = await newDraft(tokens.op1, 'Otra vez aceite en el chute de la zona 3');
      expect(next.llm.calls).toHaveLength(1);
      expect(next.llm.calls[0]!.system).toContain('"chute" = derrame');
      const ctx = await getVocabularyContext(prisma, ids.op1);
      expect(ctx.vocabularioUsuario).toContainEqual({ termino: 'chute', tipo: 'derrame' });
      expect(ctx.pistasStt).toContain('chute');
    });

    it('sin el consentimiento de vocabulario no aprende nada', async () => {
      for (let i = 0; i < 2; i++) {
        const draft = await newDraft(tokens.op2, texto);
        await correctDescription(
          tokens.op2,
          draft.body.report.id,
          'Derrame de aceite cerca del chute',
        );
      }
      await settle();
      expect(await personalTerms(ids.op2)).toEqual([]);
      expect((await getVocabularyContext(prisma, ids.op2)).vocabularioUsuario).toEqual([]);
    });

    it('GET /me/vocab lista lo aprendido y DELETE /me/vocab/:id lo borra (criterio 4)', async () => {
      const list = await app.inject({
        method: 'GET',
        url: '/api/me/vocab',
        headers: auth(tokens.op1),
      });
      expect(list.statusCode, list.body).toBe(200);
      const { terms } = list.json<VocabListResponse>();
      expect(terms.map((t) => t.termino)).toEqual(['chute']);
      const id = terms[0]!.id;

      // Otra persona no ve ni borra mis términos.
      const otherList = await app.inject({
        method: 'GET',
        url: '/api/me/vocab',
        headers: auth(tokens.op2),
      });
      expect(otherList.json<VocabListResponse>().terms).toEqual([]);
      const otherDelete = await app.inject({
        method: 'DELETE',
        url: `/api/me/vocab/${id}`,
        headers: auth(tokens.op2),
      });
      expect(otherDelete.statusCode).toBe(404);

      const del = await app.inject({
        method: 'DELETE',
        url: `/api/me/vocab/${id}`,
        headers: auth(tokens.op1),
      });
      expect(del.statusCode, del.body).toBe(200);
      expect(del.json()).toEqual({ ok: true });
      expect(await personalTerms(ids.op1)).toEqual([]);

      const again = await app.inject({
        method: 'DELETE',
        url: `/api/me/vocab/${id}`,
        headers: auth(tokens.op1),
      });
      expect(again.statusCode).toBe(404);
      expect(again.json()).toMatchObject({ error: 'termino_no_encontrado' });

      const noToken = await app.inject({ method: 'GET', url: '/api/me/vocab' });
      expect(noToken.statusCode).toBe(401);
    });
  });

  describe('emociones (HU-12)', () => {
    async function emotionsOf(userId: string) {
      const profile = await prisma.profile.findUniqueOrThrow({ where: { userId } });
      return profile.emociones as { emocion: string; origen: string; en: string }[];
    }

    it('"estoy nervioso" queda como declarada, junto con la inferida por el triage (criterio 1)', async () => {
      await newDraft(tokens.op4, 'Estoy nervioso, hay derrame de aceite en zona 3', {
        emocionInferida: 'estres',
      });
      await vi.waitFor(async () => expect(await emotionsOf(ids.op4)).toHaveLength(2));
      expect(await emotionsOf(ids.op4)).toEqual([
        { emocion: 'estres', origen: 'declarada', en: NOW.toISOString() },
        { emocion: 'estres', origen: 'inferida', en: NOW.toISOString() },
      ]);
    });

    it('limita la lista a las últimas 50', async () => {
      const viejas = Array.from({ length: 50 }, (_, i) => ({
        emocion: 'calma',
        origen: 'inferida',
        en: new Date(NOW.getTime() - (i + 1) * 60_000).toISOString(),
      }));
      await setProfile(ids.op4, { emociones: viejas });
      await newDraft(tokens.op4, 'Estoy apurado, derrame en zona 3');
      await vi.waitFor(async () =>
        expect((await emotionsOf(ids.op4)).at(-1)).toMatchObject({
          emocion: 'apuro',
          origen: 'declarada',
        }),
      );
      expect(await emotionsOf(ids.op4)).toHaveLength(50);
    });

    it('sin consentimiento de emociones no registra nada', async () => {
      await newDraft(tokens.op2, 'Estoy nervioso, derrame en zona 3', {
        emocionInferida: 'estres',
      });
      await settle();
      expect(await emotionsOf(ids.op2)).toEqual([]);
    });

    it('con "adaptar a mi estado de ánimo" desactivado no registra nada (criterio 4, CU-12 1a)', async () => {
      await newDraft(tokens.op3, 'Tengo miedo, derrame en zona 3', { emocionInferida: 'miedo' });
      await settle();
      expect(await emotionsOf(ids.op3)).toEqual([]);
    });
  });

  describe('ritmo y uso (RF-16)', () => {
    it('suma el uso en la hora local y mide las palabras por minuto con duracionAudioMs', async () => {
      await setProfile(ids.op2, { horasUso: {}, palabrasPorMinuto: null });
      // 10 palabras en 6 s → 100 palabras por minuto.
      await newDraft(
        tokens.op2,
        'hay un derrame de aceite en la zona tres ahora',
        {},
        { duracionAudioMs: 6_000 },
      );
      await vi.waitFor(async () => {
        const profile = await prisma.profile.findUniqueOrThrow({ where: { userId: ids.op2 } });
        expect(profile.palabrasPorMinuto).toBe(100);
        expect(profile.horasUso).toEqual({ '10': 1 });
      });

      // La siguiente muestra (200 ppm) se promedia: 100·0.7 + 200·0.3 = 130.
      await newDraft(
        tokens.op2,
        'hay un derrame de aceite en la zona tres ahora',
        {},
        { duracionAudioMs: 3_000 },
      );
      await vi.waitFor(async () => {
        const profile = await prisma.profile.findUniqueOrThrow({ where: { userId: ids.op2 } });
        expect(profile.palabrasPorMinuto).toBe(130);
        expect(peakUsageHour(profile.horasUso)).toBe('10');
      });
    });

    it('sin duracionAudioMs no cambia las palabras por minuto', async () => {
      await setProfile(ids.op3, { palabrasPorMinuto: null });
      await newDraft(tokens.op3, 'derrame de aceite en zona 3');
      await settle();
      const profile = await prisma.profile.findUniqueOrThrow({ where: { userId: ids.op3 } });
      expect(profile.palabrasPorMinuto).toBeNull();
    });
  });
});
