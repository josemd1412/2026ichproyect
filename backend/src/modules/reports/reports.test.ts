/**
 * Bandera verde de BE7 (Reports API) con `app.inject`, SQLite temporal (migración + seed) y
 * `MockProvider` inyectado como `app.llm` a través del módulo llm-gateway.
 *
 * Cubre HU-02/HU-03/HU-06 (borrador, corrección por campo, confirmación implícita y explícita),
 * CU-02/CU-03, RF-05/RF-08/RF-09, RF-20 (idempotencia por `clientId`) y RNF-08 (cada transición
 * deja un `ReportEvent`; no hay DELETE).
 */
import {
  UNDO_WINDOW_MS,
  type ConfirmResponse,
  type DraftResponse,
  type ReportListResponse,
  type ReportPatchResponse,
  type TriageResult,
} from '@safemine/shared';
import type { FastifyInstance } from 'fastify';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { runSeed } from '../../../prisma/seed/index';
import { buildApp } from '../../app';
import { loadConfig } from '../../config/env';
import { createPrismaClient, type PrismaClient } from '../../db/client';
import { BACKEND_DIR } from '../../db/database-url';
import { hashPin } from '../../db/pin';
import { discoverModules } from '../../plugins/modules';
import { MockProvider, type LlmProvider } from '../llm-gateway';
import llmGateway from '../llm-gateway/routes';
import {
  clearReportEventListeners,
  onReportEvent,
  parseReportEventNote,
  transitionReport,
  type ReportDomainEvent,
} from './index';
import reportRoutes from './routes';

const PRISMA_BIN = resolve(BACKEND_DIR, 'node_modules', '.bin', 'prisma');
const MODULES_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const NOW = new Date('2026-11-26T15:00:00.000Z');

/** Resultado del LLM simulado; se completa con valores por defecto. */
function llmResult(partial: Partial<TriageResult>): TriageResult {
  return {
    tipo: 'derrame',
    zona: 'Zona 3',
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

describe('Reports API (BE7)', () => {
  let dir: string;
  let prisma: PrismaClient;
  let app: FastifyInstance;
  /** El proveedor que usa `app.llm` en cada test (se cambia con `useLlm`). */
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

  const ids = { op1: '', op2: '', sup: '', hse: '', zona1: '', zona2: '', zona3: '' };
  const tokens = { op1: '', op2: '', sup: '', hse: '' };
  const auth = (token: string) => ({ authorization: `Bearer ${token}` });

  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), 'safemine-reports-'));
    const url = `file:${join(dir, 'test.db')}`;
    execFileSync(PRISMA_BIN, ['migrate', 'deploy'], {
      cwd: BACKEND_DIR,
      env: { ...process.env, DATABASE_URL: url },
      stdio: 'pipe',
    });
    prisma = createPrismaClient(url);
    await runSeed(prisma, () => {});

    const op1 = await prisma.user.findUniqueOrThrow({ where: { codigo: 'OP001' } });
    const op2 = await prisma.user.create({
      data: {
        codigo: 'OP002',
        nombre: 'Ana Ccori',
        rol: 'operario',
        pinHash: await hashPin('5555'),
        areaId: op1.areaId,
        roomId: op1.roomId,
        perfil: { create: {} },
      },
    });
    const sup = await prisma.user.findUniqueOrThrow({ where: { codigo: 'SUP001' } });
    const hse = await prisma.user.findUniqueOrThrow({ where: { codigo: 'HSE001' } });
    Object.assign(ids, { op1: op1.id, op2: op2.id, sup: sup.id, hse: hse.id });
    for (const n of [1, 2, 3] as const) {
      ids[`zona${n}`] = (await prisma.zone.findFirstOrThrow({ where: { nombre: `Zona ${n}` } })).id;
    }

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
          await api.register(reportRoutes, { prisma, now: () => NOW });
        },
      ],
    });
    await app.ready();
    tokens.op1 = app.jwt.sign({ sub: ids.op1, role: 'operario' });
    tokens.op2 = app.jwt.sign({ sub: ids.op2, role: 'operario' });
    tokens.sup = app.jwt.sign({ sub: ids.sup, role: 'supervisor' });
    tokens.hse = app.jwt.sign({ sub: ids.hse, role: 'hse' });
  }, 60_000);

  afterEach(() => clearReportEventListeners());

  afterAll(async () => {
    await app?.close();
    await prisma?.$disconnect();
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  async function draft(token: string, payload: Record<string, unknown>) {
    return app.inject({ method: 'POST', url: '/api/reports/draft', headers: auth(token), payload });
  }

  async function newDraft(token = tokens.op1, partial: Partial<TriageResult> = {}, texto?: string) {
    useLlm(llmResult(partial));
    const res = await draft(token, {
      texto: texto ?? 'Reporto derrame de aceite en zona 3 cerca del chute',
    });
    expect(res.statusCode, res.body).toBe(200);
    return res.json<DraftResponse>();
  }

  it('el registro automático encuentra el módulo reports', async () => {
    const names = (await discoverModules(MODULES_DIR)).map((m) => m.name);
    expect(names).toContain('reports');
  });

  describe('flujo borrador → corrección de zona → confirmado', () => {
    it('registra un ReportEvent por paso y publica creado, corregido y confirmado', async () => {
      const recibidos: ReportDomainEvent[] = [];
      onReportEvent((e) => {
        recibidos.push(e);
      });

      // 1. Borrador
      const mockLlm = useLlm(llmResult({}));
      const res = await draft(tokens.op1, {
        texto: 'Reporto derrame de aceite en zona 3 cerca del chute',
      });
      expect(res.statusCode, res.body).toBe(200);
      const body = res.json<DraftResponse>();
      expect(mockLlm.calls).toHaveLength(1);
      expect(body.report.estado).toBe('BORRADOR');
      expect(body.report.tipo).toBe('derrame');
      expect(body.report.zonaId).toBe(ids.zona3);
      expect(body.report.severidadIA).toBe('ambar');
      expect(body.report.severidadFinal).toBeNull();
      expect(body.report.provisional).toBe(false);
      expect(body.report.autorId).toBe(ids.op1);
      expect(body.confirmacion).toBe('explicita');
      expect(body.provisional).toBe(false);
      expect(body.protocolo?.tipo).toBe('derrame');
      expect(body.report.protocoloId).toBe(body.protocolo?.id);
      expect(body.mensaje).toMatch(/¿Lo envío\?|envío/i);
      const id = body.report.id;

      // El contexto del triage sale de la base: zonas válidas del área en el prompt.
      expect(mockLlm.calls[0]!.system).toMatch(/3/);

      const row = await prisma.report.findUniqueOrThrow({ where: { id } });
      expect(row.fuenteTriage).toBe('llm');
      expect(row.roomId).toBe(
        (await prisma.room.findUniqueOrThrow({ where: { slug: 'zona-3-dia' } })).id,
      );

      // 2. Corrección de zona ("corregir, la zona es 2")
      const patch = await app.inject({
        method: 'PATCH',
        url: `/api/reports/${id}`,
        headers: auth(tokens.op1),
        payload: { zonaId: ids.zona2 },
      });
      expect(patch.statusCode, patch.body).toBe(200);
      const patched = patch.json<ReportPatchResponse>();
      expect(patched.report.zonaId).toBe(ids.zona2);
      expect(patched.report.tipo).toBe('derrame'); // solo cambia la zona
      expect(patched.report.estado).toBe('BORRADOR');
      expect(patched.confirmacion).toBe('explicita');
      expect(patched.mensaje).toMatch(/^Listo, corregí la zona\./);

      // 3. Confirmación
      const conf = await app.inject({
        method: 'POST',
        url: `/api/reports/${id}/confirm`,
        headers: auth(tokens.op1),
      });
      expect(conf.statusCode, conf.body).toBe(200);
      const confirmed = conf.json<ConfirmResponse>();
      expect(confirmed.report.estado).toBe('ENVIADO');
      expect(confirmed.deshacerHasta).toBe(new Date(NOW.getTime() + UNDO_WINDOW_MS).toISOString());
      expect(confirmed.reconocimiento.mensaje).toMatch(/^Gracias, Juan\./);
      expect(confirmed.reconocimiento.insigniasNuevas).toEqual([]);

      // Bitácora: creación, corrección y BORRADOR → ENVIADO.
      const eventos = await prisma.reportEvent.findMany({
        where: { reportId: id },
        orderBy: { en: 'asc' },
      });
      expect(eventos.map((e) => [e.deEstado, e.aEstado])).toEqual([
        [null, 'BORRADOR'],
        ['BORRADOR', 'BORRADOR'],
        ['BORRADOR', 'ENVIADO'],
      ]);
      expect(eventos.every((e) => e.actorId === ids.op1)).toBe(true);
      const nota = parseReportEventNote(eventos[1]!.nota);
      expect(nota).toMatchObject({
        accion: 'correccion',
        campo: 'zonaId',
        anterior: ids.zona3,
        nuevo: ids.zona2,
        anteriorTexto: 'Zona 3',
        nuevoTexto: 'Zona 2',
      });
      expect((await prisma.report.findUniqueOrThrow({ where: { id } })).enviadoEn).toEqual(NOW);

      // Bus de eventos
      expect(recibidos.map((e) => e.type)).toEqual([
        'creado',
        'corregido',
        'transicion',
        'confirmado',
      ]);
      const creado = recibidos[0] as ReportDomainEvent<'creado'>;
      expect(creado.telemetria.fuente).toBe('llm');
      expect(creado.telemetria.proveedor).toBe('mock');
      expect(creado.triage.modoConfirmacion).toBe('explicita');
      const corregido = recibidos[1] as ReportDomainEvent<'corregido'>;
      expect(corregido.cambios).toEqual([
        expect.objectContaining({ campo: 'zonaId', anterior: ids.zona3, nuevo: ids.zona2 }),
      ]);
      expect(corregido.transcripcion).toMatch(/derrame/);
      const confirmado = recibidos[3] as ReportDomainEvent<'confirmado'>;
      expect(confirmado.deshacerHasta).toBe(confirmed.deshacerHasta);
      expect(confirmado.row.roomId).toBe(
        (await prisma.room.findUniqueOrThrow({ where: { slug: 'zona-2-dia' } })).id,
      );
    });

    it('un listener que falla no rompe la petición', async () => {
      onReportEvent('creado', () => {
        throw new Error('listener roto');
      });
      onReportEvent('creado', async () => {
        throw new Error('listener asíncrono roto');
      });
      const otros: string[] = [];
      onReportEvent('creado', (e) => {
        otros.push(e.reportId);
      });
      const body = await newDraft();
      expect(body.report.estado).toBe('BORRADOR');
      expect(otros).toEqual([body.report.id]);
    });

    it('cambiar el tipo recalcula el protocolo del catálogo', async () => {
      const body = await newDraft();
      const res = await app.inject({
        method: 'PATCH',
        url: `/api/reports/${body.report.id}`,
        headers: auth(tokens.op1),
        payload: { tipo: 'incendio' },
      });
      expect(res.statusCode, res.body).toBe(200);
      const row = await prisma.report.findUniqueOrThrow({
        where: { id: body.report.id },
        include: { protocolo: true },
      });
      expect(row.tipo).toBe('incendio');
      expect(row.protocolo?.tipo).toBe('incendio');
    });

    it('rechaza una zona que no existe con un mensaje amable', async () => {
      const body = await newDraft();
      const res = await app.inject({
        method: 'PATCH',
        url: `/api/reports/${body.report.id}`,
        headers: auth(tokens.op1),
        payload: { zonaId: 'zona-inventada' },
      });
      expect(res.statusCode).toBe(400);
      expect(res.json().mensaje).toMatch(/No encontramos esa zona/);
    });
  });

  describe('modo de confirmación según el riesgo', () => {
    it('verde con confianza ≥ 0.8 → implicita', async () => {
      const body = await newDraft(
        tokens.op1,
        { tipo: 'otro', severidad: 'verde', confianza: 0.95, zona: 'Zona 1', descripcion: 'Aviso' },
        'El aviso del comedor de la zona 1 está desactualizado',
      );
      expect(body.confirmacion).toBe('implicita');
      expect(body.report.severidadIA).toBe('verde');
    });

    it('ámbar → explicita; sin zona → aclaracion (la zona actual no se asume)', async () => {
      expect((await newDraft(tokens.op1, { severidad: 'ambar' })).confirmacion).toBe('explicita');
      const sinZona = await newDraft(tokens.op1, { zona: null }, 'Reporto derrame de aceite');
      expect(sinZona.confirmacion).toBe('aclaracion');
      expect(sinZona.report.zonaId).toBeNull();
      expect(sinZona.triage.faltantes).toContain('zona');
    });

    it('tras corregir, un verde ya no es implícito: se vuelve a pedir confirmación', async () => {
      const body = await newDraft(
        tokens.op1,
        { tipo: 'otro', severidad: 'verde', confianza: 0.95, zona: 'Zona 1', descripcion: 'Aviso' },
        'El aviso del comedor de la zona 1 está desactualizado',
      );
      expect(body.confirmacion).toBe('implicita');
      const res = await app.inject({
        method: 'PATCH',
        url: `/api/reports/${body.report.id}`,
        headers: auth(tokens.op1),
        payload: { ubicacion: 'entrada' },
      });
      expect(res.json<ReportPatchResponse>().confirmacion).not.toBe('implicita');
    });

    it('si el LLM falla, usa reglas y marca la clasificación como provisional', async () => {
      useLlm(new Error('LLM caído'));
      const res = await draft(tokens.op1, { texto: 'Hay un derrame de aceite en la zona 2' });
      expect(res.statusCode, res.body).toBe(200);
      const body = res.json<DraftResponse>();
      expect(body.provisional).toBe(true);
      expect(body.report.provisional).toBe(true);
      expect(body.report.zonaId).toBe(ids.zona2);
    });
  });

  describe('idempotencia por clientId (cola offline)', () => {
    it('el mismo clientId devuelve el mismo reporte sin volver a llamar al triage', async () => {
      const recibidos: string[] = [];
      onReportEvent('creado', (e) => {
        recibidos.push(e.reportId);
      });
      const llm = useLlm(llmResult({}));
      const payload = { texto: 'Derrame de aceite en zona 3', clientId: 'cel-123' };
      const a = await draft(tokens.op1, payload);
      const b = await draft(tokens.op1, payload);
      expect(a.statusCode).toBe(200);
      expect(b.statusCode).toBe(200);
      expect(b.headers['x-idempotent-replay']).toBe('true');
      const ra = a.json<DraftResponse>();
      const rb = b.json<DraftResponse>();
      expect(rb.report.id).toBe(ra.report.id);
      expect(rb.confirmacion).toBe(ra.confirmacion);
      expect(rb.protocolo?.id).toBe(ra.protocolo?.id);
      expect(llm.calls).toHaveLength(1);
      expect(await prisma.report.count({ where: { clientId: 'cel-123' } })).toBe(1);
      expect(await prisma.reportEvent.count({ where: { reportId: ra.report.id } })).toBe(1);
      expect(recibidos).toEqual([ra.report.id]);
    });

    it('un clientId de otro usuario se rechaza con 409', async () => {
      useLlm(llmResult({}));
      await draft(tokens.op1, { texto: 'Derrame en zona 3', clientId: 'cel-ajeno' });
      const res = await draft(tokens.op2, { texto: 'Derrame en zona 3', clientId: 'cel-ajeno' });
      expect(res.statusCode).toBe(409);
      expect(res.json().error).toBe('client_id_en_uso');
    });

    it('confirmar dos veces (reintento) responde lo mismo sin otro evento', async () => {
      const body = await newDraft();
      const url = `/api/reports/${body.report.id}/confirm`;
      const a = await app.inject({ method: 'POST', url, headers: auth(tokens.op1) });
      const b = await app.inject({ method: 'POST', url, headers: auth(tokens.op1) });
      expect(a.statusCode).toBe(200);
      expect(b.statusCode).toBe(200);
      expect(b.json<ConfirmResponse>().deshacerHasta).toBe(a.json<ConfirmResponse>().deshacerHasta);
      expect(await prisma.reportEvent.count({ where: { reportId: body.report.id } })).toBe(2);
    });
  });

  describe('PATCH solo del autor y solo en BORRADOR', () => {
    it('rechaza con 403 si no es el autor y no registra eventos', async () => {
      const body = await newDraft(tokens.op1);
      const res = await app.inject({
        method: 'PATCH',
        url: `/api/reports/${body.report.id}`,
        headers: auth(tokens.op2),
        payload: { zonaId: ids.zona1 },
      });
      expect(res.statusCode).toBe(403);
      expect(res.json().mensaje).toMatch(/Solo quien creó el reporte/);
      expect(await prisma.reportEvent.count({ where: { reportId: body.report.id } })).toBe(1);
    });

    it('rechaza con 409 si ya no está en BORRADOR', async () => {
      const body = await newDraft(tokens.op1);
      await app.inject({
        method: 'POST',
        url: `/api/reports/${body.report.id}/confirm`,
        headers: auth(tokens.op1),
      });
      const res = await app.inject({
        method: 'PATCH',
        url: `/api/reports/${body.report.id}`,
        headers: auth(tokens.op1),
        payload: { zonaId: ids.zona1 },
      });
      expect(res.statusCode).toBe(409);
      expect(res.json().mensaje).toMatch(/ya está enviado/);
    });

    it('otro operario tampoco puede confirmar; un id inexistente da 404', async () => {
      const body = await newDraft(tokens.op1);
      const ajeno = await app.inject({
        method: 'POST',
        url: `/api/reports/${body.report.id}/confirm`,
        headers: auth(tokens.op2),
      });
      expect(ajeno.statusCode).toBe(403);
      const nada = await app.inject({
        method: 'PATCH',
        url: '/api/reports/no-existe',
        headers: auth(tokens.op1),
        payload: { zonaId: ids.zona1 },
      });
      expect(nada.statusCode).toBe(404);
    });
  });

  describe('transitionReport y canTransition', () => {
    it('impide saltos inválidos y no registra eventos', async () => {
      const { report } = await newDraft();
      await expect(
        transitionReport(report.id, 'CERRADO', ids.sup, null, { prisma }),
      ).rejects.toMatchObject({
        statusCode: 409,
        code: 'transicion_invalida',
      });
      await expect(
        transitionReport(report.id, 'RECIBIDO', ids.sup, null, { prisma }),
      ).rejects.toMatchObject({
        statusCode: 409,
      });
      expect(await prisma.reportEvent.count({ where: { reportId: report.id } })).toBe(1);
    });

    it('aplica transiciones válidas con su evento y bloquea los estados finales', async () => {
      const recibidos: ReportDomainEvent[] = [];
      onReportEvent('transicion', (e) => {
        recibidos.push(e);
      });
      const { report } = await newDraft();
      await transitionReport(report.id, 'ENVIADO', ids.op1, null, { prisma });
      const ack = await transitionReport(report.id, 'RECIBIDO', ids.sup, 'Voy en camino', {
        prisma,
        data: { severidadFinal: 'rojo' },
      });
      expect(ack.deEstado).toBe('ENVIADO');
      expect(ack.aEstado).toBe('RECIBIDO');
      expect(ack.row.severidadFinal).toBe('rojo');
      expect(ack.event.nota).toBe('Voy en camino');
      await transitionReport(report.id, 'ANULADO', ids.sup, 'duplicado', { prisma });
      await expect(
        transitionReport(report.id, 'ENVIADO', ids.op1, null, { prisma }),
      ).rejects.toMatchObject({
        statusCode: 409,
      });
      const eventos = await prisma.reportEvent.findMany({
        where: { reportId: report.id },
        orderBy: { en: 'asc' },
      });
      expect(eventos.map((e) => e.aEstado)).toEqual(['BORRADOR', 'ENVIADO', 'RECIBIDO', 'ANULADO']);
      expect(recibidos.map((e) => (e as ReportDomainEvent<'transicion'>).aEstado)).toEqual([
        'ENVIADO',
        'RECIBIDO',
        'ANULADO',
      ]);
      // El reporte anulado sigue en la base (RNF-08).
      expect(await prisma.report.findUnique({ where: { id: report.id } })).not.toBeNull();
    });

    it('confirmar un reporte anulado responde 409', async () => {
      const { report } = await newDraft();
      await transitionReport(report.id, 'ANULADO', ids.op1, 'cancelado', { prisma });
      const res = await app.inject({
        method: 'POST',
        url: `/api/reports/${report.id}/confirm`,
        headers: auth(tokens.op1),
      });
      expect(res.statusCode).toBe(409);
      expect(res.json().error).toBe('transicion_invalida');
    });
  });

  describe('lectura', () => {
    it('GET ?mine=1 devuelve solo los reportes del usuario, del más reciente al más antiguo', async () => {
      const mio = await newDraft(tokens.op2);
      const res = await app.inject({
        method: 'GET',
        url: '/api/reports?mine=1',
        headers: auth(tokens.op2),
      });
      expect(res.statusCode, res.body).toBe(200);
      const { reports } = res.json<ReportListResponse>();
      expect(reports.length).toBeGreaterThan(0);
      expect(reports.every((r) => r.autorId === ids.op2)).toBe(true);
      expect(reports.map((r) => r.id)).toContain(mio.report.id);
      const total = await prisma.report.count({ where: { autorId: ids.op2 } });
      expect(reports).toHaveLength(total);
      const fechas = reports.map((r) => r.creadoEn);
      expect([...fechas].sort().reverse()).toEqual(fechas);

      const filtrado = await app.inject({
        method: 'GET',
        url: '/api/reports?mine=1&estado=ENVIADO',
        headers: auth(tokens.op1),
      });
      const enviados = filtrado.json<ReportListResponse>().reports;
      expect(enviados.length).toBeGreaterThan(0);
      expect(enviados.every((r) => r.estado === 'ENVIADO' && r.autorId === ids.op1)).toBe(true);
    });

    it('GET /reports/:id: el autor y supervisión sí; otro operario no; anónimo oculto a la sala', async () => {
      useLlm(llmResult({}));
      const res = await draft(tokens.op1, { texto: 'Derrame en zona 3', anonimo: true });
      const { report } = res.json<DraftResponse>();
      expect(report.anonimo).toBe(true);
      expect(report.autorId).toBe(ids.op1); // el autor se ve a sí mismo
      const url = `/api/reports/${report.id}`;

      const autor = await app.inject({ method: 'GET', url, headers: auth(tokens.op1) });
      expect(autor.statusCode).toBe(200);
      const sup = await app.inject({ method: 'GET', url, headers: auth(tokens.sup) });
      expect(sup.statusCode).toBe(200);
      expect(sup.json().report.autorId).toBeNull(); // RF-27
      const hse = await app.inject({ method: 'GET', url, headers: auth(tokens.hse) });
      expect(hse.json().report.autorId).toBe(ids.op1);
      const otro = await app.inject({ method: 'GET', url, headers: auth(tokens.op2) });
      expect(otro.statusCode).toBe(403);
    });
  });

  describe('autenticación y roles', () => {
    it('responde 401 sin token en todas las rutas', async () => {
      const calls = [
        { method: 'POST', url: '/api/reports/draft', payload: { texto: 'hola' } },
        { method: 'PATCH', url: '/api/reports/x', payload: { zonaId: 'z' } },
        { method: 'POST', url: '/api/reports/x/confirm' },
        { method: 'GET', url: '/api/reports?mine=1' },
        { method: 'GET', url: '/api/reports/x' },
      ] as const;
      for (const call of calls) {
        const res = await app.inject(call);
        expect(res.statusCode, `${call.method} ${call.url}`).toBe(401);
      }
    });

    it('responde 403 a roles que no son operario en las rutas del operario', async () => {
      const { report } = await newDraft();
      const calls = [
        { method: 'POST', url: '/api/reports/draft', payload: { texto: 'hola' } },
        { method: 'PATCH', url: `/api/reports/${report.id}`, payload: { zonaId: ids.zona1 } },
        { method: 'POST', url: `/api/reports/${report.id}/confirm` },
        { method: 'GET', url: '/api/reports?mine=1' },
      ] as const;
      for (const token of [tokens.sup, tokens.hse]) {
        for (const call of calls) {
          const res = await app.inject({ ...call, headers: auth(token) });
          expect(res.statusCode, `${call.method} ${call.url}`).toBe(403);
        }
      }
    });

    it('no existe DELETE: los reportes nunca se borran (RNF-08)', async () => {
      const { report } = await newDraft();
      const res = await app.inject({
        method: 'DELETE',
        url: `/api/reports/${report.id}`,
        headers: auth(tokens.op1),
      });
      expect(res.statusCode).toBe(404);
      expect(await prisma.report.findUnique({ where: { id: report.id } })).not.toBeNull();
    });
  });
});
