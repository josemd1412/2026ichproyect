import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { brotliDecompressSync, gunzipSync } from 'node:zlib';
import { io as connectClient } from 'socket.io-client';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { buildApp, type BuildAppOptions } from './app';
import { loadConfig } from './config/env';

const config = loadConfig({
  NODE_ENV: 'test',
  JWT_SECRET: 'secreto-de-prueba',
  DATABASE_URL: 'postgresql://safemine@127.0.0.1:1/no_se_usa',
});

const tmpRoot = mkdtempSync(join(tmpdir(), 'safemine-b3-'));
const noDir = join(tmpRoot, 'no-existe');

let app: FastifyInstance | undefined;

async function build(overrides: Partial<BuildAppOptions> = {}): Promise<FastifyInstance> {
  app = await buildApp({ config, modulesDir: noDir, staticDir: noDir, ...overrides });
  await app.ready();
  return app;
}

afterEach(async () => {
  await app?.close();
  app = undefined;
});

afterAll(() => {
  rmSync(tmpRoot, { recursive: true, force: true });
});

describe('GET /api/health', () => {
  it('responde 200 con estados "unknown" mientras no haya comprobaciones', async () => {
    const server = await build();
    const res = await server.inject({ method: 'GET', url: '/api/health' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      status: 'ok',
      llm: { provider: 'mock', status: 'unknown' },
      db: 'unknown',
    });
  });

  it('usa las comprobaciones registradas y marca "degraded" si una falla', async () => {
    const probe: FastifyPluginAsync = async (api) => {
      api.health.register('db', () => 'ok');
      api.health.register('llm', async () => {
        throw new Error('sin conexión');
      });
    };
    const server = await build({ extraModules: [probe] });
    const res = await server.inject({ method: 'GET', url: '/api/health' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      status: 'degraded',
      llm: { provider: 'mock', status: 'down' },
      db: 'ok',
    });
  });
});

describe('authenticate y requireRole', () => {
  const protectedModule: FastifyPluginAsync = async (api) => {
    api.get('/test/protegida', { onRequest: [api.requireRole('supervisor')] }, async (req) => ({
      user: req.user,
    }));
    api.get('/test/sesion', { onRequest: [api.authenticate] }, async () => ({ ok: true }));
  };

  it('responde 401 sin token', async () => {
    const server = await build({ extraModules: [protectedModule] });
    const res = await server.inject({ method: 'GET', url: '/api/test/protegida' });
    expect(res.statusCode).toBe(401);
    expect(res.json().message).toMatch(/No autorizado/);
    const res2 = await server.inject({ method: 'GET', url: '/api/test/sesion' });
    expect(res2.statusCode).toBe(401);
  });

  it('responde 401 con un token inválido', async () => {
    const server = await build({ extraModules: [protectedModule] });
    const res = await server.inject({
      method: 'GET',
      url: '/api/test/protegida',
      headers: { authorization: 'Bearer token.falso.xyz' },
    });
    expect(res.statusCode).toBe(401);
  });

  it('responde 403 con un rol incorrecto', async () => {
    const server = await build({ extraModules: [protectedModule] });
    const token = server.jwt.sign({ sub: 'u1', role: 'operario' });
    const res = await server.inject({
      method: 'GET',
      url: '/api/test/protegida',
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.statusCode).toBe(403);
    expect(res.json().message).toMatch(/Acceso denegado/);
  });

  it('responde 200 con el rol correcto', async () => {
    const server = await build({ extraModules: [protectedModule] });
    const token = server.jwt.sign({ sub: 'u2', role: 'supervisor' });
    const res = await server.inject({
      method: 'GET',
      url: '/api/test/protegida',
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().user).toMatchObject({ sub: 'u2', role: 'supervisor' });
  });
});

describe('fallback de la SPA', () => {
  const staticDir = join(tmpRoot, 'frontend-dist');

  beforeAll(() => {
    mkdirSync(staticDir, { recursive: true });
    writeFileSync(join(staticDir, 'index.html'), '<!doctype html><title>SafeMine</title>');
    writeFileSync(join(staticDir, 'app.js'), 'console.log("pwa");');
  });

  it('sirve archivos estáticos y devuelve index.html en rutas de la SPA', async () => {
    const server = await build({ staticDir });
    const asset = await server.inject({ method: 'GET', url: '/app.js' });
    expect(asset.statusCode).toBe(200);
    expect(asset.body).toContain('pwa');

    const spa = await server.inject({
      method: 'GET',
      url: '/operario/reportar',
      headers: { accept: 'text/html' },
    });
    expect(spa.statusCode).toBe(200);
    expect(spa.headers['content-type']).toMatch(/text\/html/);
    expect(spa.body).toContain('SafeMine');
  });

  it('no captura /api/* ni /socket.io/*', async () => {
    const server = await build({ staticDir });
    for (const url of ['/api/no-existe', '/api', '/socket.io/algo']) {
      const res = await server.inject({ method: 'GET', url, headers: { accept: 'text/html' } });
      expect(res.statusCode, url).toBe(404);
      expect(res.headers['content-type'], url).toMatch(/application\/json/);
    }
  });
});

describe('compresión de respuestas (EVF.5)', () => {
  const staticDir = join(tmpRoot, 'frontend-dist-compress');
  const bigJs = `console.log(${JSON.stringify('riesgo '.repeat(2000))});`;
  const rows = Array.from({ length: 300 }, (_, i) => ({ id: `r${i}`, tipo: 'derrame', zona: 3 }));
  const csv = ['id;tipo;zona', ...rows.map((r) => `${r.id};${r.tipo};${r.zona}`)].join('\n');

  const datos: FastifyPluginAsync = async (api) => {
    api.get('/datos', async () => ({ reportes: rows }));
    api.get('/datos.csv', async (_req, reply) =>
      reply.type('text/csv; charset=utf-8').header('content-disposition', 'attachment').send(csv),
    );
  };

  beforeAll(() => {
    mkdirSync(staticDir, { recursive: true });
    writeFileSync(join(staticDir, 'index.html'), '<!doctype html><title>SafeMine</title>');
    writeFileSync(join(staticDir, 'app.js'), bigJs);
  });

  it('entrega los estáticos con brotli o gzip según accept-encoding', async () => {
    const server = await build({ staticDir });
    const br = await server.inject({
      method: 'GET',
      url: '/app.js',
      headers: { 'accept-encoding': 'br, gzip' },
    });
    expect(br.statusCode).toBe(200);
    expect(br.headers['content-encoding']).toBe('br');
    expect(brotliDecompressSync(br.rawPayload).toString()).toBe(bigJs);

    const gz = await server.inject({
      method: 'GET',
      url: '/app.js',
      headers: { 'accept-encoding': 'gzip' },
    });
    expect(gz.headers['content-encoding']).toBe('gzip');
    expect(gunzipSync(gz.rawPayload).toString()).toBe(bigJs);

    const plano = await server.inject({ method: 'GET', url: '/app.js' });
    expect(plano.headers['content-encoding']).toBeUndefined();
    expect(plano.body).toBe(bigJs);
  });

  it('comprime las respuestas JSON y CSV de la API sin alterar su contenido', async () => {
    const server = await build({ extraModules: [datos] });
    const json = await server.inject({
      method: 'GET',
      url: '/api/datos',
      headers: { 'accept-encoding': 'gzip' },
    });
    expect(json.headers['content-encoding']).toBe('gzip');
    expect(JSON.parse(gunzipSync(json.rawPayload).toString())).toEqual({ reportes: rows });

    const archivo = await server.inject({
      method: 'GET',
      url: '/api/datos.csv',
      headers: { 'accept-encoding': 'br' },
    });
    expect(archivo.headers['content-type']).toMatch(/text\/csv/);
    expect(archivo.headers['content-disposition']).toBe('attachment');
    expect(archivo.headers['content-encoding']).toBe('br');
    expect(brotliDecompressSync(archivo.rawPayload).toString()).toBe(csv);
  });

  it('no comprime el handshake de Socket.IO', async () => {
    const server = await build();
    await server.listen({ port: 0, host: '127.0.0.1' });
    const { port } = server.server.address() as AddressInfo;
    const res = await fetch(`http://127.0.0.1:${port}/socket.io/?EIO=4&transport=polling`, {
      headers: { 'accept-encoding': 'br' },
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-encoding')).not.toBe('br');
    expect(await res.text()).toMatch(/"sid"/);
  });
});

describe('registro automático de módulos', () => {
  const modulesDir = join(tmpRoot, 'modules');

  beforeAll(() => {
    // Módulo con rutas: se monta bajo /api.
    mkdirSync(join(modulesDir, 'ping'), { recursive: true });
    writeFileSync(
      join(modulesDir, 'ping', 'routes.mjs'),
      "export default async function (app) { app.get('/ping', async () => ({ pong: true })); }",
    );
    // index.mjs es la interfaz pública del módulo y no debe cargarse como plugin.
    writeFileSync(join(modulesDir, 'ping', 'index.mjs'), 'export const PING = 1;');
    // Módulo sin routes (como llm-gateway): se ignora.
    mkdirSync(join(modulesDir, 'servicio'), { recursive: true });
    writeFileSync(join(modulesDir, 'servicio', 'provider.mjs'), 'export const x = 1;');
  });

  it('monta cada src/modules/<nombre>/routes bajo /api', async () => {
    const server = await build({ modulesDir });
    const res = await server.inject({ method: 'GET', url: '/api/ping' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ pong: true });
  });

  it('arranca sin módulos si la carpeta no existe', async () => {
    const server = await build({ modulesDir: noDir });
    const res = await server.inject({ method: 'GET', url: '/api/health' });
    expect(res.statusCode).toBe(200);
  });
});

describe('Socket.IO', () => {
  async function connect(server: FastifyInstance, auth?: Record<string, unknown>) {
    const { port } = server.server.address() as AddressInfo;
    const client = connectClient(`http://127.0.0.1:${port}`, {
      auth,
      transports: ['websocket'],
      reconnection: false,
    });
    return new Promise<{ ok: boolean; message?: string; close: () => void }>((resolve) => {
      client.on('connect', () => resolve({ ok: true, close: () => client.close() }));
      client.on('connect_error', (err) =>
        resolve({ ok: false, message: err.message, close: () => client.close() }),
      );
    });
  }

  it('rechaza el handshake sin token y lo acepta con un JWT válido', async () => {
    const server = await build();
    await server.listen({ port: 0, host: '127.0.0.1' });

    const denied = await connect(server);
    denied.close();
    expect(denied.ok).toBe(false);
    expect(denied.message).toMatch(/No autorizado/);

    const users: unknown[] = [];
    server.io.on('connection', (socket) => users.push(socket.data.user));
    const token = server.jwt.sign({ sub: 'u3', role: 'operario' });
    const accepted = await connect(server, { token });
    expect(accepted.ok).toBe(true);
    await new Promise((r) => setTimeout(r, 50));
    expect(users[0]).toMatchObject({ sub: 'u3', role: 'operario' });
    accepted.close();
  });
});
