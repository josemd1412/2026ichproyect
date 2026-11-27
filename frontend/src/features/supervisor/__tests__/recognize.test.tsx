import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Recognition, RecognitionsResponse } from '@safemine/shared';
import { resetRealtime } from '../../../core/realtime';
import type { FakeRealtime } from '../../../core/realtime/testing';
import { resetSessionStore } from '../../../core/store';
import { resetRecognized } from '../RecognizeButton';
import { resetSupervisorStore } from '../supervisorStore';
import { installFakeRealtime, makeReport, mockSupervisorApi, renderSupervisor } from './helpers';

/**
 * Bandera verde de FE7 (supervisor): botón "Reconocer" de S03 (HU-18 c. 1 y 2, CU-08) a 360 px.
 */

let fake: FakeRealtime;
let vibrateMock: ReturnType<typeof vi.fn>;

const RECOGNITION: Recognition = {
  id: 'rc1',
  userId: 'u-op001',
  tipo: 'supervisor',
  deUserId: 'u-supervisor',
  mensaje: 'Rosa reconoció tu reporte. ¡Gracias por cuidar a tu equipo!',
  en: '2026-11-26T14:30:00.000Z',
};

const BADGES: RecognitionsResponse = {
  racha: 5,
  insignias: [
    {
      id: 'ojo-de-halcon',
      nombre: 'Ojo de halcón',
      descripcion: '5 reportes en una semana.',
      en: '2026-11-26T10:00:00.000Z',
    },
  ],
  reconocimientos: [RECOGNITION],
};

/** Backend del supervisor más `recognize` (idempotente) y las insignias del operario. */
function backend(initial = [makeReport({ id: 'k1', estado: 'RECIBIDO' })]) {
  return mockSupervisorApi(initial, (call) => {
    if (call.method === 'POST' && /^\/api\/reports\/[^/]+\/recognize$/.test(call.url)) {
      return { body: { recognition: RECOGNITION } };
    }
    if (call.method === 'GET' && call.url === '/api/users/u-op001/recognitions') {
      return { body: BADGES };
    }
    return undefined;
  });
}

function recognizeCalls(calls: Array<{ url: string; method: string; body: unknown }>, id: string) {
  return calls.filter((c) => c.method === 'POST' && c.url === `/api/reports/${id}/recognize`);
}

beforeEach(() => {
  resetSessionStore();
  resetSupervisorStore();
  resetRecognized();
  fake = installFakeRealtime();
  vibrateMock = vi.fn(() => true);
  Object.defineProperty(navigator, 'vibrate', { configurable: true, value: vibrateMock });
});

afterEach(() => {
  cleanup();
  resetRealtime();
  fake.restore();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, 'vibrate');
});

describe('S03 – Reconocer (HU-18, CU-08)', () => {
  it('"Reconocer" llama a la API, confirma y queda deshabilitado tras el éxito (c. 1)', async () => {
    const { calls } = backend();
    renderSupervisor('/supervisor/reporte/k1');
    await screen.findByRole('heading', { name: 'Derrame' });

    const slot = document.querySelector<HTMLElement>('[data-slot="reconocer"]')!;
    const button = within(slot).getByRole('button', { name: /Reconocer/ });
    expect(button.className).toContain('sm-button--primary');
    expect(button.className).toContain('sm-button--full');
    fireEvent.click(button);

    await screen.findByText('Listo. El operario recibirá tu reconocimiento.');
    expect(recognizeCalls(calls, 'k1')).toHaveLength(1);
    expect(recognizeCalls(calls, 'k1')[0]!.body).toEqual({});
    const done = within(slot).getByRole('button', { name: /Reconocido/ }) as HTMLButtonElement;
    expect(done.disabled).toBe(true);
    expect(vibrateMock).toHaveBeenCalled();

    // Un segundo toque no es posible: no hay otra llamada.
    fireEvent.click(done);
    expect(recognizeCalls(calls, 'k1')).toHaveLength(1);
  });

  it('muestra las insignias del operario autor (c. 2)', async () => {
    backend();
    renderSupervisor('/supervisor/reporte/k1');
    const badges = await screen.findByRole('region', { name: 'Insignias del operario' });
    expect(within(badges).getByText('Ojo de halcón')).toBeTruthy();
    expect(within(badges).getByText(/5 reportes en una semana/)).toBeTruthy();
  });

  it('solo aparece en reportes enviados o posteriores', async () => {
    backend([makeReport({ id: 'k2', estado: 'CERRADO' })]);
    renderSupervisor('/supervisor/reporte/k2');
    await screen.findByRole('heading', { name: 'Derrame' });
    expect(screen.getByRole('button', { name: /Reconocer/ })).toBeTruthy();
    cleanup();

    resetSupervisorStore();
    backend([makeReport({ id: 'k3', estado: 'BORRADOR' })]);
    renderSupervisor('/supervisor/reporte/k3');
    await screen.findByRole('heading', { name: 'Derrame' });
    expect(screen.queryByRole('button', { name: /Reconocer/ })).toBeNull();
    expect(document.querySelector('[data-slot="reconocer"]')).toBeNull();
  });

  it('si la API falla, lo dice sin culpar y deja reintentar', async () => {
    mockSupervisorApi([makeReport({ id: 'k4' })], (call) =>
      call.url.endsWith('/recognize')
        ? { status: 409, body: { error: 'reporte_no_reconocible', mensaje: 'Aún no se puede.' } }
        : undefined,
    );
    renderSupervisor('/supervisor/reporte/k4');
    await screen.findByRole('heading', { name: 'Derrame' });
    fireEvent.click(screen.getByRole('button', { name: /Reconocer/ }));
    await screen.findByText('Aún no se puede.');
    await waitFor(() =>
      expect(
        (screen.getByRole('button', { name: /Reconocer/ }) as HTMLButtonElement).disabled,
      ).toBe(false),
    );
  });
});
