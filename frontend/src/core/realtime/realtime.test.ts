import { afterEach, describe, expect, it, vi } from 'vitest';
import { RealtimeClient } from './client';
import { FakeSocket, type FakeSocketOptions } from './testing';

const ROOM = { zonaId: 'z3', turnoId: 't-dia' };

function setup(options: FakeSocketOptions = {}) {
  const sockets: FakeSocket[] = [];
  const client = new RealtimeClient({
    factory: ({ auth }) => {
      const s = new FakeSocket(auth, options);
      sockets.push(s);
      return s;
    },
    stopGraceMs: 10,
  });
  return { client, sockets };
}

afterEach(() => vi.useRealTimers());

describe('RealtimeClient (core/realtime)', () => {
  it('se conecta con el token, se une a la sala y expone el canal', () => {
    const { client, sockets } = setup();
    client.acquire({ token: 't1', room: ROOM });
    expect(sockets).toHaveLength(1);
    expect(sockets[0]!.token).toBe('t1');
    expect(sockets[0]!.joins()).toEqual([ROOM]);
    expect(client.getSnapshot()).toMatchObject({ status: 'connected', channel: 'room:zona-3-dia' });
  });

  it('reparte eventos válidos e ignora los mal formados', () => {
    const { client, sockets } = setup();
    client.acquire({ token: 't1', room: ROOM });
    const handler = vi.fn();
    const off = client.on('report:voided', handler);
    sockets[0]!.serverEmit('report:voided', { reportId: 'r1', motivo: 'duplicado' });
    sockets[0]!.serverEmit('report:voided', { reportId: '' } as never);
    expect(handler).toHaveBeenCalledTimes(1);
    off();
    sockets[0]!.serverEmit('report:voided', { reportId: 'r2', motivo: 'duplicado' });
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('al reconectar vuelve a unirse y avisa después del ack', () => {
    const { client, sockets } = setup();
    client.acquire({ token: 't1', room: ROOM });
    const onReconnect = vi.fn(() => expect(sockets[0]!.joins()).toHaveLength(2));
    client.onReconnect(onReconnect);
    sockets[0]!.reconnect();
    expect(onReconnect).toHaveBeenCalledTimes(1);
    expect(client.getSnapshot().reconnections).toBe(1);
  });

  it('cambiar de sala envía room:join; cambiar de token crea otro socket', () => {
    const { client, sockets } = setup();
    const release = client.acquire({ token: 't1', room: ROOM });
    release();
    client.acquire({ token: 't1', room: { zonaId: 'z4', turnoId: 't-dia' } });
    expect(sockets).toHaveLength(1);
    expect(sockets[0]!.joins()).toHaveLength(2);
    client.acquire({ token: 't2', room: ROOM });
    expect(sockets).toHaveLength(2);
    expect(sockets[0]!.connected).toBe(false);
    expect(sockets[1]!.token).toBe('t2');
  });

  it('un room:join rechazado deja el mensaje del servidor', () => {
    const { client } = setup({ joinAck: () => ({ ok: false, error: 'No encontramos una sala.' }) });
    client.acquire({ token: 't1', room: ROOM });
    expect(client.getSnapshot()).toMatchObject({
      channel: null,
      error: 'No encontramos una sala.',
    });
  });

  it('cierra el socket cuando nadie lo usa (con margen al cambiar de pantalla)', () => {
    vi.useFakeTimers();
    const { client, sockets } = setup();
    const release = client.acquire({ token: 't1', room: ROOM });
    release();
    vi.advanceTimersByTime(5);
    const again = client.acquire({ token: 't1', room: ROOM });
    vi.advanceTimersByTime(50);
    expect(sockets[0]!.connected).toBe(true);
    again();
    vi.advanceTimersByTime(50);
    expect(sockets[0]!.connected).toBe(false);
    expect(client.getSnapshot().status).toBe('idle');
  });
});
