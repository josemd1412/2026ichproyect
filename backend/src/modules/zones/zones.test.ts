/**
 * Bandera verde de FE5 (backend): `GET /api/zones` sobre un SQLite temporal con el seed base.
 */
import { ZonesResponse } from '@safemine/shared';
import type { FastifyInstance } from 'fastify';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SEED_SHIFTS, SEED_ZONES } from '../../../prisma/seed/00-base';
import { runSeed } from '../../../prisma/seed/index';
import { buildApp } from '../../app';
import { loadConfig } from '../../config/env';
import { createPrismaClient, type PrismaClient } from '../../db/client';
import { BACKEND_DIR } from '../../db/database-url';
import { discoverModules } from '../../plugins/modules';
import zoneRoutes from './routes';

const PRISMA_BIN = resolve(BACKEND_DIR, 'node_modules', '.bin', 'prisma');
const MODULES_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..');

describe('GET /api/zones (FE5)', () => {
  let dir: string;
  let prisma: PrismaClient;
  let app: FastifyInstance;

  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), 'safemine-zones-'));
    const url = `file:${join(dir, 'test.db')}`;
    execFileSync(PRISMA_BIN, ['migrate', 'deploy'], {
      cwd: BACKEND_DIR,
      env: { ...process.env, DATABASE_URL: url },
      stdio: 'pipe',
    });
    prisma = createPrismaClient(url);
    await runSeed(prisma, () => {});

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
      extraModules: [async (api) => api.register(zoneRoutes, { prisma })],
    });
    await app.ready();
  }, 60_000);

  afterAll(async () => {
    await app?.close();
    await prisma?.$disconnect();
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  async function tokenFor(codigo: string) {
    const user = await prisma.user.findUniqueOrThrow({ where: { codigo } });
    return { user, token: app.jwt.sign({ sub: user.id, role: user.rol }) };
  }

  it('se registra como módulo (src/modules/zones/routes.ts)', async () => {
    const names = (await discoverModules(MODULES_DIR)).map((m) => m.name);
    expect(names).toContain('zones');
  });

  it('responde 401 sin token', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/zones' });
    expect(res.statusCode).toBe(401);
  });

  it('devuelve las zonas y turnos del área del operario, y su supervisor', async () => {
    const { user, token } = await tokenFor('OP001');
    const res = await app.inject({
      method: 'GET',
      url: '/api/zones',
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.statusCode).toBe(200);
    const body = ZonesResponse.parse(res.json());
    expect(body.zonas.map((z) => z.nombre)).toEqual([...SEED_ZONES]);
    expect(body.zonas.every((z) => z.areaId === user.areaId)).toBe(true);
    expect(body.turnos.map((t) => t.nombre)).toEqual(SEED_SHIFTS.map((s) => s.nombre));
    expect(body.turnos[0]).toMatchObject({ horaInicio: '07:00', horaFin: '19:00' });
    expect(body.supervisor?.nombre).toBe('Rosa Huamán');
  });

  it('cualquier rol autenticado puede leerlo; sin sala no hay supervisor', async () => {
    const { token } = await tokenFor('HSE001');
    const res = await app.inject({
      method: 'GET',
      url: '/api/zones',
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.statusCode).toBe(200);
    const body = ZonesResponse.parse(res.json());
    expect(body.zonas).toHaveLength(SEED_ZONES.length);
    expect(body.supervisor).toBeNull();
  });

  it('filtra por areaId (un área sin zonas devuelve una lista vacía)', async () => {
    const otra = await prisma.area.create({ data: { nombre: 'Tajo Norte' } });
    await prisma.zone.create({ data: { nombre: 'Rampa 1', areaId: otra.id } });
    const { token } = await tokenFor('OP001');
    const headers = { authorization: `Bearer ${token}` };

    const res = await app.inject({ method: 'GET', url: `/api/zones?areaId=${otra.id}`, headers });
    expect(res.statusCode).toBe(200);
    expect(ZonesResponse.parse(res.json()).zonas.map((z) => z.nombre)).toEqual(['Rampa 1']);

    const vacia = await app.inject({ method: 'GET', url: '/api/zones?areaId=no-existe', headers });
    expect(ZonesResponse.parse(vacia.json()).zonas).toEqual([]);
  });
});
