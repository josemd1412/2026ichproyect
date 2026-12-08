/**
 * Bandera verde de BE8 (alertas, gestión del supervisor y emergencia) con `app.inject`, una base
 * temporal (migración + seed), clientes `socket.io-client` reales y un reloj manual para el
 * escalamiento de 30 s.
 *
 * Cubre HU-15 (c. 1–4 del lado del servidor), HU-16 (c. 1–4), HU-08 (c. 1–3), HU-07 (emergencia sin
 * LLM), CU-02 9b (cancelar borrador), CU-04 5a (escalamiento), CU-07 y RF-19 (`help:request`).
 */
import {
  UNDO_WINDOW_MS,
  type AssignResponse,
  type ClientToServerEvents,
  type DraftResponse,
  type EmergencyResponse,
  type HelpResponse,
  type ReportListResponse,
  type ReportResponse,
  type RoomJoinAck,
  type ServerToClientEvents,
  type TriageResult,
} from '@safemine/shared';
import type { FastifyInstance } from 'fastify';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { io as connectClient, type Socket } from 'socket.io-client';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { runSeed } from '../../../prisma/seed/index';
import { buildApp } from '../../app';
import { loadConfig } from '../../config/env';
import { disconnectPrisma, getPrisma, type PrismaClient } from '../../db/client';
import { BACKEND_DIR } from '../../db/database-url';
import type { Prisma } from '../../db/generated/client';
import { discoverModules } from '../../plugins/modules';
import { MockProvider, type LlmProvider } from '../llm-gateway';
import llmGateway from '../llm-gateway/routes';
import realtimeModule from '../realtime/routes';
import reportRoutes from '../reports/routes';
import type { AlertClock } from './escalation';
import { CANCEL_NOTE, FALSE_ALARM_NOTE, UNDO_NOTE, type AlertsService } from './index';
import alertRoutes from './routes';
import { createTestDatabase, type TestDatabase } from '../../../test/database';

type Client = Socket<ServerToClientEvents, ClientToServerEvents>;
type Payload<E extends keyof ServerToClientEvents> = Parameters<ServerToClientEvents[E]>[0];

const MODULES_DIR = resolve(BACKEND_DIR, 'src', 'modules');

/** Reloj manual del escalamiento: los timers solo vencen con `advance`. */
class ManualClock implements AlertClock {
  private t = 0;
  private seq = 0;
  private readonly timers = new Map<number, { at: number; fn: () => void }>();
  setTimeout(fn: () => void, ms: number): unknown {
    const id = ++this.seq;
    this.timers.set(id, { at: this.t + ms, fn });
    return id;
  }
  clearTimeout(handle: unknown): void {
    this.timers.delete(handle as number);
  }
  advance(ms: number): void {
    this.t += ms;
    for (const [id, timer] of [...this.timers]) {
      if (timer.at <= this.t) {
        this.timers.delete(id);
        timer.fn();
      }
    }
  }
}

function llmResult(partial: Partial<TriageResult>): TriageResult {
  return {
    tipo: 'derrame',
    zona: 'Zona 1',
    ubicacion: 'chute',
    descripcion: 'Derrame de aceite cerca del chute',
    personasAfectadas: null,
    severidad: 'ambar',
    esEmergencia: false,
    confianza: 0.9,
    emocionInferida: 'calma',
    faltantes: [],
    ...partial,
  };
}

const config = loadConfig({
  NODE_ENV: 'test',
  JWT_SECRET: 'secreto-de-prueba',
  DATABASE_URL: 'postgresql://safemine@127.0.0.1:1/no_se_usa',
});

let database: TestDatabase;
let app: FastifyInstance;
let prisma: PrismaClient;
let url: string;
let alerts: AlertsService;
const clock = new ManualClock();
/** Reloj de negocio (ventana de deshacer); se adelanta a mano. */
let nowMs = Date.parse('2026-11-26T15:00:00.000Z');
const now = () => new Date(nowMs);
const clients: Client[] = [];

let mock = new MockProvider();
const proxy: LlmProvider = {
  name: 'mock',
  model: '',
  completeJson: (input) => mock.completeJson(input),
  health: async () => true,
};

const ids = {} as Record<
  | 'op1'
  | 'op2'
  | 'opSinSala'
  | 'sup'
  | 'sup2'
  | 'hse'
  | 'bri'
  | 'zona1'
  | 'zona2'
  | 'dia'
  | 'room1'
  | 'room2',
  string
>;
const tokens = {} as Record<'op1' | 'op2' | 'opSinSala' | 'sup' | 'hse' | 'bri', string>;
const auth = (token: string) => ({ authorization: `Bearer ${token}` });

function tokenFor(userId: string, role: string): string {
  return app.jwt.sign({ sub: userId, role } as never);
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

/** Supervisor (u otro rol) conectado y unido a la sala de la zona 1, turno día. */
async function inRoom1(userId: string, role: string): Promise<Client> {
  const socket = await connected(userId, role);
  const ack = await new Promise<RoomJoinAck>((ok) =>
    socket.emit('room:join', { zonaId: ids.zona1, turnoId: ids.dia }, ok),
  );
  expect(ack).toEqual({ ok: true, room: 'room:zona-1-dia' });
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
const forReport =
  (id: string) =>
  (p: { report?: { id: string }; reportId?: string }): boolean =>
    p.report?.id === id || p.reportId === id;

/** Inserta un reporte ya enviado en la sala de la zona 1 (o la indicada). */
async function insertReport(data: Partial<Prisma.ReportUncheckedCreateInput> = {}) {
  return prisma.report.create({
    data: {
      autorId: ids.op1,
      zonaId: ids.zona1,
      roomId: ids.room1,
      tipo: 'derrame',
      descripcion: 'Derrame de aceite',
      transcripcion: 'derrame de aceite',
      severidadIA: 'ambar',
      confianza: 0.9,
      estado: 'ENVIADO',
      enviadoEn: now(),
      ...data,
    },
  });
}

function post(path: string, token: string | null, payload?: unknown) {
  return app.inject({
    method: 'POST',
    url: `/api${path}`,
    headers: token ? auth(token) : {},
    ...(payload !== undefined ? { payload: payload as Record<string, unknown> } : {}),
  });
}

async function events(reportId: string) {
  return prisma.reportEvent.findMany({ where: { reportId }, orderBy: { en: 'asc' } });
}

beforeAll(async () => {
  database = await createTestDatabase();
  const dbUrl = database.url;
  process.env['DATABASE_URL'] = dbUrl;
  prisma = getPrisma();
  await runSeed(prisma, () => {});

  const [r1, r2] = await Promise.all([
    prisma.room.findUniqueOrThrow({ where: { slug: 'zona-1-dia' } }),
    prisma.room.findUniqueOrThrow({ where: { slug: 'zona-2-dia' } }),
  ]);
  Object.assign(ids, {
    room1: r1.id,
    room2: r2.id,
    zona1: r1.zonaId,
    zona2: r2.zonaId,
    dia: r1.turnoId,
  });
  const byCode = async (codigo: string) =>
    (await prisma.user.findUniqueOrThrow({ where: { codigo } })).id;
  ids.op1 = await byCode('OP001');
  ids.sup = await byCode('SUP001');
  ids.hse = await byCode('HSE001');
  ids.bri = await byCode('BRI001');
  const op1 = await prisma.user.findUniqueOrThrow({ where: { id: ids.op1 } });
  ids.op2 = (
    await prisma.user.create({
      data: {
        codigo: 'OP002',
        nombre: 'Ana Ccori',
        pinHash: 'x',
        rol: 'operario',
        areaId: op1.areaId,
        roomId: r1.id,
        perfil: { create: { zonaHabitualId: r1.zonaId, turnoId: r1.turnoId } },
      },
    })
  ).id;
  ids.opSinSala = (
    await prisma.user.create({
      data: { codigo: 'OP003', nombre: 'Luis Paucar', pinHash: 'x', rol: 'operario' },
    })
  ).id;
  ids.sup2 = (
    await prisma.user.create({
      data: { codigo: 'SUP002', nombre: 'Elena Rojas', pinHash: 'x', rol: 'supervisor' },
    })
  ).id;

  const noDir = join(tmpdir(), 'safemine-sin-modulos');
  app = await buildApp({
    config,
    modulesDir: noDir,
    staticDir: noDir,
    extraModules: [
      realtimeModule,
      async (api) => {
        await api.register(llmGateway, { provider: proxy });
        await api.register(reportRoutes, { prisma, now });
        await api.register(alertRoutes, {
          prisma,
          now,
          clock,
          onReady: (s) => {
            alerts = s;
          },
        });
      },
    ],
  });
  await app.listen({ port: 0, host: '127.0.0.1' });
  url = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`;
  tokens.op1 = tokenFor(ids.op1, 'operario');
  tokens.op2 = tokenFor(ids.op2, 'operario');
  tokens.opSinSala = tokenFor(ids.opSinSala, 'operario');
  tokens.sup = tokenFor(ids.sup, 'supervisor');
  tokens.hse = tokenFor(ids.hse, 'hse');
  tokens.bri = tokenFor(ids.bri, 'brigada');
}, 60_000);

afterEach(async () => {
  for (const c of clients.splice(0)) c.disconnect();
  await pause(50);
});

afterAll(async () => {
  await app?.close();
  await disconnectPrisma();
  await database?.drop();
});

it('el registro automático encuentra el módulo alerts', async () => {
  const names = (await discoverModules(MODULES_DIR)).map((m) => m.name);
  expect(names).toContain('alerts');
});

describe('emisión al confirmar (HU-15 c. 1, RF-11, RNF-05)', () => {
  async function draftAndConfirm(partial: Partial<TriageResult>) {
    mock = new MockProvider({ responses: [llmResult(partial)] });
    const draft = await post('/reports/draft', tokens.op1, {
      texto: 'Reporto derrame de aceite en zona 1 cerca del chute',
    });
    expect(draft.statusCode, draft.body).toBe(200);
    const id = draft.json<DraftResponse>().report.id;
    const inicio = Date.now();
    const conf = await post(`/reports/${id}/confirm`, tokens.op1);
    expect(conf.statusCode, conf.body).toBe(200);
    return { id, inicio };
  }

  it('el supervisor de la sala recibe report:new en ≤ 2 s; la brigada no recibe un ámbar', async () => {
    const sup = await inRoom1(ids.sup, 'supervisor');
    const bri = await connected(ids.bri, 'brigada');
    const brigada = record(bri, 'report:new');

    const llegada = waitFor(sup, 'report:new');
    const { id, inicio } = await draftAndConfirm({ severidad: 'ambar' });
    const { report } = await llegada;
    expect(Date.now() - inicio).toBeLessThanOrEqual(2000);
    expect(report.id).toBe(id);
    expect(report.estado).toBe('ENVIADO');
    await pause(100);
    expect(brigada).toHaveLength(0);
    expect(alerts.escalation.isPending(id)).toBe(false);
  });

  it('un reporte rojo llega también a la brigada y arma el escalamiento', async () => {
    const sup = await inRoom1(ids.sup, 'supervisor');
    const bri = await connected(ids.bri, 'brigada');
    const enSala = waitFor(sup, 'report:new');
    const enBrigada = waitFor(bri, 'report:new');
    const { id, inicio } = await draftAndConfirm({ tipo: 'incendio', severidad: 'rojo' });
    const [a, b] = await Promise.all([enSala, enBrigada]);
    expect(Date.now() - inicio).toBeLessThanOrEqual(2000);
    expect(a.report.id).toBe(id);
    expect(b.report.id).toBe(id);
    expect(alerts.escalation.isPending(id)).toBe(true);

    // El acuse cancela el escalamiento.
    const ack = await post(`/reports/${id}/ack`, tokens.sup);
    expect(ack.statusCode, ack.body).toBe(200);
    expect(alerts.escalation.isPending(id)).toBe(false);
  });
});

describe('gestión del supervisor (HU-16, CU-07)', () => {
  it('ack → assign → close: un ReportEvent por paso, acuse al autor y severidad original conservada', async () => {
    const row = await insertReport({ severidadIA: 'ambar' });
    const op = await connected(ids.op1, 'operario');
    const sup = await inRoom1(ids.sup, 'supervisor');
    const acuses = record(op, 'report:updated');
    const enSala = record(sup, 'report:updated');

    // 1. Recibido, subiendo la severidad a rojo (HU-16 c. 2).
    const ack = await post(`/reports/${row.id}/ack`, tokens.sup, {
      severidadFinal: 'rojo',
      nota: 'Voy en camino',
    });
    expect(ack.statusCode, ack.body).toBe(200);
    const acked = ack.json<ReportResponse>().report;
    expect(acked.estado).toBe('RECIBIDO');
    expect(acked.severidadIA).toBe('ambar');
    expect(acked.severidadFinal).toBe('rojo');

    // 2. Asignar responsable y acción.
    const assign = await post(`/reports/${row.id}/assign`, tokens.sup, {
      responsable: 'Cuadrilla de limpieza',
      accion: 'Colocar material absorbente y señalizar',
    });
    expect(assign.statusCode, assign.body).toBe(200);
    const assigned = assign.json<AssignResponse>();
    expect(assigned.report.estado).toBe('EN_ATENCION');
    expect(assigned.accion).toMatchObject({
      reportId: row.id,
      responsable: 'Cuadrilla de limpieza',
      estado: 'pendiente',
    });

    // 3. Cerrar con nota.
    const close = await post(`/reports/${row.id}/close`, tokens.sup, {
      nota: 'Área limpia y señalizada',
    });
    expect(close.statusCode, close.body).toBe(200);
    expect(close.json<ReportResponse>().report.estado).toBe('CERRADO');

    const evs = await events(row.id);
    expect(evs.map((e) => [e.deEstado, e.aEstado])).toEqual([
      ['ENVIADO', 'RECIBIDO'],
      ['RECIBIDO', 'EN_ATENCION'],
      ['EN_ATENCION', 'CERRADO'],
    ]);
    expect(evs.every((e) => e.actorId === ids.sup)).toBe(true);
    expect(evs[0]!.nota).toMatch(/Severidad ajustada de ámbar a rojo\. Voy en camino/);
    expect(evs[1]!.nota).toMatch(/Cuadrilla de limpieza/);
    expect(evs[2]!.nota).toBe('Área limpia y señalizada');

    const db = await prisma.report.findUniqueOrThrow({
      where: { id: row.id },
      include: { acciones: true },
    });
    expect(db.severidadIA).toBe('ambar');
    expect(db.severidadFinal).toBe('rojo');
    expect(db.cerradoEn).toEqual(now());
    expect(db.acciones.map((a) => [a.asignadaPorId, a.estado])).toEqual([[ids.sup, 'HECHA']]);

    // Acuse al autor en cada cambio (HU-16 c. 3) y aviso a la sala.
    await pause(100);
    const pasos = (list: Payload<'report:updated'>[]) =>
      list.filter(forReport(row.id)).map((p) => p.aEstado);
    expect(pasos(acuses)).toEqual(['RECIBIDO', 'EN_ATENCION', 'CERRADO']);
    expect(pasos(enSala)).toEqual(['RECIBIDO', 'EN_ATENCION', 'CERRADO']);
    expect(acuses[0]!.nota).toMatch(/Voy en camino/);
    expect(acuses[0]!.report.autorId).toBe(ids.op1);
  });

  it('asignar un reporte aún no recibido registra primero el acuse; cerrar puede ajustar severidad', async () => {
    const row = await insertReport({ severidadIA: 'rojo' });
    const assign = await post(`/reports/${row.id}/assign`, tokens.hse, {
      responsable: 'Mantenimiento',
      accion: 'Revisar la válvula',
      severidadFinal: 'ambar',
    });
    expect(assign.statusCode, assign.body).toBe(200);
    expect((await events(row.id)).map((e) => e.aEstado)).toEqual(['RECIBIDO', 'EN_ATENCION']);
    const close = await post(`/reports/${row.id}/close`, tokens.hse, { severidadFinal: 'verde' });
    expect(close.statusCode, close.body).toBe(200);
    const report = close.json<ReportResponse>().report;
    expect([report.severidadIA, report.severidadFinal]).toEqual(['rojo', 'verde']);
  });

  it('ack sin body funciona; un segundo ack responde 409 amable', async () => {
    const row = await insertReport();
    expect((await post(`/reports/${row.id}/ack`, tokens.bri)).statusCode).toBe(200);
    const again = await post(`/reports/${row.id}/ack`, tokens.sup);
    expect(again.statusCode).toBe(409);
    expect(again.json().mensaje).toBe('Este reporte ya fue recibido.');
  });

  it('no se puede cerrar sin pasar por la atención (máquina de estados)', async () => {
    const row = await insertReport();
    const res = await post(`/reports/${row.id}/close`, tokens.sup, { nota: 'listo' });
    expect(res.statusCode).toBe(409);
    expect(res.json().error).toBe('transicion_invalida');
  });

  it('void exige motivo, anula sin borrar y emite report:voided (HU-16 c. 4)', async () => {
    const row = await insertReport();
    const sup = await inRoom1(ids.sup, 'supervisor');

    const sinMotivo = await post(`/reports/${row.id}/void`, tokens.sup, {});
    expect(sinMotivo.statusCode).toBe(400);
    const deshacer = await post(`/reports/${row.id}/void`, tokens.sup, { motivo: 'deshacer' });
    expect(deshacer.statusCode).toBe(400);
    expect(deshacer.json().mensaje).toMatch(/falsa alarma/);

    const anulado = waitFor(sup, 'report:voided', forReport(row.id));
    const res = await post(`/reports/${row.id}/void`, tokens.sup, {
      motivo: 'duplicado',
      nota: 'Ya lo reportó Ana',
    });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json<ReportResponse>().report.estado).toBe('ANULADO');
    expect(await anulado).toEqual({ reportId: row.id, motivo: 'duplicado' });
    expect((await events(row.id)).at(-1)!.nota).toBe('Anulado: duplicado. Ya lo reportó Ana');
    // Sigue en la base (no hay borrado).
    expect(await prisma.report.count({ where: { id: row.id } })).toBe(1);
    const borrar = await app.inject({
      method: 'DELETE',
      url: `/api/reports/${row.id}`,
      headers: auth(tokens.sup),
    });
    expect(borrar.statusCode).toBe(404);
  });
});

describe('deshacer y cancelar (HU-08, RF-25, CU-02 9b)', () => {
  it('dentro de 10 s anula, emite report:voided y desaparece del dashboard', async () => {
    const row = await insertReport({ roomId: ids.room1 });
    const sup = await inRoom1(ids.sup, 'supervisor');
    const anulado = waitFor(sup, 'report:voided', forReport(row.id));

    nowMs += UNDO_WINDOW_MS - 1000;
    const res = await post(`/reports/${row.id}/undo`, tokens.op1);
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json<ReportResponse>().report.estado).toBe('ANULADO');
    expect(await anulado).toEqual({ reportId: row.id, motivo: 'deshacer' });
    const ultimo = (await events(row.id)).at(-1)!;
    expect([ultimo.deEstado, ultimo.aEstado, ultimo.nota, ultimo.actorId]).toEqual([
      'ENVIADO',
      'ANULADO',
      UNDO_NOTE,
      ids.op1,
    ]);

    const lista = await app.inject({
      method: 'GET',
      url: `/api/rooms/${ids.room1}/reports`,
      headers: auth(tokens.sup),
    });
    expect(lista.json<ReportListResponse>().reports.map((r) => r.id)).not.toContain(row.id);

    // Un reintento responde lo mismo sin otro evento.
    const otraVez = await post(`/reports/${row.id}/undo`, tokens.op1);
    expect(otraVez.statusCode).toBe(200);
    expect(await prisma.reportEvent.count({ where: { reportId: row.id } })).toBe(1);
  });

  it('pasados 10 s responde 409 y el reporte queda en el historial', async () => {
    const row = await insertReport();
    nowMs += UNDO_WINDOW_MS + 1;
    const res = await post(`/reports/${row.id}/undo`, tokens.op1);
    expect(res.statusCode).toBe(409);
    expect(res.json().mensaje).toMatch(/Pídele a tu supervisor que lo anule/);
    expect((await prisma.report.findUniqueOrThrow({ where: { id: row.id } })).estado).toBe(
      'ENVIADO',
    );
  });

  it('un rojo no se anula: queda como falsa alarma visible para el supervisor', async () => {
    const row = await insertReport({ severidadIA: 'rojo', tipo: 'incendio' });
    const sup = await inRoom1(ids.sup, 'supervisor');
    const aviso = waitFor(sup, 'report:updated', forReport(row.id));

    const res = await post(`/reports/${row.id}/undo`, tokens.op1);
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json<ReportResponse>().report.estado).toBe('ENVIADO');
    const p = await aviso;
    expect([p.deEstado, p.aEstado, p.nota]).toEqual(['ENVIADO', 'ENVIADO', FALSE_ALARM_NOTE]);
    expect((await events(row.id)).map((e) => e.nota)).toEqual([FALSE_ALARM_NOTE]);

    // Idempotente, y vale también para una emergencia.
    await post(`/reports/${row.id}/undo`, tokens.op1);
    expect(await prisma.reportEvent.count({ where: { reportId: row.id } })).toBe(1);
    const emergencia = await insertReport({ severidadIA: 'ambar', emergencia: true });
    const r2 = await post(`/reports/${emergencia.id}/undo`, tokens.op1);
    expect(r2.json<ReportResponse>().report.estado).toBe('ENVIADO');
  });

  it('el autor cancela su borrador; no se puede cancelar un reporte enviado', async () => {
    const borrador = await insertReport({ estado: 'BORRADOR', enviadoEn: null });
    const undo = await post(`/reports/${borrador.id}/undo`, tokens.op1);
    expect(undo.statusCode).toBe(409);
    expect(undo.json().mensaje).toMatch(/cancelar/);

    const ajeno = await post(`/reports/${borrador.id}/cancel`, tokens.op2);
    expect(ajeno.statusCode).toBe(403);
    const res = await post(`/reports/${borrador.id}/cancel`, tokens.op1);
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json<ReportResponse>().report.estado).toBe('ANULADO');
    expect((await events(borrador.id)).map((e) => [e.deEstado, e.aEstado, e.nota])).toEqual([
      ['BORRADOR', 'ANULADO', CANCEL_NOTE],
    ]);
    expect((await post(`/reports/${borrador.id}/cancel`, tokens.op1)).statusCode).toBe(200);

    const enviado = await insertReport();
    const tarde = await post(`/reports/${enviado.id}/cancel`, tokens.op1);
    expect(tarde.statusCode).toBe(409);
    expect(tarde.json().error).toBe('no_es_borrador');
  });

  it('solo el autor puede deshacer', async () => {
    const row = await insertReport();
    const res = await post(`/reports/${row.id}/undo`, tokens.op2);
    expect(res.statusCode).toBe(403);
    expect(res.json().mensaje).toMatch(/Solo quien creó el reporte/);
  });
});

describe('emergencia sin LLM (HU-07, CU-04)', () => {
  it('crea un rojo en ENVIADO y alert:emergency llega a la sala y a la brigada', async () => {
    const sup = await inRoom1(ids.sup, 'supervisor');
    const bri = await connected(ids.bri, 'brigada');
    const enSala = waitFor(sup, 'alert:emergency');
    const enBrigada = waitFor(bri, 'alert:emergency');
    mock = new MockProvider();

    const inicio = Date.now();
    const res = await post('/reports/emergency', tokens.op1, {});
    expect(res.statusCode, res.body).toBe(200);
    const body = res.json<EmergencyResponse>();
    expect(body.report).toMatchObject({
      estado: 'ENVIADO',
      emergencia: true,
      severidadIA: 'rojo',
      zonaId: ids.zona1,
      autorId: ids.op1,
    });
    expect(body.instrucciones.length).toBeGreaterThan(0);
    const [a, b] = await Promise.all([enSala, enBrigada]);
    expect(Date.now() - inicio).toBeLessThanOrEqual(2000);
    expect(a.report.id).toBe(body.report.id);
    expect(b.report.id).toBe(body.report.id);
    expect(mock.calls).toHaveLength(0);

    const row = await prisma.report.findUniqueOrThrow({ where: { id: body.report.id } });
    expect(row.roomId).toBe(ids.room1);
    expect(row.enviadoEn).toEqual(now());
    expect((await events(row.id)).map((e) => [e.deEstado, e.aEstado])).toEqual([[null, 'ENVIADO']]);

    // CU-04 paso 6: el operario habla después y se completa la descripción.
    const actualizado = waitFor(sup, 'report:updated', forReport(row.id));
    const patch = await app.inject({
      method: 'PATCH',
      url: `/api/reports/${row.id}/emergency`,
      headers: auth(tokens.op1),
      payload: { texto: 'Hay fuego en la faja, hay humo y llamas', ubicacion: 'faja 2' },
    });
    expect(patch.statusCode, patch.body).toBe(200);
    const completo = patch.json<ReportResponse>().report;
    expect(completo.descripcion).toMatch(/fuego en la faja/);
    expect(completo.tipo).toBe('incendio');
    expect(completo.ubicacion).toBe('faja 2');
    expect(completo.estado).toBe('ENVIADO');
    expect((await actualizado).report.descripcion).toMatch(/fuego/);

    const ajeno = await app.inject({
      method: 'PATCH',
      url: `/api/reports/${row.id}/emergency`,
      headers: auth(tokens.op2),
      payload: { texto: 'otra cosa' },
    });
    expect(ajeno.statusCode).toBe(403);
    alerts.escalation.cancel(row.id);
  });

  it('con texto usa la zona indicada y el protocolo del catálogo', async () => {
    const res = await post('/reports/emergency', tokens.op1, {
      texto: 'Emergencia, hay fuego en el tablero',
      zonaActual: ids.zona2,
    });
    expect(res.statusCode, res.body).toBe(200);
    const body = res.json<EmergencyResponse>();
    expect(body.report.zonaId).toBe(ids.zona2);
    expect(body.report.tipo).toBe('incendio');
    expect(body.protocolo?.tipo).toBe('incendio');
    expect(body.instrucciones).toEqual(body.protocolo?.pasosInmediatos.slice(0, 3));
    const row = await prisma.report.findUniqueOrThrow({ where: { id: body.report.id } });
    expect(row.roomId).toBe(ids.room2);
    alerts.escalation.cancel(row.id);
  });
});

describe('cambio de severidad al instante (EVF.6; HU-16 c. 2, RNF-11)', () => {
  function patchSeverity(id: string, token: string, payload: unknown) {
    return app.inject({
      method: 'PATCH',
      url: `/api/reports/${id}/severity`,
      headers: auth(token),
      payload: payload as Record<string, unknown>,
    });
  }

  it('guarda severidadFinal sin cambiar el estado, conserva severidadIA, registra y avisa', async () => {
    const row = await insertReport({ severidadIA: 'verde', estado: 'RECIBIDO' });
    const op = await connected(ids.op1, 'operario');
    const sup = await inRoom1(ids.sup, 'supervisor');
    const bri = await connected(ids.bri, 'brigada');
    const brigada = record(bri, 'report:updated');
    const acuse = waitFor(op, 'report:updated', forReport(row.id));
    const enSala = waitFor(sup, 'report:updated', forReport(row.id));

    const res = await patchSeverity(row.id, tokens.sup, {
      severidadFinal: 'ambar',
      nota: 'Hay más aceite',
    });
    expect(res.statusCode, res.body).toBe(200);
    const report = res.json<ReportResponse>().report;
    expect([report.estado, report.severidadIA, report.severidadFinal]).toEqual([
      'RECIBIDO',
      'verde',
      'ambar',
    ]);

    const db = await prisma.report.findUniqueOrThrow({ where: { id: row.id } });
    expect([db.estado, db.severidadIA, db.severidadFinal]).toEqual(['RECIBIDO', 'verde', 'ambar']);
    const evs = await events(row.id);
    expect(evs).toHaveLength(1);
    expect(evs[0]).toMatchObject({ actorId: ids.sup, deEstado: 'RECIBIDO', aEstado: 'RECIBIDO' });
    expect(JSON.parse(evs[0]!.nota!)).toEqual({
      accion: 'cambio_severidad',
      anterior: 'verde',
      nuevo: 'ambar',
    });

    const [a, b] = await Promise.all([acuse, enSala]);
    expect(a.report.severidadFinal).toBe('ambar');
    expect(a.report.autorId).toBe(ids.op1);
    expect([b.deEstado, b.aEstado]).toEqual(['RECIBIDO', 'RECIBIDO']);
    expect(b.nota).toMatch(/de verde a ámbar\. Hay más aceite/);
    await pause(100);
    expect(brigada.filter(forReport(row.id))).toHaveLength(0); // ámbar: la brigada no

    // Mismo valor otra vez (doble toque o reintento): 200 sin otro evento.
    const again = await patchSeverity(row.id, tokens.hse, { severidadFinal: 'ambar' });
    expect(again.statusCode).toBe(200);
    expect(await events(row.id)).toHaveLength(1);
  });

  it('si pasa a rojo también lo recibe la brigada y se arma el escalamiento; al bajar se cancela', async () => {
    const row = await insertReport({ severidadIA: 'ambar' });
    const sup = await inRoom1(ids.sup, 'supervisor');
    const bri = await connected(ids.bri, 'brigada');
    const enSala = waitFor(sup, 'report:updated', forReport(row.id));
    const enBrigada = waitFor(bri, 'report:updated', forReport(row.id));

    const res = await patchSeverity(row.id, tokens.hse, { severidadFinal: 'rojo' });
    expect(res.statusCode, res.body).toBe(200);
    const [a, b] = await Promise.all([enSala, enBrigada]);
    expect(a.report.severidadFinal).toBe('rojo');
    expect(b.report.severidadFinal).toBe('rojo');
    expect(alerts.escalation.isPending(row.id)).toBe(true);

    // Bajar de rojo: la brigada se entera y el escalamiento se cancela.
    const bajada = waitFor(bri, 'report:updated', (p) => p.report.severidadFinal === 'verde');
    const down = await patchSeverity(row.id, tokens.sup, { severidadFinal: 'verde' });
    expect(down.statusCode).toBe(200);
    await bajada;
    expect(alerts.escalation.isPending(row.id)).toBe(false);
    expect((await events(row.id)).map((e) => JSON.parse(e.nota!).nuevo)).toEqual(['rojo', 'verde']);
  });

  it('responde 409 en BORRADOR, CERRADO y ANULADO, sin cambiar nada', async () => {
    for (const estado of ['BORRADOR', 'CERRADO', 'ANULADO'] as const) {
      const row = await insertReport({ estado, severidadIA: 'ambar' });
      const res = await patchSeverity(row.id, tokens.sup, { severidadFinal: 'rojo' });
      expect(res.statusCode, estado).toBe(409);
      expect(res.json().error).toBe('severidad_no_editable');
      expect(res.json().mensaje).not.toMatch(/error/i);
      const db = await prisma.report.findUniqueOrThrow({ where: { id: row.id } });
      expect(db.severidadFinal).toBeNull();
      expect(await events(row.id)).toHaveLength(0);
    }
  });

  it('403 al operario y a la brigada; 404 si no existe; 400 con una severidad inválida', async () => {
    const row = await insertReport();
    expect((await patchSeverity(row.id, tokens.op1, { severidadFinal: 'rojo' })).statusCode).toBe(
      403,
    );
    expect((await patchSeverity(row.id, tokens.bri, { severidadFinal: 'rojo' })).statusCode).toBe(
      403,
    );
    expect(
      (await patchSeverity('no-existe', tokens.sup, { severidadFinal: 'rojo' })).statusCode,
    ).toBe(404);
    expect((await patchSeverity(row.id, tokens.sup, { severidadFinal: 'morado' })).statusCode).toBe(
      400,
    );
    const db = await prisma.report.findUniqueOrThrow({ where: { id: row.id } });
    expect(db.severidadFinal).toBeNull();
  });
});

describe('escalamiento a los 30 s (CU-04 5a)', () => {
  it('sin acuse, reemite y avisa a los demás supervisores conectados', async () => {
    const sup = await inRoom1(ids.sup, 'supervisor');
    const sup2 = await connected(ids.sup2, 'supervisor');
    const bri = await connected(ids.bri, 'brigada');
    const res = await post('/reports/emergency', tokens.op1, {});
    const id = res.json<EmergencyResponse>().report.id;
    await waitFor(sup, 'alert:emergency', forReport(id));
    const otroSupervisor = record(sup2, 'alert:emergency');

    clock.advance(29_000);
    await pause(100);
    expect(otroSupervisor).toHaveLength(0);

    const reenvioSala = waitFor(sup, 'alert:emergency', forReport(id));
    const reenvioBrigada = waitFor(bri, 'alert:emergency', forReport(id));
    const escalado = waitFor(sup2, 'alert:emergency', forReport(id));
    clock.advance(1_000);
    await Promise.all([reenvioSala, reenvioBrigada, escalado]);
    await pause(50);
    const nota = (await events(id)).at(-1)!.nota;
    expect(nota).toMatch(/Sin acuse en 30 s/);
    expect(nota).toMatch(/1 supervisor/);
    expect(alerts.escalation.isPending(id)).toBe(true); // vuelve a insistir

    // El acuse cancela el siguiente intento.
    expect((await post(`/reports/${id}/ack`, tokens.sup)).statusCode).toBe(200);
    expect(alerts.escalation.isPending(id)).toBe(false);
    const despues = record(sup2, 'alert:emergency');
    clock.advance(30_000);
    await pause(100);
    expect(despues).toHaveLength(0);
  });

  it('un rojo normal escala con report:new; un deshacer/anulación también lo cancela', async () => {
    const sup2 = await connected(ids.sup2, 'supervisor');
    const row = await insertReport({ severidadIA: 'rojo' });
    await alerts.onConfirmed(row);
    expect(alerts.escalation.isPending(row.id)).toBe(true);
    const escalado = waitFor(sup2, 'report:new', forReport(row.id));
    clock.advance(30_000);
    await escalado;

    const anular = await post(`/reports/${row.id}/void`, tokens.sup, { motivo: 'falsa_alarma' });
    expect(anular.statusCode).toBe(200);
    expect(alerts.escalation.isPending(row.id)).toBe(false);
  });
});

describe('GET /rooms/:id/reports (HU-15 c. 3)', () => {
  it('la brigada ve las alertas de peligro de todas las salas y ninguna otra (RF-11)', async () => {
    const rojo1 = await insertReport({ severidadIA: 'rojo' });
    const rojo2 = await insertReport({
      severidadIA: 'rojo',
      roomId: ids.room2,
      zonaId: ids.zona2,
    });
    const ambar = await insertReport({ severidadIA: 'ambar' });
    const get = (room: string) =>
      app.inject({ method: 'GET', url: `/api/rooms/${room}/reports`, headers: auth(tokens.bri) });

    const res = await get('brigada');
    expect(res.statusCode, res.body).toBe(200);
    const lista = res.json<ReportListResponse>().reports.map((r) => r.id);
    expect(lista).toEqual(expect.arrayContaining([rojo1.id, rojo2.id]));
    expect(lista).not.toContain(ambar.id);
    expect((await get(ids.room1)).statusCode).toBe(403);
  });

  it('un ámbar asignado a la brigada le llega con aviso y queda en su lista', async () => {
    const bri = await connected(ids.bri, 'brigada');
    const avisos = record(bri, 'report:new');
    const ambar = await insertReport({ severidadIA: 'ambar' });
    const res = await app.inject({
      method: 'POST',
      url: `/api/reports/${ambar.id}/assign`,
      headers: auth(tokens.sup),
      payload: { responsable: 'Brigada de emergencia', accion: 'Evacuar la zona' },
    });
    expect(res.statusCode, res.body).toBe(200);
    await vi.waitFor(() => expect(avisos).toHaveLength(1));
    expect(JSON.stringify(avisos[0])).toContain('Evacuar la zona');
    const lista = await app.inject({
      method: 'GET',
      url: '/api/rooms/brigada/reports',
      headers: auth(tokens.bri),
    });
    const primero = lista.json<ReportListResponse>().reports[0];
    expect(primero).toMatchObject({ id: ambar.id, accionBrigada: 'Evacuar la zona' });
  });

  it('la brigada ve primero la última alerta modificada, aunque sea la más antigua', async () => {
    const antigua = await insertReport({
      severidadIA: 'rojo',
      creadoEn: new Date('2026-11-26T06:00:00.000Z'),
    });
    const reciente = await insertReport({ severidadIA: 'rojo' });
    const primeras = async () =>
      (
        await app.inject({
          method: 'GET',
          url: '/api/rooms/brigada/reports',
          headers: auth(tokens.bri),
        })
      )
        .json<ReportListResponse>()
        .reports.map((r) => r.id)
        .filter((id) => id === antigua.id || id === reciente.id);
    expect(await primeras()).toEqual([reciente.id, antigua.id]);

    const post = (url: string, token: string, payload: object) =>
      app.inject({ method: 'POST', url, headers: auth(token), payload });
    const asignada = await post(`/api/reports/${antigua.id}/assign`, tokens.sup, {
      responsable: 'Brigada de emergencia',
      accion: 'Evacuar la zona',
    });
    expect(asignada.statusCode, asignada.body).toBe(200);
    expect(await primeras()).toEqual([antigua.id, reciente.id]);

    // El "Recibido" de la brigada no cambia el orden.
    const ack = await post(`/api/reports/${reciente.id}/ack`, tokens.bri, {});
    expect(ack.statusCode, ack.body).toBe(200);
    expect(await primeras()).toEqual([antigua.id, reciente.id]);
  });

  it('ordena peligro primero y luego lo más reciente, con filtros', async () => {
    const t = (min: number) => new Date(Date.parse('2026-11-26T08:00:00.000Z') + min * 60_000);
    const base = { roomId: ids.room2, zonaId: ids.zona2 };
    const verdeViejo = await insertReport({
      ...base,
      severidadIA: 'verde',
      enviadoEn: t(0),
      creadoEn: t(0),
    });
    const ambarNuevo = await insertReport({
      ...base,
      severidadIA: 'ambar',
      enviadoEn: t(30),
      creadoEn: t(30),
    });
    const ambarViejo = await insertReport({
      ...base,
      severidadIA: 'ambar',
      enviadoEn: t(10),
      creadoEn: t(10),
    });
    const rojoNuevo = await insertReport({
      ...base,
      severidadIA: 'rojo',
      enviadoEn: t(40),
      creadoEn: t(40),
    });
    // Ámbar de la IA subido a rojo por el supervisor y más antiguo que el otro rojo.
    const subido = await insertReport({
      ...base,
      tipo: 'gas',
      severidadIA: 'ambar',
      severidadFinal: 'rojo',
      estado: 'RECIBIDO',
      enviadoEn: t(20),
      creadoEn: t(20),
    });
    await insertReport({ ...base, estado: 'BORRADOR', enviadoEn: null });
    await insertReport({ ...base, estado: 'ANULADO', enviadoEn: t(5) });

    const get = async (query = '', token = tokens.sup, room = ids.room2) => {
      const res = await app.inject({
        method: 'GET',
        url: `/api/rooms/${room}/reports${query}`,
        headers: auth(token),
      });
      expect(res.statusCode, res.body).toBe(200);
      return res.json<ReportListResponse>().reports.map((r) => r.id);
    };

    // Las emergencias de la prueba anterior también caen en la zona 2: se miran solo estas.
    const mias = [verdeViejo, ambarNuevo, ambarViejo, rojoNuevo, subido].map((r) => r.id);
    const solo = (list: string[]) => list.filter((id) => mias.includes(id));
    expect(solo(await get())).toEqual([
      rojoNuevo.id,
      subido.id,
      ambarNuevo.id,
      ambarViejo.id,
      verdeViejo.id,
    ]);
    expect(solo(await get('?estado=RECIBIDO'))).toEqual([subido.id]);
    expect(solo(await get('?tipo=gas'))).toEqual([subido.id]);
    expect(solo(await get('?severidad=ambar'))).toEqual([ambarNuevo.id, ambarViejo.id]);
    expect(await get(`?zonaId=${ids.zona1}`)).toEqual([]);
    expect(await get('?estado=BORRADOR')).toEqual([]);
    // Por slug y como HSE.
    expect(solo(await get('', tokens.hse, 'zona-2-dia'))).toHaveLength(5);

    const noExiste = await app.inject({
      method: 'GET',
      url: '/api/rooms/sala-inventada/reports',
      headers: auth(tokens.sup),
    });
    expect(noExiste.statusCode).toBe(404);
  });

  it('un reporte anónimo oculta su autor al supervisor y no a HSE', async () => {
    const row = await insertReport({ roomId: ids.room2, zonaId: ids.zona2, anonimo: true });
    const ver = async (token: string) => {
      const res = await app.inject({
        method: 'GET',
        url: `/api/rooms/${ids.room2}/reports`,
        headers: auth(token),
      });
      return res.json<ReportListResponse>().reports.find((r) => r.id === row.id)!;
    };
    expect((await ver(tokens.sup)).autorId).toBeNull();
    expect((await ver(tokens.hse)).autorId).toBe(ids.op1);
  });
});

describe('aviso de ayuda (RF-19, CU-06 4b)', () => {
  it('help:request llega a la sala del operario', async () => {
    const sup = await inRoom1(ids.sup, 'supervisor');
    const aviso = waitFor(sup, 'help:request');
    const res = await post('/rooms/me/help', tokens.op1, { mensaje: 'No me entiende la app' });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json<HelpResponse>()).toEqual({
      enviado: true,
      room: 'room:zona-1-dia',
      salaId: ids.room1,
    });
    expect(await aviso).toEqual({
      operario: { id: ids.op1, nombre: 'Juan Quispe' },
      mensaje: 'No me entiende la app',
    });

    const sinMensaje = waitFor(sup, 'help:request');
    expect((await post('/rooms/me/help', tokens.op1)).statusCode).toBe(200);
    expect(await sinMensaje).toEqual({ operario: { id: ids.op1, nombre: 'Juan Quispe' } });
  });

  it('sin sala responde 409 con un mensaje amable', async () => {
    const res = await post('/rooms/me/help', tokens.opSinSala, {});
    expect(res.statusCode).toBe(409);
    expect(res.json().mensaje).toMatch(/Todavía no estás en una sala/);
  });
});

describe('autenticación y roles (401 / 403)', () => {
  it('sin token responde 401', async () => {
    const row = await insertReport();
    const rutas: [string, string][] = [
      ['POST', `/api/reports/${row.id}/ack`],
      ['POST', `/api/reports/${row.id}/assign`],
      ['POST', `/api/reports/${row.id}/close`],
      ['POST', `/api/reports/${row.id}/void`],
      ['POST', `/api/reports/${row.id}/undo`],
      ['POST', `/api/reports/${row.id}/cancel`],
      ['POST', '/api/reports/emergency'],
      ['PATCH', `/api/reports/${row.id}/emergency`],
      ['PATCH', `/api/reports/${row.id}/severity`],
      ['GET', `/api/rooms/${ids.room1}/reports`],
      ['POST', '/api/rooms/me/help'],
    ];
    for (const [method, path] of rutas) {
      const res = await app.inject({ method: method as 'GET', url: path });
      expect(res.statusCode, `${method} ${path}`).toBe(401);
    }
  });

  it('cada rol solo usa sus rutas', async () => {
    const row = await insertReport();
    const forbidden: [string, string, string][] = [
      [tokens.op1, 'POST', `/api/reports/${row.id}/ack`],
      [tokens.op1, 'POST', `/api/reports/${row.id}/void`],
      [tokens.op1, 'GET', `/api/rooms/${ids.room1}/reports`],
      [tokens.bri, 'POST', `/api/reports/${row.id}/assign`],
      [tokens.bri, 'POST', `/api/reports/${row.id}/close`],
      [tokens.bri, 'GET', `/api/rooms/${ids.room1}/reports`],
      [tokens.sup, 'POST', `/api/reports/${row.id}/undo`],
      [tokens.sup, 'POST', `/api/reports/${row.id}/cancel`],
      [tokens.sup, 'POST', '/api/reports/emergency'],
      [tokens.sup, 'POST', '/api/rooms/me/help'],
      [tokens.hse, 'POST', '/api/reports/emergency'],
    ];
    for (const [token, method, path] of forbidden) {
      const res = await app.inject({
        method: method as 'GET',
        url: path,
        headers: auth(token),
        ...(method === 'POST' ? { payload: {} } : {}),
      });
      expect(res.statusCode, `${method} ${path}`).toBe(403);
    }
  });

  it('un supervisor no gestiona borradores del operario', async () => {
    const borrador = await insertReport({ estado: 'BORRADOR', enviadoEn: null });
    const res = await post(`/reports/${borrador.id}/ack`, tokens.sup);
    expect(res.statusCode).toBe(409);
    expect(res.json().error).toBe('aun_no_enviado');
  });
});
