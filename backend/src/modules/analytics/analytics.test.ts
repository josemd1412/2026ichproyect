/**
 * Bandera verde de BE11 (analítica HSE y exportación CSV) con `app.inject`, SQLite temporal
 * (migración + seed) y reportes creados directamente con Prisma.
 *
 * Cubre HU-19 criterios 1 y 2, CU-09 y RF-24: conteos por zona, tipo, severidad, estado y turno;
 * tiempos de acuse y de cierre; precisión de la IA y matriz de confusión; filtro por fechas; CSV
 * parseable con todas las columnas, tildes y escapado; anonimato (RF-27) y acceso (403 / 200).
 *
 * Fechas: la operación usa la hora de Perú (UTC−5). `NOW` = 2026-11-26 10:00 local.
 */
import type { AnalyticsResponse } from '@safemine/shared';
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
import type { Prisma } from '../../db/generated/client';
import { discoverModules } from '../../plugins/modules';
import { CSV_BOM, CSV_COLUMNS, escapeCsvCell } from './csv';
import { resolvePeriod } from './period';
import { aiAccuracy, median } from './service';
import analyticsRoutes from './routes';

const PRISMA_BIN = resolve(BACKEND_DIR, 'node_modules', '.bin', 'prisma');
const MODULES_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const NOW = new Date('2026-11-26T15:00:00.000Z');

const at = (iso: string) => new Date(iso);
const plus = (date: Date, ms: number) => new Date(date.getTime() + ms);
const MIN = 60_000;

/** Parser CSV mínimo (RFC 4180) con separador `;`, para comprobar que el archivo es parseable. */
function parseCsv(text: string, sep = ';'): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === sep) {
      row.push(cell);
      cell = '';
    } else if (ch === '\r' && text[i + 1] === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      i++;
    } else cell += ch;
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

describe('Analytics HSE y exportación CSV (BE11)', () => {
  let dir: string;
  let prisma: PrismaClient;
  let app: FastifyInstance;
  const ids = { op: '', sup: '', zona1: '', zona2: '', zona3: '', dia: '', noche: '' };
  const tokens = { op: '', sup: '', hse: '', admin: '' };
  const reportIds: Record<string, string> = {};
  const auth = (token: string) => ({ authorization: `Bearer ${token}` });

  async function createReport(
    key: string,
    data: Omit<Prisma.ReportUncheckedCreateInput, 'autorId'>,
  ) {
    const report = await prisma.report.create({ data: { autorId: ids.op, ...data } });
    reportIds[key] = report.id;
    return report;
  }

  async function event(reportId: string, aEstado: 'RECIBIDO' | 'CERRADO', en: Date) {
    await prisma.reportEvent.create({
      data: { reportId, actorId: ids.sup, deEstado: 'ENVIADO', aEstado, en },
    });
  }

  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), 'safemine-analytics-'));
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
    const admin = await prisma.user.findUniqueOrThrow({ where: { codigo: 'ADM001' } });
    ids.op = op.id;
    ids.sup = sup.id;
    for (const n of [1, 2, 3] as const) {
      ids[`zona${n}`] = (await prisma.zone.findFirstOrThrow({ where: { nombre: `Zona ${n}` } })).id;
    }
    ids.dia = (await prisma.shift.findUniqueOrThrow({ where: { nombre: 'día' } })).id;
    ids.noche = (await prisma.shift.findUniqueOrThrow({ where: { nombre: 'noche' } })).id;
    const room = async (slug: string) =>
      (await prisma.room.findUniqueOrThrow({ where: { slug } })).id;

    // R1 – Zona 1, sala día, 09:00 local del 20/11. IA = final (ámbar). Acuse 30 s, cierre 30 min.
    const r1At = at('2026-11-20T14:00:00.000Z');
    const r1 = await createReport('r1', {
      zonaId: ids.zona1,
      roomId: await room('zona-1-dia'),
      tipo: 'derrame',
      ubicacion: 'Rampa norte',
      descripcion: 'Derrame de aceite; cerca del chute, "urgente"\nSeñalización dañada',
      transcripcion: 'Reporto derrame de aceite cerca del chute, la señalización está dañada',
      severidadIA: 'ambar',
      severidadFinal: 'ambar',
      confianza: 0.9,
      fuenteTriage: 'llm',
      estado: 'CERRADO',
      creadoEn: r1At,
      enviadoEn: r1At,
      cerradoEn: plus(r1At, 30 * MIN),
    });
    await event(r1.id, 'RECIBIDO', plus(r1At, 30_000));
    await prisma.correctiveAction.create({
      data: {
        reportId: r1.id,
        responsable: 'Cuadrilla de mantenimiento',
        accion: 'Colocar señalización, cerrar acceso',
        estado: 'HECHA',
        asignadaPorId: ids.sup,
      },
    });

    // R2 – Zona 1 sin sala, 21:00 local del 20/11 (turno noche por horario). Anónimo y por reglas.
    // IA verde → final ámbar. Acuse 60 s, cierre 90 min.
    const r2At = at('2026-11-21T02:00:00.000Z');
    const r2 = await createReport('r2', {
      zonaId: ids.zona1,
      tipo: 'caida_objetos',
      descripcion: 'Caída de rocas en el túnel',
      transcripcion: 'Caída de rocas',
      severidadIA: 'verde',
      severidadFinal: 'ambar',
      confianza: 0.4,
      fuenteTriage: 'reglas',
      provisional: true,
      anonimo: true,
      estado: 'CERRADO',
      creadoEn: r2At,
      enviadoEn: r2At,
      cerradoEn: plus(r2At, 90 * MIN),
    });
    await event(r2.id, 'RECIBIDO', plus(r2At, 60_000));

    // R3 – Zona 2, sala noche (el turno de la sala manda), 07:00 local del 22/11. Emergencia roja.
    const r3At = at('2026-11-22T12:00:00.000Z');
    const r3 = await createReport('r3', {
      zonaId: ids.zona2,
      roomId: await room('zona-2-noche'),
      tipo: 'persona_herida',
      descripcion: 'Trabajador herido',
      transcripcion: 'Hay un herido',
      severidadIA: 'rojo',
      severidadFinal: 'rojo',
      confianza: 0.95,
      fuenteTriage: 'llm',
      emergencia: true,
      estado: 'EN_ATENCION',
      creadoEn: r3At,
      enviadoEn: r3At,
    });
    await event(r3.id, 'RECIBIDO', plus(r3At, 10_000));

    // R4 – Zona 3, 10:00 local del 25/11, sin severidad final. Por reglas sin ser provisional.
    const r4At = at('2026-11-25T15:00:00.000Z');
    await createReport('r4', {
      zonaId: ids.zona3,
      tipo: 'electrico',
      descripcion: '=HYPERLINK("http://x")',
      transcripcion: 'Cable pelado',
      severidadIA: 'rojo',
      confianza: 0.6,
      fuenteTriage: 'reglas',
      estado: 'ENVIADO',
      creadoEn: r4At,
      enviadoEn: r4At,
    });

    // R5 – Zona 2, 10:00 local del 24/11. IA ámbar → final verde. Cierre 120 min, sin acuse.
    const r5At = at('2026-11-24T15:00:00.000Z');
    await createReport('r5', {
      zonaId: ids.zona2,
      tipo: 'epp_faltante',
      descripcion: 'Sin casco',
      transcripcion: 'Compañero sin casco',
      severidadIA: 'ambar',
      severidadFinal: 'verde',
      confianza: 0.7,
      fuenteTriage: 'llm',
      estado: 'CERRADO',
      creadoEn: r5At,
      enviadoEn: r5At,
      cerradoEn: plus(r5At, 120 * MIN),
    });

    // R6 – Borrador en el rango: no cuenta.
    await createReport('r6', {
      zonaId: ids.zona1,
      tipo: 'gas',
      descripcion: 'Borrador',
      transcripcion: 'Borrador',
      severidadIA: 'rojo',
      estado: 'BORRADOR',
      creadoEn: at('2026-11-23T15:00:00.000Z'),
    });

    // R7 – Fuera de rango (octubre).
    await createReport('r7', {
      zonaId: ids.zona1,
      tipo: 'gas',
      descripcion: 'Octubre',
      transcripcion: 'Octubre',
      severidadIA: 'rojo',
      estado: 'ENVIADO',
      creadoEn: at('2026-10-01T15:00:00.000Z'),
      enviadoEn: at('2026-10-01T15:00:00.000Z'),
    });

    // R8 – 31/10 23:30 local (01/11 04:30 UTC): fuera del rango de noviembre en hora local.
    await createReport('r8', {
      tipo: 'gas',
      descripcion: 'Borde inferior',
      transcripcion: 'Borde inferior',
      severidadIA: 'verde',
      estado: 'ENVIADO',
      creadoEn: at('2026-11-01T04:30:00.000Z'),
      enviadoEn: at('2026-11-01T04:30:00.000Z'),
    });

    // R9 – 30/11 23:30 local (01/12 04:30 UTC): dentro del rango de noviembre. Sin zona, anulado.
    await createReport('r9', {
      tipo: 'otro',
      descripcion: 'Borde superior',
      transcripcion: 'Borde superior',
      severidadIA: 'verde',
      estado: 'ANULADO',
      creadoEn: at('2026-12-01T04:30:00.000Z'),
      enviadoEn: at('2026-12-01T04:30:00.000Z'),
    });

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
          await api.register(analyticsRoutes, { prisma, now: () => NOW });
        },
      ],
    });
    await app.ready();
    tokens.op = app.jwt.sign({ sub: op.id, role: 'operario' });
    tokens.sup = app.jwt.sign({ sub: sup.id, role: 'supervisor' });
    tokens.hse = app.jwt.sign({ sub: hse.id, role: 'hse' });
    tokens.admin = app.jwt.sign({ sub: admin.id, role: 'admin' });
  }, 60_000);

  afterAll(async () => {
    await app?.close();
    await prisma?.$disconnect();
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  const get = (url: string, token = tokens.hse) =>
    app.inject({ method: 'GET', url, headers: auth(token) });

  async function analytics(query: string, token = tokens.hse) {
    const res = await get(`/api/analytics${query}`, token);
    expect(res.statusCode, res.body).toBe(200);
    return res.json<AnalyticsResponse>();
  }

  const NOV = '?from=2026-11-01&to=2026-11-30';
  const count = (list: { clave: string; total: number }[], clave: string) =>
    list.find((c) => c.clave === clave)?.total ?? 0;

  it('el registro automático encuentra el módulo analytics', async () => {
    const names = (await discoverModules(MODULES_DIR)).map((m) => m.name);
    expect(names).toContain('analytics');
  });

  describe('acceso', () => {
    it('401 sin token, 403 para operario y supervisor, 200 para HSE y admin', async () => {
      for (const path of ['/api/analytics', '/api/analytics/export.csv']) {
        expect((await app.inject({ method: 'GET', url: path })).statusCode).toBe(401);
        expect((await get(path, tokens.op)).statusCode).toBe(403);
        expect((await get(path, tokens.sup)).statusCode).toBe(403);
        expect((await get(path, tokens.hse)).statusCode).toBe(200);
        expect((await get(path, tokens.admin)).statusCode).toBe(200);
      }
    });

    it('400 si la fecha inicial es posterior a la final o el formato no es ISO', async () => {
      expect((await get('/api/analytics?from=2026-11-30&to=2026-11-01')).statusCode).toBe(400);
      expect((await get('/api/analytics?from=01/11/2026')).statusCode).toBe(400);
      expect(
        (await get('/api/analytics/export.csv?from=2026-11-30&to=2026-11-01')).statusCode,
      ).toBe(400);
    });
  });

  describe('GET /api/analytics (HU-19 criterio 1)', () => {
    it('cuenta por zona, tipo, severidad vigente, estado y turno (sin borradores)', async () => {
      const a = await analytics(NOV);
      expect(a.desde).toBe('2026-11-01');
      expect(a.hasta).toBe('2026-11-30');
      expect(a.total).toBe(6);
      expect(a.emergencias).toBe(1);
      expect(a.porSeveridad).toEqual([
        { clave: 'verde', total: 2 },
        { clave: 'ambar', total: 2 },
        { clave: 'rojo', total: 2 },
      ]);
      expect(count(a.porZona, 'Zona 1')).toBe(2);
      expect(count(a.porZona, 'Zona 2')).toBe(2);
      expect(count(a.porZona, 'Zona 3')).toBe(1);
      expect(count(a.porZona, 'Sin zona')).toBe(1);
      expect(count(a.porTipo, 'derrame')).toBe(1);
      expect(count(a.porTipo, 'gas')).toBe(0);
      expect(a.porTipo.reduce((s, c) => s + c.total, 0)).toBe(6);
      expect(count(a.porEstado, 'CERRADO')).toBe(3);
      expect(count(a.porEstado, 'EN_ATENCION')).toBe(1);
      expect(count(a.porEstado, 'ENVIADO')).toBe(1);
      expect(count(a.porEstado, 'ANULADO')).toBe(1);
      expect(a.porEstado.some((c) => c.clave === 'BORRADOR')).toBe(false);
      expect(count(a.porTurno, 'día')).toBe(3);
      expect(count(a.porTurno, 'noche')).toBe(3);
    });

    it('calcula el tiempo medio y la mediana de cierre y el tiempo medio de acuse', async () => {
      const a = await analytics(NOV);
      // Cierres: 30, 90 y 120 min. Acuses: 30, 60 y 10 s.
      expect(a.cerrados).toBe(3);
      expect(a.tiempoMedioCierreMin).toBe(80);
      expect(a.tiempoMedianaCierreMin).toBe(90);
      expect(a.tiempoMedioAcuseS).toBe(33.33);
    });

    it('calcula la precisión de la IA y la matriz de confusión 3×3', async () => {
      const { precisionIA } = await analytics(NOV);
      expect(precisionIA.evaluados).toBe(4);
      expect(precisionIA.coincidencias).toBe(2);
      expect(precisionIA.porcentaje).toBe(50);
      expect(precisionIA.matriz).toHaveLength(9);
      const cell = (ia: string, final: string) =>
        precisionIA.matriz.find((c) => c.ia === ia && c.final === final)?.total;
      expect(cell('ambar', 'ambar')).toBe(1);
      expect(cell('verde', 'ambar')).toBe(1);
      expect(cell('rojo', 'rojo')).toBe(1);
      expect(cell('ambar', 'verde')).toBe(1);
      expect(precisionIA.matriz.reduce((s, c) => s + c.total, 0)).toBe(4);
    });

    it('calcula el porcentaje clasificado por reglas y la serie diaria en hora local', async () => {
      const a = await analytics(NOV);
      expect(a.clasificadosPorReglas).toBe(2);
      expect(a.porcentajeReglas).toBe(33.33);
      expect(a.serieDiaria).toHaveLength(30);
      const day = (fecha: string) => a.serieDiaria.find((d) => d.fecha === fecha)?.total;
      expect(day('2026-11-20')).toBe(2); // R1 y R2 (21:00 local del 20)
      expect(day('2026-11-21')).toBe(0);
      expect(day('2026-11-22')).toBe(1);
      expect(day('2026-11-30')).toBe(1);
      expect(day('2026-11-01')).toBe(0);
    });

    it('filtra por fechas en hora local y usa los últimos 30 días por defecto', async () => {
      const dos = await analytics('?from=2026-11-21&to=2026-11-22');
      expect(dos.total).toBe(1); // solo R3; R2 es del 20 en hora local
      expect(dos.serieDiaria.map((d) => d.fecha)).toEqual(['2026-11-21', '2026-11-22']);

      const porDefecto = await analytics('');
      expect(porDefecto.desde).toBe('2026-10-28');
      expect(porDefecto.hasta).toBe('2026-11-26');
      expect(porDefecto.total).toBe(6); // R1–R5 y R8 (31/10 local); sin R7 ni R9

      const vacio = await analytics('?from=2026-09-01&to=2026-09-30');
      expect(vacio.total).toBe(0);
      expect(vacio.tiempoMedioCierreMin).toBeNull();
      expect(vacio.precisionIA.porcentaje).toBeNull();
      expect(vacio.porcentajeReglas).toBeNull();
    });

    it('filtra por zona y por turno', async () => {
      expect((await analytics(`${NOV}&zonaId=${ids.zona1}`)).total).toBe(2);
      const noche = await analytics(`${NOV}&turnoId=${ids.noche}`);
      expect(noche.total).toBe(3);
      expect(noche.porTurno).toEqual([{ clave: 'noche', total: 3 }]);
    });
  });

  describe('GET /api/analytics/export.csv (HU-19 criterio 2)', () => {
    async function exportCsv(token = tokens.hse) {
      const res = await get(`/api/analytics/export.csv${NOV}`, token);
      expect(res.statusCode, res.body).toBe(200);
      return res;
    }

    it('devuelve text/csv con BOM UTF-8 y el nombre del archivo en Content-Disposition', async () => {
      const res = await exportCsv();
      expect(res.headers['content-type']).toMatch(/^text\/csv/);
      expect(res.headers['content-disposition']).toBe(
        'attachment; filename="safemine-reportes_2026-11-01_2026-11-30.csv"',
      );
      expect(res.rawPayload.subarray(0, 3)).toEqual(Buffer.from([0xef, 0xbb, 0xbf]));
      expect(res.body.startsWith(CSV_BOM)).toBe(true);
    });

    it('es parseable: cabecera con todas las columnas y una fila por reporte del rango', async () => {
      const rows = parseCsv((await exportCsv()).body.slice(1));
      expect(rows[0]).toEqual([...CSV_COLUMNS]);
      expect(rows).toHaveLength(7);
      for (const row of rows) expect(row).toHaveLength(CSV_COLUMNS.length);
      const col = (name: (typeof CSV_COLUMNS)[number]) => CSV_COLUMNS.indexOf(name);
      const ids8 = rows.slice(1).map((r) => r[col('id')]);
      expect(ids8).not.toContain(reportIds.r6);
      expect(ids8).not.toContain(reportIds.r7);
      expect(ids8).not.toContain(reportIds.r8);
      expect(ids8).toContain(reportIds.r9);
    });

    it('conserva tildes y escapa separadores, comillas, saltos de línea y fórmulas', async () => {
      const rows = parseCsv((await exportCsv()).body.slice(1));
      const col = (name: (typeof CSV_COLUMNS)[number]) => CSV_COLUMNS.indexOf(name);
      const byId = (id: string) => rows.find((r) => r[col('id')] === id)!;
      const r1 = byId(reportIds.r1!);
      expect(r1[col('descripcion')]).toBe(
        'Derrame de aceite; cerca del chute, "urgente"\nSeñalización dañada',
      );
      expect(r1[col('transcripcion')]).toContain('señalización está dañada');
      expect(r1[col('turno')]).toBe('día');
      expect(r1[col('tiempoCierreMin')]).toBe('30');
      expect(r1[col('tiempoAcuseS')]).toBe('30');
      expect(r1[col('coincideIA')]).toBe('sí');
      expect(r1[col('numEventos')]).toBe('1');
      expect(r1[col('eventos')]).toContain('ENVIADO→RECIBIDO (SUP001)');
      expect(r1[col('numAcciones')]).toBe('1');
      expect(r1[col('acciones')]).toBe(
        'Colocar señalización, cerrar acceso — Cuadrilla de mantenimiento [HECHA]',
      );
      expect(byId(reportIds.r4!)[col('descripcion')]).toBe(`'=HYPERLINK("http://x")`);
    });

    it('respeta el anonimato: HSE ve al autor y la columna indica que es anónimo (RF-27)', async () => {
      const col = (name: (typeof CSV_COLUMNS)[number]) => CSV_COLUMNS.indexOf(name);
      const hseRows = parseCsv((await exportCsv(tokens.hse)).body.slice(1));
      const r2 = hseRows.find((r) => r[col('id')] === reportIds.r2)!;
      expect(r2[col('anonimo')]).toBe('sí');
      expect(r2[col('autorCodigo')]).toBe('OP001');
      expect(r2[col('autorNombre')]).toBe('Juan Quispe');
      expect(r2[col('clasificadoPorReglas')]).toBe('sí');

      const adminRows = parseCsv((await exportCsv(tokens.admin)).body.slice(1));
      const r2Admin = adminRows.find((r) => r[col('id')] === reportIds.r2)!;
      expect(r2Admin[col('anonimo')]).toBe('sí');
      expect(r2Admin[col('autorCodigo')]).toBe('');
      expect(r2Admin[col('autorId')]).toBe('');
      const r1Admin = adminRows.find((r) => r[col('id')] === reportIds.r1)!;
      expect(r1Admin[col('autorCodigo')]).toBe('OP001');
    });
  });

  describe('funciones puras', () => {
    it('escapeCsvCell sigue RFC 4180', () => {
      expect(escapeCsvCell('simple')).toBe('simple');
      expect(escapeCsvCell('a;b')).toBe('"a;b"');
      expect(escapeCsvCell('a,b')).toBe('"a,b"');
      expect(escapeCsvCell('dijo "alto"')).toBe('"dijo ""alto"""');
      expect(escapeCsvCell('línea\nnueva')).toBe('"línea\nnueva"');
      expect(escapeCsvCell(null)).toBe('');
      expect(escapeCsvCell(true)).toBe('sí');
      expect(escapeCsvCell(-3)).toBe('-3');
      expect(escapeCsvCell('-3 grados')).toBe("'-3 grados");
    });

    it('median y aiAccuracy con casos conocidos', () => {
      expect(median([])).toBeNull();
      expect(median([5, 1, 3])).toBe(3);
      expect(median([4, 1, 3, 2])).toBe(2.5);
      const acc = aiAccuracy([
        { severidadIA: 'rojo', severidadFinal: 'rojo' },
        { severidadIA: 'rojo', severidadFinal: 'ambar' },
        { severidadIA: 'verde', severidadFinal: null },
      ]);
      expect(acc).toMatchObject({ evaluados: 2, coincidencias: 1, porcentaje: 50 });
      expect(acc.matriz.find((c) => c.ia === 'rojo' && c.final === 'ambar')?.total).toBe(1);
    });

    it('resolvePeriod usa medianoche local de Perú', () => {
      const p = resolvePeriod({ from: '2026-11-01', to: '2026-11-30' }, NOW);
      expect(p.start.toISOString()).toBe('2026-11-01T05:00:00.000Z');
      expect(p.end.toISOString()).toBe('2026-12-01T05:00:00.000Z');
      expect(() => resolvePeriod({ from: '2025-01-01', to: '2026-11-30' }, NOW)).toThrow();
    });
  });
});
