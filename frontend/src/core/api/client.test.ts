import { describe, expect, it, vi } from 'vitest';
import { makeAuthResponse } from '../store/testing';
import { ApiRequestError, NETWORK_MESSAGE, createApiClient } from './index';

function reply(status: number, body: unknown) {
  return vi.fn(
    async (_url: RequestInfo | URL, _init?: RequestInit) =>
      new Response(body === undefined ? '' : JSON.stringify(body), { status }),
  );
}

describe('createApiClient', () => {
  it('usa método y ruta del contrato, agrega el Bearer y valida la respuesta', async () => {
    const auth = makeAuthResponse('operario');
    const fetch = reply(200, { user: auth.user, profile: auth.profile });
    const api = createApiClient({ fetch, getToken: () => 'abc' });

    const result = await api.call('patchProfile', { body: { tema: 'sol' } });
    expect(result.profile.userId).toBe(auth.profile.userId);
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe('/api/me/profile');
    expect(init?.method).toBe('PATCH');
    expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer abc');
    expect(init?.body).toBe(JSON.stringify({ tema: 'sol' }));
  });

  it('sin token no envía Authorization', async () => {
    const fetch = reply(200, makeAuthResponse('operario'));
    await createApiClient({ fetch }).call('authPin', { body: { userId: 'OP001', pin: '1111' } });
    expect(
      (fetch.mock.calls[0]![1]?.headers as Record<string, string>).Authorization,
    ).toBeUndefined();
  });

  it('convierte ApiError en ApiRequestError con el mensaje y los detalles', async () => {
    const fetch = reply(401, {
      error: 'pin_no_coincide',
      mensaje: 'El código o el PIN no coinciden. Te quedan 2 intentos.',
      detalles: { intentosRestantes: 2, ofrecerQr: true },
    });
    const onUnauthorized = vi.fn();
    const api = createApiClient({ fetch, onUnauthorized });
    const failure = await api
      .call('authPin', { body: { userId: 'OP001', pin: '0000' } })
      .catch((e: unknown) => e);
    expect(failure).toBeInstanceOf(ApiRequestError);
    const error = failure as ApiRequestError;
    expect(error.status).toBe(401);
    expect(error.code).toBe('pin_no_coincide');
    expect(error.mensaje).toContain('Te quedan 2 intentos');
    expect(error.detailNumber('intentosRestantes')).toBe(2);
    expect(error.detailFlag('ofrecerQr')).toBe(true);
    // Sin token no es una sesión vencida.
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it('un 401 con token avisa de la sesión vencida', async () => {
    const onUnauthorized = vi.fn();
    const api = createApiClient({
      fetch: reply(401, undefined),
      getToken: () => 't',
      onUnauthorized,
    });
    const error = (await api.call('getProfile').catch((e: unknown) => e)) as ApiRequestError;
    expect(onUnauthorized).toHaveBeenCalledOnce();
    expect(error.mensaje).toMatch(/Vuelve a ingresar/);
  });

  it('sin red o con respuesta inesperada da un mensaje amable', async () => {
    const offline = createApiClient({
      fetch: vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))),
    });
    const e1 = (await offline.call('health').catch((e: unknown) => e)) as ApiRequestError;
    expect(e1.code).toBe('sin_conexion');
    expect(e1.mensaje).toBe(NETWORK_MESSAGE);

    const weird = createApiClient({ fetch: reply(200, { nada: true }) });
    const e2 = (await weird.call('getProfile').catch((e: unknown) => e)) as ApiRequestError;
    expect(e2.code).toBe('respuesta_inesperada');
    for (const e of [e1, e2]) expect(e.mensaje.toLowerCase()).not.toMatch(/error|inválid/);
  });
});
