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

/**
 * Bandera verde de BE12 (HU-22 criterio 1, RNF-12): con `SEED_DEMO=1` el seed completo carga los
 * datos simulados (usuarios, vocabulario, reportes históricos y telemetría) y es idempotente.
 * En los demás tests los datos simulados se omiten (ver prisma/seed/demo.ts).
 */
describe('seed completo con datos simulados (BE12)', () => {
  let dir: string;
  let prisma: PrismaClient;
  const REFERENCIA = '2026-11-26T05:00:00.000Z';
  const prev = { demo: process.env['SEED_DEMO'], ref: process.env['SEED_FECHA_REFERENCIA'] };

  beforeAll(async () => {
    process.env['SEED_DEMO'] = '1';
    process.env['SEED_FECHA_REFERENCIA'] = REFERENCIA;
    dir = mkdtempSync(join(tmpdir(), 'safemine-demo-'));
    const url = `file:${join(dir, 'demo.db')}`;
    execFileSync(PRISMA_BIN, ['migrate', 'deploy'], {
      cwd: BACKEND_DIR,
      env: { ...process.env, DATABASE_URL: url },
      stdio: 'pipe',
    });
    prisma = createPrismaClient(url);
    await runSeed(prisma, () => {});
  }, 120_000);

  afterAll(async () => {
    await prisma?.$disconnect();
    if (dir) rmSync(dir, { recursive: true, force: true });
    for (const [key, value] of [
      ['SEED_DEMO', prev.demo],
      ['SEED_FECHA_REFERENCIA', prev.ref],
    ] as const) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  async function counts() {
    return {
      usuarios: await prisma.user.count(),
      perfiles: await prisma.profile.count(),
      zonas: await prisma.zone.count(),
      turnos: await prisma.shift.count(),
      protocolos: await prisma.protocol.count(),
      reportes: await prisma.report.count(),
      eventos: await prisma.reportEvent.count(),
      acciones: await prisma.correctiveAction.count(),
      reconocimientos: await prisma.recognition.count(),
      vocabArea: await prisma.vocabTerm.count({ where: { areaId: { not: null } } }),
      telemetria: await prisma.telemetryEvent.count(),
    };
  }

  it('crea ≥ 10 usuarios, 3 zonas, 2 turnos, ≥ 20 protocolos, ≥ 60 reportes y ≥ 100 términos', async () => {
    const c = await counts();
    expect(c).toMatchObject({ usuarios: 19, perfiles: 19, zonas: 3, turnos: 2, reportes: 64 });
    expect(c.protocolos).toBeGreaterThanOrEqual(20);
    expect(c.vocabArea).toBeGreaterThanOrEqual(100);
    expect(c.telemetria).toBeGreaterThan(0);
    const roles = new Set(
      (await prisma.user.findMany({ select: { rol: true } })).map((u) => u.rol),
    );
    expect([...roles].sort()).toEqual(['admin', 'brigada', 'hse', 'operario', 'supervisor']);
    // Personas del informe PC2 §2.4.
    for (const codigo of ['OP002', 'SUP002', 'HSE002']) {
      expect(await prisma.user.findUnique({ where: { codigo } })).not.toBeNull();
    }
    const ruben = await prisma.user.findUniqueOrThrow({
      where: { codigo: 'OP002' },
      include: { sala: true },
    });
    expect(ruben.sala?.slug).toBe('zona-3-dia');
    expect(await verifyPin('1002', ruben.pinHash)).toBe(true);
  });

  it('los reportes tienen estados, severidades, zonas y turnos variados y bitácora coherente', async () => {
    const reportes = await prisma.report.findMany({
      include: { eventos: { orderBy: { en: 'asc' } }, acciones: true, sala: true },
    });
    const estados = new Set(reportes.map((r) => r.estado));
    expect([...estados].sort()).toEqual([
      'ANULADO',
      'CERRADO',
      'ENVIADO',
      'EN_ATENCION',
      'RECIBIDO',
    ]);
    expect(new Set(reportes.map((r) => r.severidadIA)).size).toBe(3);
    expect(new Set(reportes.map((r) => r.tipo)).size).toBeGreaterThanOrEqual(8);
    expect(new Set(reportes.map((r) => r.zonaId)).size).toBe(3);
    expect(new Set(reportes.map((r) => r.sala?.turnoId)).size).toBe(2);
    expect(reportes.filter((r) => r.emergencia)).toHaveLength(3);
    expect(reportes.some((r) => r.provisional)).toBe(true);
    expect(reportes.some((r) => r.anonimo)).toBe(true);
    expect(
      reportes.some((r) => r.severidadFinal !== null && r.severidadFinal !== r.severidadIA),
    ).toBe(true);

    const ref = Date.parse(REFERENCIA);
    for (const r of reportes) {
      // Últimas 4 semanas, antes de la fecha de referencia.
      expect(r.creadoEn.getTime()).toBeLessThan(ref);
      expect(r.creadoEn.getTime()).toBeGreaterThan(ref - 28 * 24 * 3600_000);
      // La bitácora termina en el estado actual y avanza en el tiempo.
      expect(r.eventos.at(-1)?.aEstado).toBe(r.estado);
      for (let i = 1; i < r.eventos.length; i++) {
        expect(r.eventos[i]!.deEstado).toBe(r.eventos[i - 1]!.aEstado);
      }
      if (r.estado === 'EN_ATENCION' || r.estado === 'CERRADO') {
        expect(r.acciones).toHaveLength(1);
      }
      if (r.estado === 'CERRADO') expect(r.cerradoEn).not.toBeNull();
    }
  });

  it('es idempotente: correr el seed completo otra vez no duplica nada', async () => {
    const antes = await counts();
    await runSeed(prisma, () => {});
    expect(await counts()).toEqual(antes);
  }, 30_000); // el seed completo tarda varios segundos con la máquina cargada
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
