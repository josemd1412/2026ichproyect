import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../../core/api';
import {
  createMemoryStorage,
  createOfflineQueue,
  resetOfflineQueue,
  setOfflineQueue,
} from '../../../core/offline';
import { resetEmergency, startEmergency } from '../emergency';

/** EV1-01: una emergencia que no pudo salir queda guardada y se envía aunque se cierre P06. */
describe('emergencia sin señal', () => {
  const storage = createMemoryStorage();
  const sent: string[] = [];
  let online = false;
  const call = vi.fn(async (name: string) => {
    if (!online) throw new TypeError('Failed to fetch');
    sent.push(name);
    return {} as never;
  });

  beforeEach(() => {
    vi.spyOn(api, 'call').mockImplementation(call as never);
    setOfflineQueue(
      createOfflineQueue({
        storage,
        api: { call } as never,
        getUserId: () => 'u1',
        hasToken: () => true,
        isOnline: () => online,
      }),
    );
  });

  afterEach(() => {
    resetEmergency();
    resetOfflineQueue();
    vi.restoreAllMocks();
  });

  it('se guarda y, al volver la señal tras salir de la pantalla, se envía una sola vez', async () => {
    await startEmergency({ texto: 'emergencia' });
    expect(await storage.getAll()).toHaveLength(1);

    resetEmergency(); // "Volver al inicio"
    online = true;
    const { getOfflineQueue } = await import('../../../core/offline');
    await getOfflineQueue().sync();
    await vi.waitFor(async () => expect(await storage.getAll()).toHaveLength(0));
    expect(sent).toEqual(['emergency']);
  });
});
