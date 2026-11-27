/**
 * Bandera verde de BE5 (con base de datos): sobre un SQLite temporal se aplica la migración, se
 * ejecuta el seed (dos veces) y se prueban `findProtocol` y las rutas de lectura.
 */
import { RISK_TYPES } from '@safemine/shared';
import type { FastifyInstance } from 'fastify';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SEED_PROTOCOLS } from '../../../prisma/seed/10-protocols';
import { runSeed } from '../../../prisma/seed/index';
import { buildApp } from '../../app';
import { loadConfig } from '../../config/env';
import { createPrismaClient, type PrismaClient } from '../../db/client';
import { BACKEND_DIR } from '../../db/database-url';
import { discoverModules } from '../../plugins/modules';
import { findProtocol, formatCitation } from './index';
import protocolRoutes from './routes';

const PRISMA_BIN = resolve(BACKEND_DIR, 'node_modules', '.bin', 'prisma');
const MODULES_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..');

describe('protocolos con base de datos (BE5)', () => {
  let dir: string;
  let prisma: PrismaClient;
  let app: FastifyInstance;

  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), 'safemine-protocols-'));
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
      extraModules: [async (api) => api.register(protocolRoutes, { prisma })],
    });
    await app.ready();
  }, 60_000);

  afterAll(async () => {
    await app?.close();
    await prisma?.$disconnect();
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  describe('seed 10-protocols', () => {
    it('carga todo el catálogo y cubre cada RiskType', async () => {
      expect(await prisma.protocol.count()).toBe(SEED_PROTOCOLS.length);
      const tipos = new Set((await prisma.protocol.findMany()).map((p) => p.tipo));
      for (const tipo of RISK_TYPES) expect(tipos.has(tipo), tipo).toBe(true);
    });

    it('es idempotente: correr el seed otra vez no duplica protocolos', async () => {
      await runSeed(prisma, () => {});
      expect(await prisma.protocol.count()).toBe(SEED_PROTOCOLS.length);
    });
  });

  describe('findProtocol', () => {
    it('elige el protocolo más pertinente del tipo por palabras clave', async () => {
      const p = await findProtocol('derrame', 'Se regó ácido en la planta', prisma);
      expect(p.codigo).toBe('P-DER-02');
      expect(formatCitation(p)).toMatch(/^Según el protocolo P-DER-02: /);
    });

    it('ignora los protocolos inactivos', async () => {
      await prisma.protocol.update({ where: { codigo: 'P-DER-02' }, data: { activo: false } });
      try {
        const p = await findProtocol('derrame', 'Se regó ácido en la planta', prisma);
        expect(p.codigo).not.toBe('P-DER-02');
        expect(p.tipo).toBe('derrame');
      } finally {
        await prisma.protocol.update({ where: { codigo: 'P-DER-02' }, data: { activo: true } });
      }
    });

    it('devuelve el genérico P-GEN-00 si el tipo no tiene protocolos activos', async () => {
      await prisma.protocol.updateMany({ where: { tipo: 'otro' }, data: { activo: false } });
      try {
        const p = await findProtocol('otro', 'algo raro', prisma);
        expect(p.codigo).toBe('P-GEN-00');
        expect(formatCitation(p)).toBe(
          'Según el protocolo P-GEN-00: aléjate del peligro y espera al supervisor.',
        );
      } finally {
        await prisma.protocol.updateMany({ where: { tipo: 'otro' }, data: { activo: true } });
      }
    });
  });

  describe('rutas', () => {
    it('el registro automático encuentra el módulo protocols', async () => {
      const names = (await discoverModules(MODULES_DIR)).map((m) => m.name);
      expect(names).toContain('protocols');
    });

    it('responden 401 sin token', async () => {
      const id = (await prisma.protocol.findFirstOrThrow()).id;
      for (const url of ['/api/protocols', `/api/protocols/${id}`]) {
        const res = await app.inject({ method: 'GET', url });
        expect(res.statusCode, url).toBe(401);
      }
    });

    it('GET /api/protocols responde 200 a cualquier rol autenticado y filtra por tipo', async () => {
      for (const role of ['operario', 'supervisor', 'hse'] as const) {
        const token = app.jwt.sign({ sub: 'u1', role });
        const res = await app.inject({
          method: 'GET',
          url: '/api/protocols',
          headers: { authorization: `Bearer ${token}` },
        });
        expect(res.statusCode, role).toBe(200);
        expect(res.json().protocols).toHaveLength(SEED_PROTOCOLS.length);
      }

      const token = app.jwt.sign({ sub: 'u1', role: 'operario' });
      const res = await app.inject({
        method: 'GET',
        url: '/api/protocols?tipo=electrico&activo=true',
        headers: { authorization: `Bearer ${token}` },
      });
      expect(res.statusCode).toBe(200);
      const codes = res.json().protocols.map((p: { codigo: string }) => p.codigo);
      expect(codes).toEqual(['P-ELE-01', 'P-ELE-02', 'P-ELE-03']);
    });

    it('GET /api/protocols/:id responde 200 con el protocolo y 404 si no existe', async () => {
      const row = await prisma.protocol.findUniqueOrThrow({ where: { codigo: 'P-ELE-01' } });
      const headers = { authorization: `Bearer ${app.jwt.sign({ sub: 'u1', role: 'operario' })}` };
      const ok = await app.inject({ method: 'GET', url: `/api/protocols/${row.id}`, headers });
      expect(ok.statusCode).toBe(200);
      expect(ok.json().protocol).toMatchObject({ codigo: 'P-ELE-01', tipo: 'electrico' });
      expect(ok.json().protocol.pasosInmediatos.length).toBeGreaterThan(0);

      const missing = await app.inject({ method: 'GET', url: '/api/protocols/no-existe', headers });
      expect(missing.statusCode).toBe(404);
      expect(missing.json()).toEqual({
        error: 'Not Found',
        mensaje: 'No se encontró el protocolo.',
      });
    });
  });
});
