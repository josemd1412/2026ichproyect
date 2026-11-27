import { TelemetryEventInput, TelemetryRequest } from '@safemine/shared';
import { describe, expect, it, vi } from 'vitest';
import { createTelemetryClient } from '.';

const PERSONAL_FIELDS = [
  'nombre',
  'name',
  'email',
  'correo',
  'dni',
  'userId',
  'usuarioId',
  'telefono',
  'texto',
  'transcripcion',
  'ubicacion',
];

function setup() {
  const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => new Response('{}'));
  const client = createTelemetryClient({
    fetch: fetchMock as unknown as typeof fetch,
    batchDelayMs: 10_000,
  });
  const sentEvents = () =>
    fetchMock.mock.calls.flatMap(([, init]) => {
      const body = JSON.parse(String(init?.body));
      expect(TelemetryRequest.safeParse(body).success).toBe(true);
      return body.eventos as Record<string, unknown>[];
    });
  return { fetchMock, client, sentEvents };
}

describe('telemetría', () => {
  it('envía eventos válidos según TelemetryEventInput a POST /api/telemetry', async () => {
    const { fetchMock, client, sentEvents } = setup();
    client.trackLatency('asr', 412.6, { confianza: 0.83, turno: 1 });
    await client.flush();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('/api/telemetry');
    expect(init?.method).toBe('POST');
    const [event] = sentEvents();
    expect(TelemetryEventInput.safeParse(event).success).toBe(true);
    expect(event).toMatchObject({ etapa: 'asr', latenciaMs: 413, confianza: 0.83, fallo: false });
  });

  it('registra el barge-in', async () => {
    const { client, sentEvents } = setup();
    client.trackBargeIn(12);
    await client.flush();
    expect(sentEvents()[0]).toMatchObject({ bargeIn: true, latenciaMs: 12 });
  });

  it('no incluye campos personales: solo un id de sesión anónimo y aleatorio', async () => {
    const { client, sentEvents } = setup();
    client.trackLatency('asr', 300);
    client.trackBargeIn(5);
    // Aunque el llamador pase datos extra, no salen (el esquema es estricto).
    client.trackLatency('asr', 100, { nombre: 'Juan', dni: '12345678' } as never);
    await client.flush();
    const events = sentEvents();
    expect(events).toHaveLength(3);
    for (const event of events) {
      for (const field of PERSONAL_FIELDS) expect(event).not.toHaveProperty(field);
      expect(Object.keys(event).sort()).toEqual(
        expect.arrayContaining(['sesionAnonima', 'etapa', 'latenciaMs', 'en']),
      );
      expect(event.sesionAnonima).toBe(client.sessionId);
    }
    const other = createTelemetryClient({ fetch: vi.fn() as unknown as typeof fetch });
    expect(other.sessionId).not.toBe(client.sessionId);
  });

  it('descarta eventos inválidos sin lanzar error', async () => {
    const { client, fetchMock } = setup();
    expect(() => client.trackLatency('inventada' as never, 10)).not.toThrow();
    expect(() => client.trackLatency('asr', 10, { confianza: 7 })).not.toThrow();
    await client.flush();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('es fire-and-forget: si la red falla, no lanza ni bloquea', async () => {
    const client = createTelemetryClient({
      fetch: (async () => {
        throw new TypeError('Failed to fetch');
      }) as unknown as typeof fetch,
      batchDelayMs: 0,
    });
    expect(() => client.trackLatency('asr', 200)).not.toThrow();
    await expect(client.flush()).resolves.toBeUndefined();
  });

  it('agrupa los eventos y los envía tras el retraso', async () => {
    vi.useFakeTimers();
    try {
      const fetchMock = vi.fn(async () => new Response('{}'));
      const client = createTelemetryClient({
        fetch: fetchMock as unknown as typeof fetch,
        batchDelayMs: 500,
      });
      client.trackLatency('asr', 1);
      client.trackLatency('asr', 2);
      expect(fetchMock).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(500);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });
});
