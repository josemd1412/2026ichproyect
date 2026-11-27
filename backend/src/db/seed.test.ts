/**
 * Bandera verde de B4: sobre un SQLite temporal y limpio se aplica la migración con la CLI de Prisma,
 * se ejecuta el seed y se verifican los conteos. También cubre checkDb, el hash del PIN y la
 * idempotencia del seed.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runSeed } from '../../prisma/seed/index';
import { checkDb, createPrismaClient, type PrismaClient } from './client';
import { BACKEND_DIR } from './database-url';
import { hashPin, verifyPin } from './pin';

const PRISMA_BIN = resolve(BACKEND_DIR, 'node_modules', '.bin', 'prisma');
const MIGRATIONS_DIR = resolve(BACKEND_DIR, 'prisma', 'migrations');

describe('base de datos (B4)', () => {
  let dir: string;
  let prisma: PrismaClient;

  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), 'safemine-db-'));
    const url = `file:${join(dir, 'test.db')}`;
    execFileSync(PRISMA_BIN, ['migrate', 'deploy'], {
      cwd: BACKEND_DIR,
      env: { ...process.env, DATABASE_URL: url },
      stdio: 'pipe',
    });
    prisma = createPrismaClient(url);
    await runSeed(prisma, () => {});
  }, 60_000);

  afterAll(async () => {
    await prisma?.$disconnect();
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  it('crea 1 área, 3 zonas, 2 turnos, 6 salas y 5 usuarios con perfil', async () => {
    expect(await prisma.area.count()).toBe(1);
    expect(await prisma.zone.count()).toBe(3);
    expect(await prisma.shift.count()).toBe(2);
    expect(await prisma.room.count()).toBe(6);
    expect(await prisma.user.count()).toBe(5);
    expect(await prisma.profile.count()).toBe(5);
    const roles = (await prisma.user.findMany({ select: { rol: true } })).map((u) => u.rol).sort();
    // `brigada` (BRI001) lo agrega el seed 05-brigada.ts de BE1.
    expect(roles).toEqual(['admin', 'brigada', 'hse', 'operario', 'supervisor']);
  });

  it('aplica los valores por defecto del perfil, incluidos los Json', async () => {
    const op = await prisma.user.findUniqueOrThrow({
      where: { codigo: 'OP001' },
      include: { perfil: true, sala: true },
    });
    expect(op.sala?.slug).toBe('zona-1-dia');
    expect(op.perfil).toMatchObject({
      tema: 'oscuro',
      modoSilencio: false,
      racha: 0,
      insignias: [],
      emociones: [],
    });
    expect(await verifyPin('1111', op.pinHash)).toBe(true);
    expect(await verifyPin('0000', op.pinHash)).toBe(false);
  });

  it('es idempotente: correr el seed otra vez no duplica filas', async () => {
    await runSeed(prisma, () => {});
    expect(await prisma.room.count()).toBe(6);
    expect(await prisma.user.count()).toBe(5);
  });

  it('checkDb devuelve ok con la base y error si no puede consultarla', async () => {
    expect(await checkDb(prisma)).toBe('ok');
    const broken = createPrismaClient(`file:${join(dir, 'no-existe', 'x.db')}`);
    expect(await checkDb(broken)).toBe('error');
    await broken.$disconnect().catch(() => {});
  });
});

describe('PIN', () => {
  it('genera hashes con sal distinta y rechaza formatos inválidos', async () => {
    const a = await hashPin('1234');
    const b = await hashPin('1234');
    expect(a).not.toBe(b);
    expect(a.startsWith('scrypt$')).toBe(true);
    expect(await verifyPin('1234', b)).toBe(true);
    expect(await verifyPin('1234', 'texto-cualquiera')).toBe(false);
  });
});

describe('migraciones', () => {
  // Prisma 7.10.1 genera `DEFAULT []` sin comillas para columnas Json en SQLite (ver prisma/README.md).
  it('no contienen valores por defecto Json sin comillas', () => {
    for (const entry of readdirSync(MIGRATIONS_DIR, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const sql = readFileSync(join(MIGRATIONS_DIR, entry.name, 'migration.sql'), 'utf8');
      expect(sql, entry.name).not.toMatch(/DEFAULT\s+[[{]/);
    }
  });
});
