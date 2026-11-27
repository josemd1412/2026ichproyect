import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderApp } from '../../../app/__tests__/renderApp';
import { resetSessionStore, useSessionStore, SESSION_STORAGE_KEY } from '../../../core/store';
import { makeAuthResponse, makeProfile, seedSession } from '../../../core/store/testing';
import { getSpeechOutput } from '../../../core/voice';
import { appRoutes, mockFetch } from './helpers';

const WIDTH = 360; // vista de 360 px (celular de gama baja, RNF-13)

function press(label: string) {
  fireEvent.click(screen.getByRole('button', { name: label }));
}

function typeCode(prefix: string, digits: string) {
  press(prefix);
  for (const d of digits) press(d);
  press('Seguir');
}

function typePin(pin: string) {
  for (const d of pin) press(d);
}

beforeEach(() => {
  resetSessionStore();
  const speech = getSpeechOutput();
  speech.setSilent(false);
  speech.setRate(1);
  speech.setVolume(1);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('P00 – consentimiento (HU-01 criterio 1)', () => {
  it('aparece solo en el primer uso y guarda los 3 consentimientos por separado', async () => {
    const auth = makeAuthResponse('operario');
    const { calls } = mockFetch(({ url, body }) => {
      if (url === '/api/auth/pin') return { body: auth };
      if (url === '/api/me/profile') {
        const patch = body as { consentimientos: object };
        return {
          body: {
            user: auth.user,
            profile: { ...auth.profile, consentimientos: { ...patch.consentimientos } },
          },
        };
      }
      return { status: 404, body: { error: 'no_encontrado', mensaje: 'No encontrado' } };
    });

    renderApp({ routes: appRoutes(), seed: false, width: WIDTH });
    expect(await screen.findByRole('heading', { name: 'Bienvenido a SafeMine' })).toBeTruthy();
    expect(screen.getByText(/inteligencia artificial \(IA\)/)).toBeTruthy();
    expect(screen.getByText(/No guardamos tu audio/)).toBeTruthy();

    const boxes = screen.getAllByRole('checkbox');
    expect(boxes).toHaveLength(3);
    // Por defecto, ningún permiso (opt-in, Ley 29733).
    expect(boxes.every((b) => !(b as HTMLInputElement).checked)).toBe(true);
    fireEvent.click(screen.getByRole('checkbox', { name: /Usar mi voz/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: /Aprender las palabras/ }));
    press('Acepto');

    expect(await screen.findByRole('heading', { name: 'Inicio de turno' })).toBeTruthy();
    expect(useSessionStore.getState().pendingConsents).toEqual({
      voz: true,
      emociones: false,
      vocabulario: true,
    });
    expect(localStorage.getItem(SESSION_STORAGE_KEY)).toContain('"consentAccepted":true');

    // Al iniciar sesión, los permisos se guardan en el perfil, cada uno por separado.
    typeCode('OP', '001');
    typePin('1111');
    await waitFor(() => expect(calls.some((c) => c.method === 'PATCH')).toBe(true));
    const patch = calls.find((c) => c.method === 'PATCH')!;
    expect(patch.body).toEqual({
      consentimientos: { voz: true, emociones: false, vocabulario: true },
    });
    await waitFor(() =>
      expect(useSessionStore.getState().profile?.consentimientos).toEqual({
        voz: true,
        emociones: false,
        vocabulario: true,
      }),
    );
    expect(useSessionStore.getState().pendingConsents).toBeNull();

    // Segunda vez (otra carga de la app): P00 ya no aparece.
    cleanup();
    useSessionStore.getState().endSession('logout');
    renderApp({ routes: appRoutes(), seed: false, width: WIDTH });
    expect(await screen.findByRole('heading', { name: 'Inicio de turno' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Bienvenido a SafeMine' })).toBeNull();
  });
});

describe('P01 – inicio de turno (HU-01 criterios 2 y 3)', () => {
  it('ingresa con OP001/1111, saluda por voz y lleva a la pantalla del operario', async () => {
    const auth = makeAuthResponse('operario');
    const { calls } = mockFetch(() => ({ body: auth }));
    const speak = vi.spyOn(getSpeechOutput(), 'speak');

    const { router } = renderApp({ routes: appRoutes(), role: null, width: WIDTH, path: '/' });
    expect(await screen.findByRole('heading', { name: 'Inicio de turno' })).toBeTruthy();
    typeCode('OP', '001');
    expect(screen.getByText('OP001')).toBeTruthy();
    typePin('1111');

    expect(await screen.findByText('Pantalla principal P02')).toBeTruthy();
    expect(router.state.location.pathname).toBe('/operario');
    expect(calls[0]).toMatchObject({
      url: '/api/auth/pin',
      method: 'POST',
      body: { userId: 'OP001', pin: '1111' },
    });
    expect(speak).toHaveBeenCalledWith('Hola Juan, turno día, zona 3.');
    const state = useSessionStore.getState();
    expect(state.token).toBe(auth.token);
    expect(state.lastUserCode).toBe('OP001');
    // La cabecera muestra la sala asignada (HU-01 criterio 4).
    expect(screen.getByText('Zona 3')).toBeTruthy();
  });

  it('respeta el modo silencio del perfil al saludar y aplica sus preferencias', async () => {
    const auth = makeAuthResponse('operario', {
      profile: makeProfile({ modoSilencio: true, ttsRate: 0.8, tema: 'claro' }),
    });
    mockFetch(() => ({ body: auth }));
    const speech = getSpeechOutput();
    let silentWhenSpeaking: boolean | null = null;
    vi.spyOn(speech, 'speak').mockImplementation(() => {
      silentWhenSpeaking = speech.silent;
      return Promise.resolve();
    });

    renderApp({ routes: appRoutes(), role: null, width: WIDTH });
    await screen.findByRole('heading', { name: 'Inicio de turno' });
    typeCode('OP', '001');
    typePin('1111');
    await screen.findByText('Pantalla principal P02');
    expect(silentWhenSpeaking).toBe(true);
    expect(speech.rate).toBe(0.8);
    await waitFor(() => expect(document.documentElement.dataset.theme).toBe('claro'));
  });

  it('el supervisor va a su inicio', async () => {
    mockFetch(() => ({ body: makeAuthResponse('supervisor') }));
    renderApp({ routes: appRoutes(), role: null, width: WIDTH });
    await screen.findByRole('heading', { name: 'Inicio de turno' });
    typeCode('SUP', '001');
    typePin('2222');
    expect(await screen.findByText('Dashboard S01')).toBeTruthy();
  });

  it('con PIN incorrecto muestra los intentos restantes, sin la palabra "error"', async () => {
    mockFetch(() => ({
      status: 401,
      body: {
        error: 'pin_no_coincide',
        mensaje:
          'El código o el PIN no coinciden. Te quedan 2 intentos; también puedes usar el QR de tu fotocheck.',
        detalles: { intentosRestantes: 2, ofrecerQr: true },
      },
    }));
    renderApp({ routes: appRoutes(), role: null, width: WIDTH });
    await screen.findByRole('heading', { name: 'Inicio de turno' });
    typeCode('OP', '001');
    typePin('9999');

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Te quedan 2 intentos');
    expect(alert.textContent?.toLowerCase()).not.toMatch(/error|inválido/);
    expect(screen.getByRole('img', { name: 'PIN: 0 de 4 dígitos' })).toBeTruthy();
    expect(useSessionStore.getState().token).toBeNull();
  });

  it('con la pausa (429) muestra la cuenta regresiva, bloquea el PIN y ofrece QR', async () => {
    const auth = makeAuthResponse('operario');
    const { calls } = mockFetch(({ url }) => {
      if (url === '/api/auth/qr') return { body: auth };
      return {
        status: 429,
        body: {
          error: 'pin_en_pausa',
          mensaje:
            'Por tu seguridad, pausamos el ingreso con PIN durante 1 minuto. Mientras tanto, puedes escanear el QR de tu fotocheck.',
          detalles: { ofrecerQr: true, segundosRestantes: 60 },
        },
      };
    });
    renderApp({ routes: appRoutes(), role: null, width: WIDTH });
    await screen.findByRole('heading', { name: 'Inicio de turno' });
    typeCode('OP', '001');
    typePin('9999');

    expect((await screen.findByTestId('cuenta-regresiva')).textContent).toBe('1:00');
    const keypad = screen.getByRole('group', { name: 'Teclado numérico' });
    expect((within(keypad).getByRole('button', { name: '1' }) as HTMLButtonElement).disabled).toBe(
      true,
    );

    // Sin BarcodeDetector (jsdom), el QR se escribe o pega.
    press('Escanear QR');
    fireEvent.change(screen.getByLabelText('Código del QR'), { target: { value: 'qr-op001' } });
    press('Ingresar con QR');
    expect(await screen.findByText('Pantalla principal P02')).toBeTruthy();
    expect(calls.at(-1)).toMatchObject({ url: '/api/auth/qr', body: { qrToken: 'qr-op001' } });
  });
});

describe('sesión vencida → P01', () => {
  it('con el token ya vencido, una pantalla protegida vuelve a P01', async () => {
    seedSession('operario', { expiraEn: new Date(Date.now() - 1000).toISOString() });
    renderApp({ routes: appRoutes(), seed: false, width: WIDTH, path: '/perfil' });
    expect(await screen.findByRole('heading', { name: 'Inicio de turno' })).toBeTruthy();
    await waitFor(() => expect(useSessionStore.getState().token).toBeNull());
    expect(screen.getByText(/Tu sesión terminó/)).toBeTruthy();
  });

  it('cuando el token vence con la app abierta, vuelve a P01', async () => {
    seedSession('operario', { expiraEn: new Date(Date.now() + 1500).toISOString() });
    renderApp({ routes: appRoutes(), seed: false, width: WIDTH, path: '/perfil' });
    expect(
      await screen.findByRole('heading', { name: 'Mi perfil' }, { timeout: 1200 }),
    ).toBeTruthy();
    expect(
      await screen.findByRole('heading', { name: 'Inicio de turno' }, { timeout: 5000 }),
    ).toBeTruthy();
    expect(useSessionStore.getState().endedReason).toBe('expired');
  });

  it('un 401 del servidor con token cierra la sesión', async () => {
    seedSession('operario');
    // P09 también carga lo aprendido e insignias (FE7); el 401 llega al guardar la preferencia.
    mockFetch((call) =>
      call.method === 'PATCH'
        ? { status: 401, body: { error: 'no_autenticado', mensaje: 'Tu sesión terminó.' } }
        : {
            body:
              call.url === '/api/me/vocab'
                ? { terms: [] }
                : { racha: 0, insignias: [], reconocimientos: [] },
          },
    );
    renderApp({ routes: appRoutes(), seed: false, width: WIDTH, path: '/perfil' });
    await screen.findByRole('heading', { name: 'Mi perfil' });
    press('Hablar más rápido');
    expect(await screen.findByRole('heading', { name: 'Inicio de turno' })).toBeTruthy();
  });
});
