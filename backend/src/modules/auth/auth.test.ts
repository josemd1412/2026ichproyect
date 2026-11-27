/**
 * Bandera verde de BE1: auth, perfil y health de la base con `app.inject` sobre un SQLite temporal
 * (migración con la CLI de Prisma + seed), igual que `src/db/seed.test.ts`.
 *
 * Cubre HU-01 (criterios 2–3), HU-24 (criterios 1–2), RNF-07 (401/403, rate limit) y RNF-09
 * (consentimientos granulares y borrado de emociones).
 */
import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runSeed } from '../../../prisma/seed/index';
import { buildApp } from '../../app';
import { loadConfig } from '../../config/env';
import { disconnectPrisma, getPrisma } from '../../db/client';
import { BACKEND_DIR } from '../../db/database-url';
import profileModule from '../profile/routes';
import systemModule from '../system/routes';
import authModule, { AUTH_RATE_LIMIT } from './routes';

const PRISMA_BIN = resolve(BACKEND_DIR, 'node_modules', '.bin', 'prisma');

const config = loadConfig({
  NODE_ENV: 'test',
  JWT_SECRET: 'secreto-de-prueba',
  DATABASE_URL: 'file:./no-se-usa.db',
});

/** Ruta protegida de prueba para comprobar 401 y 403 con `requireRole`. */
const probe: FastifyPluginAsync = async (api) => {
  api.get('/test/solo-supervisor', { onRequest: [api.requireRole('supervisor')] }, async () => ({
    ok: true,
  }));
};

let dir: string;
const apps: FastifyInstance[] = [];

async function build(): Promise<FastifyInstance> {
  const noDir = join(dir, 'sin-modulos');
  const app = await buildApp({
    config,
    modulesDir: noDir,
    staticDir: noDir,
    extraModules: [authModule, profileModule, systemModule, probe],
  });
  await app.ready();
  apps.push(app);
  return app;
}

function loginPin(app: FastifyInstance, userId: string, pin: string) {
  return app.inject({ method: 'POST', url: '/api/auth/pin', payload: { userId, pin } });
}

async function tokenFor(app: FastifyInstance, userId: string, pin: string): Promise<string> {
  const res = await loginPin(app, userId, pin);
  expect(res.statusCode).toBe(200);
  return res.json<{ token: string }>().token;
}

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'safemine-be1-'));
  const url = `file:${join(dir, 'test.db')}`;
  execFileSync(PRISMA_BIN, ['migrate', 'deploy'], {
    cwd: BACKEND_DIR,
    env: { ...process.env, DATABASE_URL: url },
    stdio: 'pipe',
  });
  // Los módulos usan el cliente compartido, que se crea con DATABASE_URL en el primer uso.
  process.env['DATABASE_URL'] = url;
  await runSeed(getPrisma(), () => {});
}, 60_000);

afterAll(async () => {
  await Promise.all(apps.map((app) => app.close()));
  await disconnectPrisma();
  if (dir) rmSync(dir, { recursive: true, force: true });
});

describe('POST /api/auth/pin (HU-01)', () => {
  let app: FastifyInstance;
  beforeAll(async () => {
    app = await build();
  });

  it('entra con OP001/1111: JWT { sub, role } con expiración, perfil y sala zona-turno', async () => {
    const started = Date.now();
    const res = await loginPin(app, 'OP001', '1111');
    expect(res.statusCode).toBe(200);
    // HU-01 criterio 2: entra en ≤ 10 s (aquí, solo el servidor).
    expect(Date.now() - started).toBeLessThan(10_000);

    const body = res.json();
    expect(body.user).toMatchObject({ nombre: 'Juan Quispe', rol: 'operario' });
    expect(body.user).not.toHaveProperty('pinHash');
    // Datos para "Hola {nombre}, turno {turno}, zona {zona}".
    expect(body.sala).toMatchObject({
      slug: 'zona-1-dia',
      zonaNombre: 'Zona 1',
      turnoNombre: 'día',
    });
    expect(body.profile).toMatchObject({ tema: 'oscuro', modoSilencio: false, ttsRate: 1 });

    const payload = app.jwt.verify<{ sub: string; role: string; exp: number; iat: number }>(
      body.token,
    );
    expect(payload).toMatchObject({ sub: body.user.id, role: 'operario' });
    expect(payload.exp - payload.iat).toBe(12 * 3600);
    expect(new Date(body.expiraEn).getTime()).toBe(payload.exp * 1000);
  });

  it('acepta el código del fotocheck sin distinguir mayúsculas', async () => {
    const res = await loginPin(app, 'sup001', '2222');
    expect(res.statusCode).toBe(200);
    expect(res.json().user.rol).toBe('supervisor');
  });

  it('PIN incorrecto: 401 amable, sin "error" en el mensaje y con intentos restantes', async () => {
    const res = await loginPin(app, 'SUP001', '0000');
    expect(res.statusCode).toBe(401);
    const body = res.json();
    expect(body.error).toBe('pin_no_coincide');
    expect(body.mensaje).not.toMatch(/error/i);
    expect(body.detalles).toMatchObject({ intentosRestantes: 2, ofrecerQr: true });
  });

  it('un código inexistente responde igual que un PIN incorrecto', async () => {
    const res = await loginPin(app, 'NADIE99', '1234');
    expect(res.statusCode).toBe(401);
    expect(res.json().error).toBe('pin_no_coincide');
  });

  it('rechaza un PIN que no tiene 4 dígitos (400)', async () => {
    const res = await loginPin(app, 'OP001', '12');
    expect(res.statusCode).toBe(400);
  });

  it('tras 3 fallos pausa el PIN 1 minuto, ofrece el QR y el mensaje no dice "error"', async () => {
    expect((await loginPin(app, 'HSE001', '9999')).statusCode).toBe(401);
    expect((await loginPin(app, 'HSE001', '9998')).statusCode).toBe(401);

    const third = await loginPin(app, 'HSE001', '9997');
    expect(third.statusCode).toBe(429);
    const body = third.json();
    expect(body.error).toBe('pin_en_pausa');
    expect(body.mensaje).toMatch(/1 minuto/);
    expect(body.mensaje).toMatch(/QR/);
    expect(body.mensaje).not.toMatch(/error/i);
    expect(body.detalles.ofrecerQr).toBe(true);
    expect(body.detalles.segundosRestantes).toBeGreaterThan(55);
    expect(Number(third.headers['retry-after'])).toBeGreaterThan(55);

    // Durante la pausa, ni el PIN correcto entra.
    const locked = await loginPin(app, 'HSE001', '3333');
    expect(locked.statusCode).toBe(429);
  });

  it('el QR del fotocheck entra durante la pausa y la levanta', async () => {
    const qr = await app.inject({
      method: 'POST',
      url: '/api/auth/qr',
      payload: { qrToken: 'qr-hse001' },
    });
    expect(qr.statusCode).toBe(200);
    expect(qr.json().user.rol).toBe('hse');
    // HSE no tiene sala de zona fija.
    expect(qr.json().sala).toBeNull();

    expect((await loginPin(app, 'HSE001', '3333')).statusCode).toBe(200);
  });

  it('un QR desconocido responde 401 con un mensaje amable', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/qr',
      payload: { qrToken: 'qr-falso' },
    });
    expect(res.statusCode).toBe(401);
    expect(res.json().mensaje).not.toMatch(/error/i);
  });

  it('la brigada (BRI001/5555) inicia sesión con su rol', async () => {
    const res = await loginPin(app, 'BRI001', '5555');
    expect(res.statusCode).toBe(200);
    expect(res.json().user.rol).toBe('brigada');
  });
});

describe('autorización (RNF-07)', () => {
  let app: FastifyInstance;
  beforeAll(async () => {
    app = await build();
  });

  it('401 sin token y con un token inválido', async () => {
    expect((await app.inject({ method: 'GET', url: '/api/me/profile' })).statusCode).toBe(401);
    const res = await app.inject({
      method: 'GET',
      url: '/api/test/solo-supervisor',
      headers: { authorization: 'Bearer token-falso' },
    });
    expect(res.statusCode).toBe(401);
  });

  it('403 con un rol incorrecto y 200 con el rol correcto', async () => {
    const op = await tokenFor(app, 'OP001', '1111');
    const forbidden = await app.inject({
      method: 'GET',
      url: '/api/test/solo-supervisor',
      headers: { authorization: `Bearer ${op}` },
    });
    expect(forbidden.statusCode).toBe(403);

    const sup = await tokenFor(app, 'SUP001', '2222');
    const ok = await app.inject({
      method: 'GET',
      url: '/api/test/solo-supervisor',
      headers: { authorization: `Bearer ${sup}` },
    });
    expect(ok.statusCode).toBe(200);
  });

  it(`aplica rate limit en /auth/* (más de ${AUTH_RATE_LIMIT.max} por minuto)`, async () => {
    const limited = await build();
    for (let i = 0; i < AUTH_RATE_LIMIT.max; i++) {
      const res = await limited.inject({ method: 'POST', url: '/api/auth/pin', payload: {} });
      expect(res.statusCode).toBe(400);
    }
    const res = await limited.inject({ method: 'POST', url: '/api/auth/pin', payload: {} });
    expect(res.statusCode).toBe(429);
    expect(res.json().mensaje).toMatch(/Espera/);
    expect(res.json().mensaje).not.toMatch(/error/i);
  });
});

describe('GET/PATCH /api/me/profile (HU-24, RNF-09)', () => {
  let app: FastifyInstance;
  let token: string;
  beforeAll(async () => {
    app = await build();
    token = await tokenFor(app, 'OP001', '1111');
  });

  const auth = () => ({ authorization: `Bearer ${token}` });

  it('GET devuelve el usuario y sus preferencias, con consentimientos en false', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/me/profile', headers: auth() });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      user: { rol: 'operario' },
      profile: {
        tema: 'oscuro',
        modoSilencio: false,
        consentimientos: { voz: false, emociones: false, vocabulario: false },
      },
    });
  });

  it('PATCH guarda modo silencio, tema, velocidad y volumen', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: '/api/me/profile',
      headers: auth(),
      payload: { modoSilencio: true, tema: 'sol', ttsRate: 0.8, ttsVolume: 0.6 },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().profile).toMatchObject({
      modoSilencio: true,
      tema: 'sol',
      ttsRate: 0.8,
      ttsVolume: 0.6,
    });
  });

  it('las preferencias se cargan al entrar desde otro dispositivo (HU-24 criterio 2)', async () => {
    const other = await build();
    const login = await loginPin(other, 'OP001', '1111');
    expect(login.json().profile).toMatchObject({ modoSilencio: true, tema: 'sol', ttsRate: 0.8 });

    const res = await other.inject({
      method: 'GET',
      url: '/api/me/profile',
      headers: { authorization: `Bearer ${login.json().token}` },
    });
    expect(res.json().profile).toMatchObject({ modoSilencio: true, tema: 'sol' });
  });

  it('rechaza una velocidad fuera de 0.8–1.3, un tema inválido o un cuerpo vacío (400)', async () => {
    for (const payload of [{ ttsRate: 1.5 }, { ttsRate: 0.5 }, { tema: 'azul' }, {}]) {
      const res = await app.inject({
        method: 'PATCH',
        url: '/api/me/profile',
        headers: auth(),
        payload,
      });
      expect(res.statusCode, JSON.stringify(payload)).toBe(400);
    }
  });

  it('cambia cada consentimiento por separado y conserva los demás', async () => {
    const first = await app.inject({
      method: 'PATCH',
      url: '/api/me/profile',
      headers: auth(),
      payload: { consentimientos: { voz: true, emociones: true } },
    });
    expect(first.json().profile.consentimientos).toEqual({
      voz: true,
      emociones: true,
      vocabulario: false,
    });

    const second = await app.inject({
      method: 'PATCH',
      url: '/api/me/profile',
      headers: auth(),
      payload: { consentimientos: { vocabulario: true }, adaptarEmocion: false },
    });
    expect(second.json().profile).toMatchObject({
      adaptarEmocion: false,
      consentimientos: { voz: true, emociones: true, vocabulario: true },
    });
  });

  it('retirar el consentimiento de emociones borra las registradas', async () => {
    const prisma = getPrisma();
    const userId = app.jwt.decode<{ sub: string }>(token)!.sub;
    await prisma.profile.update({
      where: { userId },
      data: {
        emociones: [{ emocion: 'estres', fuente: 'declarada', en: new Date().toISOString() }],
      },
    });
    const before = await app.inject({ method: 'GET', url: '/api/me/profile', headers: auth() });
    expect(before.json().profile.emociones).toHaveLength(1);

    const res = await app.inject({
      method: 'PATCH',
      url: '/api/me/profile',
      headers: auth(),
      payload: { consentimientos: { emociones: false } },
    });
    expect(res.json().profile.emociones).toEqual([]);
  });

  it('una zona habitual inexistente responde 400 con un mensaje amable', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: '/api/me/profile',
      headers: auth(),
      payload: { zonaHabitualId: 'zona-que-no-existe' },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().mensaje).not.toMatch(/error/i);
  });
});

describe('GET /api/health', () => {
  it('informa db: ok con la base disponible', async () => {
    const app = await build();
    const res = await app.inject({ method: 'GET', url: '/api/health' });
    expect(res.statusCode).toBe(200);
    expect(res.json().db).toBe('ok');
  });
});
