/**
 * Bandera verde del simulador (BE12; HU-22 criterio 2): sobre la app real (todos los módulos,
 * `LLM_PROVIDER=mock`) escuchando en un puerto local y un SQLite temporal con el seed completo,
 * `runSimulation` inicia sesión como operarios, envía reportes por la API y el supervisor los recibe
 * por Socket.IO y da el acuse.
 */
import type { FastifyInstance } from 'fastify';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runSeed } from '../prisma/seed/index';
import { credentialsFor, knownRooms, runSimulation, SimulatorError } from '../scripts/simulator';
import { buildApp } from '../src/app';
import { loadConfig } from '../src/config/env';
import { disconnectPrisma, getPrisma } from '../src/db/client';
import { BACKEND_DIR } from '../src/db/database-url';

const PRISMA_BIN = resolve(BACKEND_DIR, 'node_modules', '.bin', 'prisma');

let dir: string;
let app: FastifyInstance;
let url: string;
const prevDemo = process.env['SEED_DEMO'];

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'safemine-sim-'));
  const dbUrl = `file:${join(dir, 'test.db')}`;
  execFileSync(PRISMA_BIN, ['migrate', 'deploy'], {
    cwd: BACKEND_DIR,
    env: { ...process.env, DATABASE_URL: dbUrl },
    stdio: 'pipe',
  });
  process.env['DATABASE_URL'] = dbUrl;
  process.env['SEED_DEMO'] = '1';
  await runSeed(getPrisma(), () => {});

  app = await buildApp({
    config: loadConfig({
      NODE_ENV: 'test',
      JWT_SECRET: 'secreto-de-prueba',
      DATABASE_URL: dbUrl,
      LLM_PROVIDER: 'mock',
    }),
    staticDir: join(dir, 'sin-frontend'),
  });
  await app.listen({ port: 0, host: '127.0.0.1' });
  url = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`;
}, 120_000);

afterAll(async () => {
  await app?.close();
  await disconnectPrisma();
  if (prevDemo === undefined) delete process.env['SEED_DEMO'];
  else process.env['SEED_DEMO'] = prevDemo;
  if (dir) rmSync(dir, { recursive: true, force: true });
});

describe('simulador (BE12)', () => {
  it('conoce las 6 salas y sus credenciales de demostración', () => {
    expect(knownRooms()).toHaveLength(6);
    for (const sala of knownRooms()) {
      const { operarios, supervisor } = credentialsFor(sala);
      expect(operarios.length, sala).toBeGreaterThanOrEqual(1);
      expect(supervisor, sala).not.toBeNull();
    }
    expect(credentialsFor('zona-3-dia').operarios.map((o) => o.codigo)).toContain('OP002');
  });

  it('envía 3 reportes por la API y llegan a la sala del supervisor', async () => {
    const lineas: string[] = [];
    const result = await runSimulation({
      url,
      sala: 'zona-1-dia',
      intervaloSeg: 0.05,
      cantidad: 3,
      emergencias: false,
      supervisor: true,
      semilla: 22,
      log: (l) => lineas.push(l),
    });
    expect(result).toMatchObject({ enviados: 3, fallidos: 0, recibidosEnSala: 3, acuses: 3 });

    const prisma = getPrisma();
    const nuevos = await prisma.report.findMany({
      where: { clientId: { startsWith: 'sim-' } },
      include: { sala: true },
    });
    expect(nuevos).toHaveLength(3);
    for (const r of nuevos) {
      expect(r.sala?.slug).toBe('zona-1-dia');
      expect(r.estado).toBe('RECIBIDO');
    }
    expect(lineas.some((l) => l.includes('Simulación terminada'))).toBe(true);
  }, 30_000);

  it('rechaza una sala que no existe con un mensaje en español', async () => {
    await expect(
      runSimulation({
        url,
        sala: 'zona-9-dia',
        intervaloSeg: 1,
        cantidad: 1,
        emergencias: false,
        supervisor: false,
        semilla: 1,
        log: () => {},
      }),
    ).rejects.toThrow(SimulatorError);
  });
});
