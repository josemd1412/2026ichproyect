import { vi } from 'vitest';
import type { RegisteredRoute } from '../../../app/featureRoutes';
import { discoverFeatureRoutes } from '../../../app/featureRoutes';

export interface MockReply {
  status?: number;
  body?: unknown;
}

export interface RecordedCall {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: unknown;
}

/**
 * Sustituye `fetch` por un manejador por ruta. Devuelve la lista de llamadas registradas.
 * El manejador recibe la URL, el método y el body ya parseado.
 */
export function mockFetch(handler: (call: RecordedCall) => MockReply | Promise<MockReply>) {
  const calls: RecordedCall[] = [];
  const fn = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const call: RecordedCall = {
      url: String(input),
      method: init.method ?? 'GET',
      headers: (init.headers as Record<string, string>) ?? {},
      body: typeof init.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined,
    };
    calls.push(call);
    const reply = await handler(call);
    return new Response(reply.body === undefined ? '' : JSON.stringify(reply.body), {
      status: reply.status ?? 200,
      headers: { 'Content-Type': 'application/json' },
    });
  });
  vi.stubGlobal('fetch', fn);
  return { calls, fn };
}

/** Rutas reales de las features más inicios de rol simulados (FE3/FE4 aún no existen). */
export function appRoutes(): RegisteredRoute[] {
  const real = discoverFeatureRoutes().filter(
    (r) => r.path !== '/operario' && r.path !== '/supervisor',
  );
  return [
    ...real,
    { path: '/operario', element: <p>Pantalla principal P02</p>, feature: 'prueba' },
    { path: '/supervisor', element: <p>Dashboard S01</p>, feature: 'prueba' },
  ];
}
