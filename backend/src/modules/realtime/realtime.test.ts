/**
 * Bandera verde de BE2: salas en tiempo real con clientes `socket.io-client` reales sobre `buildApp()`
 * (puerto efímero) y un SQLite temporal (migración + seed), como `auth/auth.test.ts`.
 *
 * Cubre RF-13, HU-01 criterio 4 ("estoy en zona 4") y HU-15 criterio 4 (*awareness*).
 */
import {
  BRIGADE_ROOM,
  Report,
  type ClientToServerEvents,
  type RoomJoinAck,
  type RoomPresencePayload,
  type ServerToClientEvents,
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
import { disconnectPrisma, getPrisma } from '../../db/client';
import { BACKEND_DIR } from '../../db/database-url';
import { emitToBrigade, emitToRoom, emitToUser, ROOM_JOIN_ERRORS } from './index';
import realtimeModule from './routes';

type Client = Socket<ServerToClientEvents, ClientToServerEvents>;

const PRISMA_BIN = resolve(BACKEND_DIR, 'node_modules', '.bin', 'prisma');

const config = loadConfig({
  NODE_ENV: 'test',
  JWT_SECRET: 'secreto-de-prueba',
  DATABASE_URL: 'file:./no-se-usa.db',
});

let dir: string;
let app: FastifyInstance;
let url: string;
const clients: Client[] = [];

/** Ids de las salas y usuarios del seed (más un segundo operario creado aquí). */
const ids = {} as Record<
  'zona1' | 'zona2' | 'dia' | 'op1' | 'op2' | 'sup' | 'hse' | 'bri' | 'adm',
  string
>;

function report(id: string) {
  return Report.parse({
    id,
    autorId: ids.op1,
    zonaId: ids.zona1,
    tipo: 'derrame',
    ubicacion: null,
    descripcion: 'Derrame de aceite',
    transcripcion: 'reporto derrame de aceite en zona 1',
    personasAfectadas: null,
    severidadIA: 'rojo',
    severidadFinal: null,
    confianza: 0.9,
    emergencia: true,
    anonimo: false,
    provisional: false,
    estado: 'ENVIADO',
    protocoloId: null,
    creadoEn: '2026-11-26T10:00:00.000Z',
  });
}

function tokenFor(userId: string, role: string): string {
  return app.jwt.sign({ sub: userId, role } as never);
}

/** Crea un cliente sin conectar (para poder registrar oyentes antes de conectarse). */
function client(userId: string, role: string): Client {
  const socket: Client = connectClient(url, {
    auth: { token: tokenFor(userId, role) },
    transports: ['websocket'],
    autoConnect: false,
    reconnection: false,
    forceNew: true,
  });
  clients.push(socket);
  return socket;
}

async function connected(userId: string, role: string): Promise<Client> {
  const socket = client(userId, role);
  await new Promise<void>((ok, fail) => {
    socket.once('connect', () => ok());
    socket.once('connect_error', fail);
    socket.connect();
  });
  return socket;
}

function joinRoom(socket: Client, payload: unknown): Promise<RoomJoinAck> {
  return new Promise((ok) => socket.emit('room:join', payload as never, ok));
}

/** Espera un evento que cumpla la condición (o falla tras `ms`). */
function waitFor<E extends keyof ServerToClientEvents>(
  socket: Client,
  event: E,
  predicate: (payload: Parameters<ServerToClientEvents[E]>[0]) => boolean = () => true,
  ms = 2000,
): Promise<Parameters<ServerToClientEvents[E]>[0]> {
  return new Promise((ok, fail) => {
    const timer = setTimeout(() => {
      socket.off(event, listener as never);
      fail(new Error(`No llegó "${event}" en ${ms} ms`));
    }, ms);
    const listener = (payload: Parameters<ServerToClientEvents[E]>[0]) => {
      if (!predicate(payload)) return;
      clearTimeout(timer);
      socket.off(event, listener as never);
      ok(payload);
    };
    socket.on(event, listener as never);
  });
}

/** Registra los eventos recibidos para comprobar que algo **no** llegó. */
function record<E extends keyof ServerToClientEvents>(socket: Client, event: E): unknown[] {
  const got: unknown[] = [];
  socket.on(event, ((payload: unknown) => got.push(payload)) as never);
  return got;
}

const pause = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

const names = (p: RoomPresencePayload) => p.usuarios.map((u) => u.userId).sort();
const presenceIn = (room: string, users: string[]) => (p: RoomPresencePayload) =>
  p.room === room && JSON.stringify(names(p)) === JSON.stringify([...users].sort());

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'safemine-be2-'));
  const dbUrl = `file:${join(dir, 'test.db')}`;
  execFileSync(PRISMA_BIN, ['migrate', 'deploy'], {
    cwd: BACKEND_DIR,
    env: { ...process.env, DATABASE_URL: dbUrl },
    stdio: 'pipe',
  });
  process.env['DATABASE_URL'] = dbUrl;
  const prisma = getPrisma();
  await runSeed(prisma, () => {});

  const [r1, r2] = await Promise.all([
    prisma.room.findUniqueOrThrow({ where: { slug: 'zona-1-dia' } }),
    prisma.room.findUniqueOrThrow({ where: { slug: 'zona-2-dia' } }),
  ]);
  ids.zona1 = r1.zonaId;
  ids.zona2 = r2.zonaId;
  ids.dia = r1.turnoId;
  const byCode = async (codigo: string) =>
    (await prisma.user.findUniqueOrThrow({ where: { codigo } })).id;
  ids.op1 = await byCode('OP001');
  ids.sup = await byCode('SUP001');
  ids.hse = await byCode('HSE001');
  ids.bri = await byCode('BRI001');
  ids.adm = await byCode('ADM001');
  ids.op2 = (
    await prisma.user.create({
      data: { codigo: 'OP002', nombre: 'Ana Mamani', pinHash: 'x', rol: 'operario' },
    })
  ).id;

  const noDir = join(dir, 'sin-modulos');
  app = await buildApp({
    config,
    modulesDir: noDir,
    staticDir: noDir,
    extraModules: [realtimeModule],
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

describe('room:join (RF-13)', () => {
  it('rechaza la conexión sin token', async () => {
    const socket: Client = connectClient(url, {
      transports: ['websocket'],
      reconnection: false,
      forceNew: true,
    });
    clients.push(socket);
    const err = await new Promise<Error>((ok) => socket.once('connect_error', ok));
    expect(err.message).toMatch(/No autorizado/);
  });

  it('un operario se une a su sala, recibe el ack y se guarda User.roomId', async () => {
    const op = await connected(ids.op2, 'operario');
    const presence = waitFor(op, 'room:presence', presenceIn('room:zona-2-dia', [ids.op2]));
    const ack = await joinRoom(op, { zonaId: ids.zona2, turnoId: ids.dia });
    expect(ack).toEqual({ ok: true, room: 'room:zona-2-dia' });
    const p = await presence;
    expect(p.usuarios).toEqual([{ userId: ids.op2, nombre: 'Ana Mamani', rol: 'operario' }]);

    const room = await getPrisma().room.findUniqueOrThrow({ where: { slug: 'zona-2-dia' } });
    const user = await getPrisma().user.findUniqueOrThrow({ where: { id: ids.op2 } });
    expect(user.roomId).toBe(room.id);
  });

  it('rechaza un payload inválido y una sala inexistente', async () => {
    const op = await connected(ids.op1, 'operario');
    expect(await joinRoom(op, { zonaId: ids.zona1 })).toEqual({
      ok: false,
      error: ROOM_JOIN_ERRORS.invalid,
    });
    expect(await joinRoom(op, { zonaId: 'zona-x', turnoId: ids.dia })).toEqual({
      ok: false,
      error: ROOM_JOIN_ERRORS.notFound,
    });
  });

  it('rechaza un rol no autorizado (admin) y acepta HSE en cualquier sala', async () => {
    const adm = await connected(ids.adm, 'admin');
    expect(await joinRoom(adm, { zonaId: ids.zona1, turnoId: ids.dia })).toEqual({
      ok: false,
      error: ROOM_JOIN_ERRORS.forbidden,
    });

    const hse = await connected(ids.hse, 'hse');
    expect(await joinRoom(hse, { zonaId: ids.zona2, turnoId: ids.dia })).toMatchObject({
      ok: true,
    });
    expect(await joinRoom(hse, { zonaId: ids.zona1, turnoId: ids.dia })).toMatchObject({
      ok: true,
    });
  });
});

describe('presencia (HU-15 criterio 4)', () => {
  it('se emite a la sala al entrar y al salir', async () => {
    const sup = await connected(ids.sup, 'supervisor');
    expect(await joinRoom(sup, { zonaId: ids.zona1, turnoId: ids.dia })).toMatchObject({
      ok: true,
    });

    const entered = waitFor(
      sup,
      'room:presence',
      presenceIn('room:zona-1-dia', [ids.sup, ids.op1]),
    );
    const op = await connected(ids.op1, 'operario');
    await joinRoom(op, { zonaId: ids.zona1, turnoId: ids.dia });
    const p = await entered;
    expect(p.usuarios.find((u) => u.userId === ids.sup)).toMatchObject({
      nombre: 'Rosa Huamán',
      rol: 'supervisor',
    });

    const left = waitFor(sup, 'room:presence', presenceIn('room:zona-1-dia', [ids.sup]));
    op.disconnect();
    await left;
  });

  it('un usuario con varios sockets aparece una vez y sigue presente mientras le quede uno', async () => {
    const sup = await connected(ids.sup, 'supervisor');
    await joinRoom(sup, { zonaId: ids.zona1, turnoId: ids.dia });

    const a = await connected(ids.op1, 'operario');
    const b = await connected(ids.op1, 'operario');
    const both = waitFor(sup, 'room:presence', (p) => p.usuarios.length === 2);
    await joinRoom(a, { zonaId: ids.zona1, turnoId: ids.dia });
    await joinRoom(b, { zonaId: ids.zona1, turnoId: ids.dia });
    expect(names(await both)).toEqual([ids.op1, ids.sup].sort());
    await pause(100); // deja pasar la presencia de la segunda entrada

    // Al cerrar uno de los dos sockets, el operario sigue en la lista.
    const seen = record(sup, 'room:presence') as RoomPresencePayload[];
    a.disconnect();
    await pause(200);
    expect(seen.length).toBeGreaterThan(0);
    expect(names(seen.at(-1)!)).toEqual([ids.op1, ids.sup].sort());

    const afterBoth = waitFor(sup, 'room:presence');
    b.disconnect();
    expect(names(await afterBoth)).toEqual([ids.sup]);
  });
});

describe('aislamiento y cambio de zona (HU-01 criterio 4)', () => {
  it('un evento de la zona 1 no llega a la zona 2', async () => {
    const z1 = await connected(ids.op1, 'operario');
    const z2 = await connected(ids.op2, 'operario');
    await joinRoom(z1, { zonaId: ids.zona1, turnoId: ids.dia });
    await joinRoom(z2, { zonaId: ids.zona2, turnoId: ids.dia });
    const z2Got = record(z2, 'report:new');

    const arrived = waitFor(z1, 'report:new');
    expect(await emitToRoom('zona-1-dia', 'report:new', { report: report('r-z1') })).toBe(
      'room:zona-1-dia',
    );
    expect((await arrived).report.id).toBe('r-z1');
    await pause(200);
    expect(z2Got).toEqual([]);
  });

  it('emitToRoom acepta el id de la sala y valida el payload', async () => {
    const op = await connected(ids.op2, 'operario');
    await joinRoom(op, { zonaId: ids.zona2, turnoId: ids.dia });
    const room = await getPrisma().room.findUniqueOrThrow({ where: { slug: 'zona-2-dia' } });

    const arrived = waitFor(op, 'report:voided');
    await emitToRoom(room.id, 'report:voided', { reportId: 'r9', motivo: 'duplicado' });
    expect(await arrived).toEqual({ reportId: 'r9', motivo: 'duplicado' });

    await expect(
      emitToRoom(room.id, 'report:voided', { reportId: 'r9', motivo: 'otro' as never }),
    ).rejects.toThrow(/Payload no válido/);
    await expect(
      emitToRoom('sala-que-no-existe', 'report:voided', { reportId: 'r9', motivo: 'duplicado' }),
    ).rejects.toThrow(/No existe la sala/);
  });

  it('"estoy en zona 2": sale de la sala anterior, avisa la presencia y actualiza User.roomId', async () => {
    const sup = await connected(ids.sup, 'supervisor');
    await joinRoom(sup, { zonaId: ids.zona1, turnoId: ids.dia });
    const op = await connected(ids.op1, 'operario');
    await joinRoom(op, { zonaId: ids.zona1, turnoId: ids.dia });

    const supSees = waitFor(sup, 'room:presence', presenceIn('room:zona-1-dia', [ids.sup]));
    const opSees = waitFor(op, 'room:presence', presenceIn('room:zona-2-dia', [ids.op1]));
    expect(await joinRoom(op, { zonaId: ids.zona2, turnoId: ids.dia })).toEqual({
      ok: true,
      room: 'room:zona-2-dia',
    });
    await Promise.all([supSees, opSees]);

    const room2 = await getPrisma().room.findUniqueOrThrow({ where: { slug: 'zona-2-dia' } });
    const user = await getPrisma().user.findUniqueOrThrow({ where: { id: ids.op1 } });
    expect(user.roomId).toBe(room2.id);

    // Ya no recibe los eventos de la zona 1.
    const opGot = record(op, 'report:new');
    const supArrived = waitFor(sup, 'report:new');
    await emitToRoom('room:zona-1-dia', 'report:new', { report: report('r-cambio') });
    await supArrived;
    await pause(200);
    expect(opGot).toEqual([]);
  });
});

describe('brigada y avisos personales', () => {
  it('la brigada entra sola a BRIGADE_ROOM y recibe emitToBrigade; el resto no', async () => {
    const bri = client(ids.bri, 'brigada');
    const ready = waitFor(bri, 'room:presence', presenceIn(BRIGADE_ROOM, [ids.bri]));
    bri.connect();
    await ready;

    const op = await connected(ids.op1, 'operario');
    await joinRoom(op, { zonaId: ids.zona1, turnoId: ids.dia });
    const opGot = record(op, 'alert:emergency');

    const arrived = waitFor(bri, 'alert:emergency');
    emitToBrigade('alert:emergency', { report: report('r-roja'), protocolo: null });
    expect((await arrived).report.id).toBe('r-roja');
    await pause(200);
    expect(opGot).toEqual([]);

    // La brigada también puede unirse a una sala de zona sin salir de BRIGADE_ROOM.
    expect(await joinRoom(bri, { zonaId: ids.zona1, turnoId: ids.dia })).toMatchObject({
      ok: true,
    });
    const again = waitFor(bri, 'alert:emergency');
    emitToBrigade('alert:emergency', { report: report('r-roja-2'), protocolo: null });
    expect((await again).report.id).toBe('r-roja-2');
  });

  it('emitToUser llega a todos los sockets del usuario y a nadie más', async () => {
    const a = await connected(ids.op1, 'operario');
    const b = await connected(ids.op1, 'operario');
    const other = await connected(ids.op2, 'operario');
    // Tras el ack, la sesión de cada socket ya está abierta.
    await Promise.all(
      [a, b, other].map((s) => joinRoom(s, { zonaId: ids.zona1, turnoId: ids.dia })),
    );
    const otherGot = record(other, 'report:voided');

    const got = Promise.all([waitFor(a, 'report:voided'), waitFor(b, 'report:voided')]);
    emitToUser(ids.op1, 'report:voided', { reportId: 'r1', motivo: 'falsa_alarma' });
    expect(await got).toHaveLength(2);
    await pause(200);
    expect(otherGot).toEqual([]);
    expect(() =>
      emitToUser(ids.op1, 'report:voided', { reportId: '', motivo: 'falsa_alarma' }),
    ).toThrow(/Payload no válido/);
  });
});
