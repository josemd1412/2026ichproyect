import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Profile } from '@safemine/shared';
import { renderApp } from '../../../app/__tests__/renderApp';
import { resetSessionStore, useSessionStore } from '../../../core/store';
import { makeAuthResponse, seedSession } from '../../../core/store/testing';
import { getSpeechOutput } from '../../../core/voice';
import { appRoutes, mockFetch } from './helpers';

/** Backend simulado de `PATCH /api/me/profile`: aplica el cambio y devuelve el perfil. */
function mockProfileApi() {
  const auth = makeAuthResponse('operario');
  let profile: Profile = auth.profile;
  return mockFetch(({ method, url, body }) => {
    if (method === 'PATCH' && url === '/api/me/profile') {
      const patch = body as Partial<Profile> & {
        consentimientos?: Partial<Profile['consentimientos']>;
      };
      profile = {
        ...profile,
        ...patch,
        consentimientos: { ...profile.consentimientos, ...(patch.consentimientos ?? {}) },
      };
      return { body: { user: auth.user, profile } };
    }
    return { status: 404, body: { error: 'no_encontrado', mensaje: 'No encontrado' } };
  });
}

function patches(calls: { method: string; body: unknown }[]) {
  return calls.filter((c) => c.method === 'PATCH').map((c) => c.body);
}

beforeEach(() => {
  resetSessionStore();
  seedSession('operario');
  const speech = getSpeechOutput();
  speech.setSilent(false);
  speech.setRate(1);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function openProfile() {
  renderApp({ routes: appRoutes(), seed: false, width: 360, path: '/perfil' });
  await screen.findByRole('heading', { name: 'Mi perfil' });
}

describe('P09 – perfil y preferencias (HU-24 criterio 1)', () => {
  it('cambia el tema al instante (data-theme) y lo guarda con PATCH', async () => {
    const { calls } = mockProfileApi();
    await openProfile();
    expect(document.documentElement.dataset.theme).toBe('oscuro');

    fireEvent.click(screen.getByRole('radio', { name: /Sol directo/ }));
    await waitFor(() => expect(document.documentElement.dataset.theme).toBe('sol'));
    expect(screen.getByRole('radio', { name: /Sol directo/ }).getAttribute('aria-checked')).toBe(
      'true',
    );
    await waitFor(() => expect(patches(calls)).toContainEqual({ tema: 'sol' }));
    expect(calls.find((c) => c.method === 'PATCH')?.headers.Authorization).toBe(
      'Bearer token-operario',
    );
    await screen.findByText('Guardado.');
  });

  it('el modo silencio llama a setSilent y se guarda', async () => {
    const { calls } = mockProfileApi();
    const setSilent = vi.spyOn(getSpeechOutput(), 'setSilent');
    await openProfile();

    const toggle = screen.getByRole('switch', { name: 'Modo silencio' });
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(toggle);
    expect(setSilent).toHaveBeenCalledWith(true);
    expect(getSpeechOutput().silent).toBe(true);
    await waitFor(() => expect(patches(calls)).toContainEqual({ modoSilencio: true }));
    expect(screen.getByRole('switch', { name: 'Modo silencio' }).getAttribute('aria-checked')).toBe(
      'true',
    );
  });

  it('la velocidad sube 0.1× al instante, dentro de 0.8×–1.3×, y se guarda', async () => {
    const { calls } = mockProfileApi();
    await openProfile();

    fireEvent.click(screen.getByRole('button', { name: 'Hablar más rápido' }));
    expect(getSpeechOutput().rate).toBe(1.1);
    expect(screen.getByText('1.1×')).toBeTruthy();
    await waitFor(() => expect(patches(calls)).toContainEqual({ ttsRate: 1.1 }));
    await waitFor(() => expect(useSessionStore.getState().profile?.ttsRate).toBe(1.1));
  });

  it('cambia cada consentimiento por separado y muestra "Lo que aprendí de ti"', async () => {
    const { calls } = mockProfileApi();
    await openProfile();
    fireEvent.click(screen.getByRole('switch', { name: /Permiso: adaptar el tono/ }));
    await waitFor(() =>
      expect(patches(calls)).toContainEqual({ consentimientos: { emociones: true } }),
    );
    expect(screen.getByRole('heading', { name: 'Lo que aprendí de ti' })).toBeTruthy();
  });

  it('si el servidor no responde, el cambio queda aplicado y lo explica con calma', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))),
    );
    await openProfile();
    fireEvent.click(screen.getByRole('radio', { name: /Claro/ }));
    await waitFor(() => expect(document.documentElement.dataset.theme).toBe('claro'));
    expect(await screen.findByText(/no pudimos guardarlo/)).toBeTruthy();
  });

  it('"Cerrar sesión" vuelve a P01', async () => {
    mockProfileApi();
    await openProfile();
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }));
    expect(await screen.findByRole('heading', { name: 'Inicio de turno' })).toBeTruthy();
    expect(useSessionStore.getState().token).toBeNull();
    expect(useSessionStore.getState().endedReason).toBe('logout');
  });
});
