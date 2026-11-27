/**
 * Bandera verde de BE10 (reconocimiento) con `app.inject`, un SQLite temporal (migración + seed) y
 * clientes `socket.io-client` reales para `recognition:new`.
 *
 * Cubre HU-13 (c. 1–4) y HU-18 (c. 1–2): racha semanal, mensajes variados sin repetir, insignias
 * "Ojo de halcón", "Guardián de la zona N" y "Respaldo del equipo", botón "Reconocer" (emisión,
 * idempotencia y 403 al operario), resumen del turno y ausencia de mensajes de culpa.
 */
import {
  RecognitionsResponse,
  ShiftSummaryResponse,
  type ClientToServerEvents,
  type ConfirmResponse,
  type DraftResponse,
  type RecognizeResponse,
  type ServerToClientEvents,
  type TriageResult,
} from '@safemine/shared';
import type { FastifyInstance } from 'fastify';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { io as connectClient, type Socket } from 'socket.io-client';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { runSeed } from '../../../prisma/seed/index';
import { buildApp } from '../../app';
import { loadConfig } from '../../config/env';
import { disconnectPrisma, getPrisma, type PrismaClient } from '../../db/client';
import { BACKEND_DIR } from '../../db/database-url';
import type { Prisma } from '../../db/generated/client';
import { discoverModules } from '../../plugins/modules';
import alertRoutes from '../alerts/routes';
import { MockProvider, type LlmProvider } from '../llm-gateway';
import llmGateway from '../llm-gateway/routes';
import realtimeModule from '../realtime/routes';
import reportRoutes from '../reports/routes';
import {
  THANKS_VARIANTS,
  pickThanks,
  renderThanks,
  shiftSummaryMessage,
  supervisorMessage,
  variantOf,
} from './messages';
import recognitionRoutes from './routes';

type Client = Socket<ServerToClientEvents, ClientToServerEvents>;
type Payload<E extends keyof ServerToClientEvents> = Parameters<ServerToClientEvents[E]>[0];

const PRISMA_BIN = resolve(BACKEND_DIR, 'node_modules', '.bin', 'prisma');
const MODULES_DIR = resolve(BACKEND_DIR, 'src', 'modules');
const DAY_MS = 24 * 60 * 60 * 1000;
/** Palabras que nunca deben aparecer en un mensaje de reconocimiento (HU-13 c. 4, RNF-10). */
const GUILT = /perdiste|rompiste|culpa|deberías|no reportaste|error|inválid|fatal|falta|nada/i;

const words = (text: string) => text.trim().split(/\s+/).length;

function llmResult(partial: Partial<TriageResult> = {}): TriageResult {
  return {
    tipo: 'derrame',
    zona: 'Zona 1',
    ubicacion: 'chute',
    descripcion: 'Derrame de aceite cerca del chute',
    personasAfectadas: 0,
    severidad: 'verde',
    esEmergencia: false,
    confianza: 0.95,
    emocionInferida: 'calma',
    faltantes: [],
    ...partial,
  };
}

const config = loadConfig({
  NODE_ENV: 'test',
  JWT_SECRET: 'secreto-de-prueba',
  DATABASE_URL: 'file:./no-se-usa.db',
});

let dir: string;
let app: FastifyInstance;
let prisma: PrismaClient;
let url: string;
let nowMs = Date.parse('2026-11-26T15:00:00.000Z');
const now = () => new Date(nowMs);
let randomValue = 0;
const clients: Client[] = [];
let mock = new MockProvider();
const proxy: LlmProvider = {
  name: 'mock',
  model: '',
  completeJson: (input) => mock.completeJson(input),
  health: async () => true,
};

const ids = {} as Record<'sup' | 'sup2' | 'hse' | 'zona1' | 'zona2' | 'dia' | 'room1', string>;
let seq = 0;

function tokenFor(userId: string, role: string): string {
  return app.jwt.sign({ sub: userId, role } as never);
}

/** Operario nuevo en la zona 1, turno día (cada prueba usa el suyo para aislar los conteos). */
async function newOperator(nombre = 'Juan Quispe') {
  seq += 1;
  const user = await prisma.user.create({
    data: {
      codigo: `OPT${seq}`,
      nombre,
      pinHash: 'x',
      rol: 'operario',
      roomId: ids.room1,
      perfil: { create: { zonaHabitualId: ids.zona1, turnoId: ids.dia } },
    },
  });
  return { id: user.id, token: tokenFor(user.id, 'operario') };
}

async function connected(userId: string, role: string): Promise<Client> {
  const socket: Client = connectClient(url, {
    auth: { token: tokenFor(userId, role) },
    transports: ['websocket'],
    autoConnect: false,
    reconnection: false,
    forceNew: true,
  });
  clients.push(socket);
  await new Promise<void>((ok, fail) => {
    socket.once('connect', () => ok());
    socket.once('connect_error', fail);
    socket.connect();
  });
  return socket;
}

function waitFor<E extends keyof ServerToClientEvents>(
  socket: Client,
  event: E,
  predicate: (payload: Payload<E>) => boolean = () => true,
  ms = 2000,
): Promise<Payload<E>> {
  return new Promise((ok, fail) => {
    const timer = setTimeout(() => {
      socket.off(event, listener as never);
      fail(new Error(`No llegó "${event}" en ${ms} ms`));
    }, ms);
    const listener = (payload: Payload<E>) => {
      if (!predicate(payload)) return;
      clearTimeout(timer);
      socket.off(event, listener as never);
      ok(payload);
    };
    socket.on(event, listener as never);
  });
}

function record<E extends keyof ServerToClientEvents>(socket: Client, event: E): Payload<E>[] {
  const got: Payload<E>[] = [];
  socket.on(event, ((payload: Payload<E>) => got.push(payload)) as never);
  return got;
}

const pause = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

function post(path: string, token: string, payload?: unknown) {
  return app.inject({
    method: 'POST',
    url: `/api${path}`,
    headers: { authorization: `Bearer ${token}` },
    ...(payload !== undefined ? { payload: payload as Record<string, unknown> } : {}),
  });
}

function get(path: string, token: string) {
  return app.inject({
    method: 'GET',
    url: `/api${path}`,
    headers: { authorization: `Bearer ${token}` },
  });
}

/** Borrador por voz (triage simulado) y confirmación. Avanza el reloj 1 min por reporte. */
async function draftAndConfirm(token: string): Promise<ConfirmResponse> {
  nowMs += 60_000;
  mock = new MockProvider({ responses: [llmResult()] });
  const draft = await post('/reports/draft', token, {
    texto: 'Reporto derrame de aceite en zona 1 cerca del chute',
  });
  expect(draft.statusCode, draft.body).toBe(200);
  const id = draft.json<DraftResponse>().report.id;
  const conf = await post(`/reports/${id}/confirm`, token);
  expect(conf.statusCode, conf.body).toBe(200);
  return conf.json<ConfirmResponse>();
}

async function insertReport(autorId: string, data: Partial<Prisma.ReportUncheckedCreateInput>) {
  return prisma.report.create({
    data: {
      autorId,
      zonaId: ids.zona1,
      roomId: ids.room1,
      tipo: 'derrame',
      descripcion: 'Derrame de aceite',
      transcripcion: 'derrame de aceite',
      severidadIA: 'verde',
      confianza: 0.9,
      estado: 'ENVIADO',
      enviadoEn: now(),
      ...data,
    },
  });
}

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'safemine-be10-'));
  const dbUrl = `file:${join(dir, 'test.db')}`;
  execFileSync(PRISMA_BIN, ['migrate', 'deploy'], {
    cwd: BACKEND_DIR,
    env: { ...process.env, DATABASE_URL: dbUrl },
    stdio: 'pipe',
  });
  process.env['DATABASE_URL'] = dbUrl;
  prisma = getPrisma();
  await runSeed(prisma, () => {});

  const [r1, r2] = await Promise.all([
    prisma.room.findUniqueOrThrow({ where: { slug: 'zona-1-dia' } }),
    prisma.room.findUniqueOrThrow({ where: { slug: 'zona-2-dia' } }),
  ]);
  Object.assign(ids, { room1: r1.id, zona1: r1.zonaId, zona2: r2.zonaId, dia: r1.turnoId });
  const byCode = async (codigo: string) =>
    (await prisma.user.findUniqueOrThrow({ where: { codigo } })).id;
  ids.sup = await byCode('SUP001');
  ids.hse = await byCode('HSE001');
  ids.sup2 = (
    await prisma.user.create({
      data: { codigo: 'SUP9', nombre: 'Elena Rojas', pinHash: 'x', rol: 'supervisor' },
    })
  ).id;

  const noDir = join(dir, 'sin-modulos');
  app = await buildApp({
    config,
    modulesDir: noDir,
    staticDir: noDir,
    extraModules: [
      realtimeModule,
      async (api) => {
        await api.register(llmGateway, { provider: proxy });
        // Mismo orden que el cargador automático: `recognition` < `reports`.
        await api.register(recognitionRoutes, { prisma, now, random: () => randomValue });
        await api.register(reportRoutes, { prisma, now });
        await api.register(alertRoutes, { prisma, now });
      },
    ],
  });
  await app.listen({ port: 0, host: '127.0.0.1' });
  url = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`;
}, 60_000);

afterEach(async () => {
  for (const c of clients.splice(0)) c.disconnect();
  await pause(50);
});

afterAll(async () => {
  await app?.close();
  await disconnectPrisma();
  if (dir) rmSync(dir, { recursive: true, force: true });
});

it('el registro automático encuentra recognition y lo carga antes que reports', async () => {
  const names = (await discoverModules(MODULES_DIR)).map((m) => m.name);
  expect(names).toContain('recognition');
  expect(names.indexOf('recognition')).toBeLessThan(names.indexOf('reports'));
});

describe('mensajes (guía de voz §3.3 y §7)', () => {
  const ctx = { nombre: 'Juan', supervisor: 'Rosa', semana: 4 };

  it('hay ≥ 3 variantes, todas de ≤ 12 palabras, con el nombre como mucho 1 vez y sin culpa', () => {
    expect(THANKS_VARIANTS.length).toBeGreaterThanOrEqual(3);
    for (const v of THANKS_VARIANTS) {
      const text = renderThanks(v, ctx);
      expect(words(text), text).toBeLessThanOrEqual(12);
      expect(text.split('Juan').length - 1).toBeLessThanOrEqual(1);
      expect(text).not.toMatch(GUILT);
      expect(text).not.toMatch(/¡Muy bien!|[A-ZÁÉÍÓÚ]{4,}/);
      expect(variantOf(text)).toBe(v.key);
    }
    expect(words(supervisorMessage('Rosa'))).toBeLessThanOrEqual(12);
    for (const [r, c] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [2, 1],
      [5, 3],
    ] as const) {
      expect(words(shiftSummaryMessage(r, c))).toBeLessThanOrEqual(12);
      expect(shiftSummaryMessage(r, c)).not.toMatch(GUILT);
    }
  });

  it('nunca repite la variante anterior (200 elecciones al azar)', () => {
    let previous: string | null = null;
    for (let i = 0; i < 200; i++) {
      const { key, mensaje } = pickThanks(ctx, previous);
      if (previous) expect(key).not.toBe(variantOf(previous));
      previous = mensaje;
    }
  });
});

describe('reconocimiento al confirmar (HU-13 c. 1)', () => {
  it('enriquece la respuesta de confirm: racha semanal y mensajes variados sin repetir', async () => {
    const op = await newOperator();
    // No cuentan: uno de hace 8 días y uno anulado esta semana.
    await insertReport(op.id, { enviadoEn: new Date(nowMs - 8 * DAY_MS), estado: 'CERRADO' });
    await insertReport(op.id, { estado: 'ANULADO' });

    const mensajes: string[] = [];
    for (let i = 1; i <= 4; i++) {
      randomValue = 0; // siempre la primera disponible: obliga a evitar la anterior
      const { reconocimiento } = await draftAndConfirm(op.token);
      expect(reconocimiento.racha).toBe(i);
      expect(words(reconocimiento.mensaje)).toBeLessThanOrEqual(12);
      expect(reconocimiento.mensaje.split('Juan').length - 1).toBeLessThanOrEqual(1);
      expect(reconocimiento.mensaje).not.toBe(
        'Gracias, Juan. Tu reporte fue enviado al supervisor.',
      );
      mensajes.push(reconocimiento.mensaje);
    }
    for (let i = 1; i < mensajes.length; i++) {
      expect(variantOf(mensajes[i]!)).not.toBe(variantOf(mensajes[i - 1]!));
    }
    expect(new Set(mensajes.map(variantOf)).size).toBeGreaterThanOrEqual(2);

    const perfil = await prisma.profile.findUniqueOrThrow({ where: { userId: op.id } });
    expect(perfil.racha).toBe(4);
  });

  it('repetir confirm devuelve el mismo mensaje y no crea otro agradecimiento', async () => {
    const op = await newOperator('Ana Ccori');
    const first = await draftAndConfirm(op.token);
    const again = await post(`/reports/${first.report.id}/confirm`, op.token);
    expect(again.statusCode).toBe(200);
    expect(again.json<ConfirmResponse>().reconocimiento.mensaje).toBe(first.reconocimiento.mensaje);
    expect(
      await prisma.recognition.count({ where: { userId: op.id, tipo: 'agradecimiento' } }),
    ).toBe(1);
  });
});

describe('insignias (HU-13 c. 2)', () => {
  it('"Ojo de halcón" llega con el 5.º reporte de la semana, por la respuesta y por socket', async () => {
    const op = await newOperator();
    const socket = await connected(op.id, 'operario');
    const recibidos = record(socket, 'recognition:new');

    const primero = await draftAndConfirm(op.token);
    expect(primero.reconocimiento.insigniasNuevas).toEqual(['Primer aviso']);
    for (let i = 2; i <= 4; i++) {
      const r = await draftAndConfirm(op.token);
      expect(r.reconocimiento.insigniasNuevas).toEqual([]);
    }
    const halcon = waitFor(socket, 'recognition:new', (p) =>
      (p.recognition.mensaje ?? '').includes('Ojo de halcón'),
    );
    const quinto = await draftAndConfirm(op.token);
    expect(quinto.reconocimiento.racha).toBe(5);
    expect(quinto.reconocimiento.insigniasNuevas).toEqual(['Ojo de halcón']);
    const { recognition } = await halcon;
    expect(recognition).toMatchObject({ userId: op.id, tipo: 'insignia', deUserId: null });
    expect(words(recognition.mensaje!)).toBeLessThanOrEqual(12);

    // El 6.º no la vuelve a dar.
    expect((await draftAndConfirm(op.token)).reconocimiento.insigniasNuevas).toEqual([]);
    await pause(50);
    expect(recibidos.filter((p) => p.recognition.mensaje?.includes('halcón'))).toHaveLength(1);

    const perfil = await prisma.profile.findUniqueOrThrow({ where: { userId: op.id } });
    const guardadas = (perfil.insignias as Array<{ id: string }>).map((b) => b.id);
    expect(guardadas).toEqual(['primer-aviso', 'ojo-de-halcon']);
  });

  it('"Guardián de la zona N" con 3 reportes cerrados en la misma zona', async () => {
    const op = await newOperator();
    const sup = tokenFor(ids.sup, 'supervisor');
    const socket = await connected(op.id, 'operario');
    await insertReport(op.id, { estado: 'CERRADO' });
    await insertReport(op.id, { estado: 'CERRADO' });
    const otraZona = await insertReport(op.id, { estado: 'EN_ATENCION', zonaId: ids.zona2 });
    const ultimo = await insertReport(op.id, { estado: 'EN_ATENCION' });

    // 3 cerrados, pero en zonas distintas: todavía no.
    expect((await post(`/reports/${otraZona.id}/close`, sup)).statusCode).toBe(200);
    await pause(100);
    let perfil = await prisma.profile.findUniqueOrThrow({ where: { userId: op.id } });
    expect(JSON.stringify(perfil.insignias)).not.toContain('guardian');

    const guardian = waitFor(socket, 'recognition:new', (p) =>
      (p.recognition.mensaje ?? '').includes('Guardián'),
    );
    expect((await post(`/reports/${ultimo.id}/close`, sup)).statusCode).toBe(200);
    const { recognition } = await guardian;
    expect(recognition.mensaje).toBe(
      'Nueva insignia: Guardián de la zona 1. Tres riesgos cerrados ahí.',
    );
    perfil = await prisma.profile.findUniqueOrThrow({ where: { userId: op.id } });
    expect((perfil.insignias as Array<{ id: string }>).map((b) => b.id)).toContain(
      `guardian-zona:${ids.zona1}`,
    );

    const lista = (await get('/me/recognitions', op.token)).json<RecognitionsResponse>();
    expect(lista.insignias.map((b) => b.nombre)).toContain('Guardián de la zona 1');
  });
});

describe('botón "Reconocer" (HU-18, CU-08)', () => {
  it('emite al autor, es idempotente por supervisor y reporte, y da 403 al operario', async () => {
    const op = await newOperator();
    const report = await insertReport(op.id, { estado: 'RECIBIDO' });
    const sup = tokenFor(ids.sup, 'supervisor');
    const socket = await connected(op.id, 'operario');
    const recibidos = record(socket, 'recognition:new');

    const llegada = waitFor(socket, 'recognition:new', (p) => p.recognition.tipo === 'supervisor');
    const res = await post(`/reports/${report.id}/recognize`, sup);
    expect(res.statusCode, res.body).toBe(200);
    const { recognition } = res.json<RecognizeResponse>();
    expect(recognition).toMatchObject({
      userId: op.id,
      tipo: 'supervisor',
      deUserId: ids.sup,
      mensaje: 'Rosa reconoció tu reporte. ¡Gracias por cuidar a tu equipo!',
    });
    expect((await llegada).recognition.id).toBe(recognition.id);

    const again = await post(`/reports/${report.id}/recognize`, sup);
    expect(again.statusCode).toBe(200);
    expect(again.headers['x-idempotent-replay']).toBe('true');
    expect(again.json<RecognizeResponse>().recognition.id).toBe(recognition.id);
    await pause(100);
    expect(recibidos.filter((p) => p.recognition.tipo === 'supervisor')).toHaveLength(1);
    expect(
      await prisma.recognition.count({ where: { reportId: report.id, tipo: 'supervisor' } }),
    ).toBe(1);

    // HSE también puede reconocer (otro reconocedor = otro registro).
    expect(
      (await post(`/reports/${report.id}/recognize`, tokenFor(ids.hse, 'hse'))).statusCode,
    ).toBe(200);
    // El operario no puede.
    expect((await post(`/reports/${report.id}/recognize`, op.token)).statusCode).toBe(403);
    // Un borrador no se reconoce; un id inexistente da 404.
    const borrador = await insertReport(op.id, { estado: 'BORRADOR', enviadoEn: null });
    expect((await post(`/reports/${borrador.id}/recognize`, sup)).statusCode).toBe(409);
    expect((await post('/reports/no-existe/recognize', sup)).statusCode).toBe(404);
  });

  it('3 reconocimientos dan "Respaldo del equipo" y el supervisor ve las insignias (HU-18 c. 2)', async () => {
    const op = await newOperator();
    const sup = tokenFor(ids.sup, 'supervisor');
    const sup2 = tokenFor(ids.sup2, 'supervisor');
    const socket = await connected(op.id, 'operario');
    const a = await insertReport(op.id, {});
    const b = await insertReport(op.id, {});

    await post(`/reports/${a.id}/recognize`, sup);
    await post(`/reports/${b.id}/recognize`, sup);
    const respaldo = waitFor(socket, 'recognition:new', (p) =>
      (p.recognition.mensaje ?? '').includes('Respaldo del equipo'),
    );
    const res = await post(`/reports/${a.id}/recognize`, sup2);
    expect(res.json<RecognizeResponse>().recognition.mensaje).toMatch(/^Elena reconoció/);
    await respaldo;

    const vista = await get(`/users/${op.id}/recognitions`, sup);
    expect(vista.statusCode, vista.body).toBe(200);
    const body = RecognitionsResponse.parse(vista.json());
    expect(body.insignias.map((x) => x.id)).toEqual(
      expect.arrayContaining(['primer-aviso', 'respaldo-del-equipo']),
    );
    expect(body.reconocimientos.filter((r) => r.tipo === 'supervisor')).toHaveLength(3);
    expect(body.reconocimientos.some((r) => (r.tipo as string) === 'agradecimiento')).toBe(false);

    expect((await get(`/users/${op.id}/recognitions`, op.token)).statusCode).toBe(403);
    expect((await get('/users/no-existe/recognitions', sup)).statusCode).toBe(404);
  });
});

describe('resumen del turno y sin culpa (HU-13 c. 3 y 4)', () => {
  it('"Hoy tus 2 reportes ayudaron a cerrar 1 riesgo."', async () => {
    const saved = nowMs;
    // 10:00 hora local (UTC−5): el turno día empezó a las 07:00 local = 12:00 UTC.
    nowMs = Date.parse('2026-11-27T15:00:00.000Z');
    const op = await newOperator();
    await insertReport(op.id, { enviadoEn: new Date('2026-11-27T12:30:00.000Z') });
    await insertReport(op.id, {
      enviadoEn: new Date('2026-11-27T13:30:00.000Z'),
      estado: 'CERRADO',
    });
    // Del turno anterior: no cuenta.
    await insertReport(op.id, {
      enviadoEn: new Date('2026-11-27T11:00:00.000Z'),
      estado: 'CERRADO',
    });

    const res = await get('/me/shift-summary', op.token);
    expect(res.statusCode, res.body).toBe(200);
    const body = ShiftSummaryResponse.parse(res.json());
    expect(body).toMatchObject({
      mensaje: 'Hoy tus 2 reportes ayudaron a cerrar 1 riesgo.',
      desde: '2026-11-27T12:00:00.000Z',
      reportes: 2,
      cerrados: 1,
      racha: 3,
    });
    nowMs = saved;
  });

  it('una semana sin reportes no produce mensajes de culpa ni quita lo ganado', async () => {
    const saved = nowMs;
    const op = await newOperator();
    // Ganó una insignia hace semanas y su último reporte fue hace 10 días.
    await insertReport(op.id, { enviadoEn: new Date(nowMs - 10 * DAY_MS), estado: 'CERRADO' });
    await prisma.profile.update({
      where: { userId: op.id },
      data: { racha: 3, insignias: [{ id: 'primer-aviso', en: '2026-10-01T12:00:00.000Z' }] },
    });

    const lista = await get('/me/recognitions', op.token);
    expect(lista.statusCode, lista.body).toBe(200);
    const body = RecognitionsResponse.parse(lista.json());
    expect(body.racha).toBe(0);
    expect(body.insignias.map((b) => b.id)).toEqual(['primer-aviso']);
    expect(body.reconocimientos).toEqual([]);

    const resumen = ShiftSummaryResponse.parse((await get('/me/shift-summary', op.token)).json());
    expect(resumen.mensaje).toBe('Turno tranquilo. Gracias por estar atento a tu equipo.');
    expect(resumen.mensaje).not.toMatch(GUILT);
    expect(JSON.stringify(body)).not.toMatch(GUILT);
    // Ninguna fila de reconocimiento se creó por no reportar.
    expect(await prisma.recognition.count({ where: { userId: op.id } })).toBe(0);
    nowMs = saved;
  });
});
