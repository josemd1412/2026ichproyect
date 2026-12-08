import { describe, expect, it, vi } from 'vitest';
import { reloadOnNewVersion } from '../appUpdate';

function container(controller: object | null) {
  const target = new EventTarget();
  return Object.assign(target, {
    controller,
    getRegistration: async () => undefined,
  }) as unknown as ServiceWorkerContainer;
}

describe('actualización de la PWA', () => {
  it('recarga si la versión nueva llega al abrir la app', () => {
    const sw = container({});
    const reload = vi.fn();
    reloadOnNewVersion(sw, reload, () => 1000);
    sw.dispatchEvent(new Event('controllerchange'));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('en pleno uso no recarga hasta que la app queda en segundo plano', () => {
    const sw = container({});
    const reload = vi.fn();
    let time = 0;
    reloadOnNewVersion(sw, reload, () => time);
    time = 60_000;
    sw.dispatchEvent(new Event('controllerchange'));
    expect(reload).not.toHaveBeenCalled();
  });

  it('en la primera instalación no recarga', () => {
    const sw = container(null);
    const reload = vi.fn();
    reloadOnNewVersion(sw, reload);
    sw.dispatchEvent(new Event('controllerchange'));
    expect(reload).not.toHaveBeenCalled();
  });
});
