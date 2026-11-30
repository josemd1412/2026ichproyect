import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  ConfirmResponse,
  DraftResponse,
  Recognition,
  RecognitionsResponse,
  Report,
  ShiftSummaryResponse,
  TriageResult,
  VocabTerm,
  ZonesResponse,
} from '@safemine/shared';
import { renderApp } from '../../../app/__tests__/renderApp';
import { discoverFeatureRoutes } from '../../../app/featureRoutes';
import { PHRASE_CATALOG, fillTemplate } from '../../../content/microcopy/catalog';
import { HELP_AI_DISCLOSURE, helpSpeech } from '../../../content/microcopy/help';
import { resetRealtime } from '../../../core/realtime';
import { installFakeRealtime } from '../../../core/realtime/testing';
import type { FakeRealtime } from '../../../core/realtime/testing';
import { useSessionStore } from '../../../core/store';
import { makeProfile, seedSession } from '../../../core/store/testing';
import type { TelemetryClient } from '../../../core/telemetry';
import { getSpeechOutput } from '../../../core/voice';
import type { SpeechInput, SpeechInputHandlers, SpeechResult } from '../../../core/voice';
import { BADGE_REVEAL_DELAY_MS } from '../BadgeReveal';
import { EMOTION_PACING_MS, restoreSpeechPace } from '../emotionPacing';
import { resetMyReports } from '../myReports';
import { resetHelpFlow } from '../P08helpState';
import { resetRecognitionLive } from '../recognitionLive';
import { configureReportFlow, resetReportFlow, useReportFlow } from '../reportFlow';
import { resetSpokenText } from '../spokenText';
import { resetOperatorAcks } from '../useOperatorAcks';
import { resetZoneCatalog } from '../zoneCatalog';
import { mockFetch } from './helpers';
import type { MockReply, RecordedCall } from './helpers';

/**
 * Bandera verde de FE7 (operario): P08 ayuda contextual y tarjetas (HU-14, Flujo 4), derivación al
 * supervisor (RF-19), insignia en P05 y `recognition:new` (HU-13, HU-18), P09 (HU-11 c. 4, HU-12),
 * resumen del turno y adaptación emocional. Celular de 360 px con voz, `fetch` y socket simulados.
 */

const WIDTH = 360;

class FakeInput implements SpeechInput {
  readonly kind = 'webspeech' as const;
  listening = false;
  handlers: SpeechInputHandlers | null = null;
  next = '';
  start = vi.fn(async (handlers?: SpeechInputHandlers) => {
    this.listening = true;
    this.handlers = handlers ?? null;
  });
  stop = vi.fn(async (): Promise<SpeechResult> => {
    this.listening = false;
    return { texto: this.next, confianza: 0.95, latenciaMs: 40, motor: 'webspeech' };
  });
  abort = vi.fn(() => {
    this.listening = false;
  });
}

let input: FakeInput;
let realtime: FakeRealtime;
let clock: number;
let spoken: string[];
let unsubscribe: () => void;
const feedback = { vibrate: vi.fn(() => true), beep: vi.fn(() => true) };
const telemetry: TelemetryClient = {
  sessionId: 'test',
  trackLatency: vi.fn(),
  trackBargeIn: vi.fn(),
  flush: async () => undefined,
};

// ── Datos ──────────────────────────────────────────────────────────────────

function makeReport(overrides: Partial<Report> = {}): Report {
  return {
    id: 'r1',
    autorId: 'u-operario',
    zonaId: 'z4',
    tipo: 'derrame',
    ubicacion: 'cerca del chute',
    descripcion: 'Derrame de aceite cerca del chute',
    transcripcion: 'Reporto derrame de aceite cerca del chute, zona 4',
    personasAfectadas: null,
    severidadIA: 'ambar',
    severidadFinal: null,
    confianza: 0.85,
    emergencia: false,
    anonimo: false,
    provisional: false,
    estado: 'BORRADOR',
    protocoloId: null,
    creadoEn: '2026-11-26T10:00:00.000Z',
    ...overrides,
  };
}

function makeTriage(overrides: Partial<TriageResult> = {}): TriageResult {
  return {
    tipo: 'derrame',
    zona: '4',
    ubicacion: 'cerca del chute',
    descripcion: 'Derrame de aceite cerca del chute',
    personasAfectadas: null,
    severidad: 'ambar',
    esEmergencia: false,
    confianza: 0.85,
    emocionInferida: null,
    faltantes: [],
    ...overrides,
  };
}

function makeDraft(overrides: Partial<DraftResponse> = {}): DraftResponse {
  return {
    report: makeReport(),
    triage: makeTriage(),
    protocolo: null,
    mensaje: 'Derrame en zona 4, severidad media. ¿Lo envío?',
    confirmacion: 'explicita',
    provisional: false,
    ...overrides,
  };
}

/** Flujo 4: la tarjeta "Derrumbe" llega sin zona → P04b; al elegir la zona 3 → P04 en rojo. */
const DERRUMBE_DRAFT = makeDraft({
  report: makeReport({ tipo: 'derrumbe', zonaId: null, severidadIA: 'rojo' }),
  triage: makeTriage({
    tipo: 'derrumbe',
    zona: null,
    ubicacion: null,
    severidad: 'rojo',
    faltantes: ['zona'],
  }),
  mensaje: 'Derrumbe, severidad alta. ¿En qué zona?',
});

function makeConfirm(insigniasNuevas: string[] = []): ConfirmResponse {
  return {
    report: makeReport({ estado: 'ENVIADO' }),
    reconocimiento: {
      mensaje: 'Enviado. Gracias por cuidar a tu equipo.',
      racha: 5,
      insigniasNuevas,
    },
    deshacerHasta: new Date(Date.now() + 10_000).toISOString(),
  };
}

const ZONES: ZonesResponse = {
  zonas: [
    { id: 'z3', nombre: 'Zona 3', areaId: 'a1' },
    { id: 'z4', nombre: 'Zona 4', areaId: 'a1' },
  ],
  turnos: [{ id: 't-dia', nombre: 'día', horaInicio: '07:00', horaFin: '19:00' }],
  supervisor: { id: 'u-supervisor', nombre: 'Rosa Huamán' },
};

const VOCAB: VocabTerm[] = [
  { id: 'v1', termino: 'chut', normalizado: 'chute', frecuencia: 2, areaId: null },
  { id: 'v2', termino: 'shotcrete', normalizado: 'shotcrete', frecuencia: 3, areaId: null },
];

const RECOGNITIONS: RecognitionsResponse = {
  racha: 5,
  insignias: [
    {
      id: 'ojo-de-halcon',
      nombre: 'Ojo de halcón',
      descripcion: '5 reportes en una semana.',
      en: '2026-11-26T10:00:00.000Z',
    },
  ],
  reconocimientos: [
    {
      id: 'rc1',
      userId: 'u-operario',
      tipo: 'supervisor',
      deUserId: 'u-supervisor',
      mensaje: 'Rosa reconoció tu reporte. ¡Gracias por cuidar a tu equipo!',
      en: '2026-11-26T10:00:00.000Z',
    },
  ],
};

type Handler = (call: RecordedCall) => MockReply | Promise<MockReply> | undefined;

function backend(overrides: Record<string, Handler> = {}) {
  return mockFetch(async (call) => {
    const custom = overrides[`${call.method} ${call.url}`];
    if (custom) {
      const reply = await custom(call);
      if (reply) return reply;
    }
    switch (`${call.method} ${call.url}`) {
      case 'GET /api/zones':
        return { body: ZONES };
      case 'POST /api/reports/draft':
        return { body: makeDraft() };
      case 'PATCH /api/reports/r1': {
        const body = call.body as { zonaId?: string; tipo?: Report['tipo'] };
        return {
          body: {
            report: makeReport({ ...DERRUMBE_DRAFT.report, zonaId: body.zonaId ?? 'z3' }),
            mensaje: 'Peligro en zona 3. ¿Envío la alerta?',
            confirmacion: 'explicita',
          },
        };
      }
      case 'POST /api/reports/r1/confirm':
        return { body: makeConfirm() };
      case 'POST /api/rooms/me/help':
        return { body: { enviado: true, room: 'room:zona-3-dia', salaId: 'room-z3-dia' } };
      case 'GET /api/reports?mine=1':
        return { body: { reports: [] } };
      case 'GET /api/me/vocab':
        return { body: { terms: VOCAB } };
      case 'DELETE /api/me/vocab/v1':
        return { body: { ok: true } };
      case 'GET /api/me/recognitions':
        return { body: RECOGNITIONS };
      case 'PATCH /api/me/profile': {
        const state = useSessionStore.getState();
        const patch = call.body as { borrarEmociones?: boolean };
        return {
          body: {
            user: state.user,
            profile: { ...state.profile, emociones: patch.borrarEmociones ? [] : [] },
          },
        };
      }
    }
    return { status: 404, body: { error: 'no_encontrado', mensaje: 'No encontrado' } };
  });
}

// ── Utilidades ─────────────────────────────────────────────────────────────

function calls(list: RecordedCall[], url: string, method = 'POST') {
  return list.filter((c) => c.url === url && c.method === method);
}

async function say(text: string, holdMs = 1500) {
  input.next = text;
  const button = screen.getByRole('button', { name: 'Mantén para hablar' });
  fireEvent.pointerDown(button, { button: 0, pointerId: 1 });
  await act(async () => {
    input.handlers?.onPartial?.(text);
  });
  clock += holdMs;
  await act(async () => {
    fireEvent.pointerUp(button, { button: 0, pointerId: 1 });
  });
}

function renderAt(path: string) {
  return renderApp({ routes: discoverFeatureRoutes(), width: WIDTH, path });
}

async function openMain() {
  renderAt('/operario');
  await screen.findByRole('heading', { name: 'Reportar un riesgo' });
  // El catálogo de zonas trae el nombre del supervisor ("Rosa Huamán").
  await act(async () => undefined);
}

function oneOf(intent: keyof typeof PHRASE_CATALOG, vars = {}): string[] {
  return PHRASE_CATALOG[intent].map((t) => fillTemplate(t, vars));
}

function cssBlock(css: string, selector: string): string {
  const start = css.indexOf(`${selector} {`);
  return start < 0 ? '' : css.slice(start, css.indexOf('}', start));
}

beforeEach(() => {
  resetReportFlow();
  resetSpokenText();
  resetHelpFlow();
  resetRecognitionLive();
  resetMyReports();
  resetZoneCatalog();
  resetOperatorAcks();
  realtime = installFakeRealtime();
  input = new FakeInput();
  clock = 0;
  feedback.vibrate.mockClear();
  configureReportFlow({
    input,
    feedback,
    telemetry: () => telemetry,
    now: () => clock,
    newClientId: () => 'client-1',
  });
  const speech = getSpeechOutput();
  speech.setSilent(false);
  speech.setRate(1);
  spoken = [];
  unsubscribe = speech.subscribe((e) => {
    if (e.type === 'texto') spoken.push(e.texto);
  });
});

afterEach(() => {
  unsubscribe();
  cleanup();
  restoreSpeechPace();
  resetOperatorAcks();
  resetRealtime();
  realtime.restore();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

// ── P08: ayuda contextual (HU-14, CU-06, Flujo 4) ──────────────────────────

describe('P08 – Ayuda contextual (HU-14)', () => {
  it('"?" en P02 lee 3 ejemplos de P02, se identifica como IA y muestra 6 tarjetas (c. 1 y 2)', async () => {
    backend();
    await openMain();
    fireEvent.click(screen.getByRole('button', { name: /Ayuda/ }));
    await screen.findByRole('heading', { name: 'Ayuda' });

    expect(spoken.at(-1)).toBe(`${HELP_AI_DISCLOSURE} ${helpSpeech('P02')}`);
    expect(spoken.at(-1)).toContain('"reporto derrame en zona 3"');
    const examples = within(screen.getByTestId('help-examples')).getAllByRole('listitem');
    expect(examples.map((li) => li.textContent)).toEqual([
      '“Reporto derrame en zona 3”',
      '“Emergencia”',
      '“Qué pasó con mi reporte”',
    ]);
    expect(screen.getByText(HELP_AI_DISCLOSURE)).toBeTruthy();

    const cards = within(screen.getByRole('list', { name: 'Tarjetas de riesgo' })).getAllByRole(
      'button',
    );
    expect(cards.map((c) => c.textContent)).toEqual([
      'Derrame',
      'Fuego',
      'Derrumbe',
      'Eléctrico',
      'Acto inseguro',
      'Hablar',
    ]);
    // Cada tarjeta lleva ícono (decorativo) y texto.
    for (const card of cards) expect(card.querySelector('svg[aria-hidden="true"]')).toBeTruthy();

    // Tarjetas ≥ 76 px con separación ≥ 32 px (RNF-01).
    const css = readFileSync(resolve(__dirname, '../P08help.css'), 'utf8');
    expect(cssBlock(css, '.sm-p08__card')).toContain('min-height: var(--touch-min)');
    expect(cssBlock(css, '.sm-p08__cards')).toContain('gap: var(--touch-gap)');
    expect(cssBlock(css, '.sm-p08__cards')).toContain('grid-template-columns: repeat(2');
  });

  it('desde P04 lee los 3 ejemplos de P04 (contexto por query)', async () => {
    backend();
    renderAt('/operario/ayuda?desde=P04');
    await screen.findByRole('heading', { name: 'Ayuda' });
    expect(spoken.at(-1)).toBe(`${HELP_AI_DISCLOSURE} ${helpSpeech('P04')}`);
    expect(screen.getByTestId('help-examples').textContent).toContain('Corregir, la zona es 4');
  });

  it('decir "ayuda" en P02 abre P08 y lee los ejemplos', async () => {
    backend();
    await openMain();
    await say('ayuda');
    await screen.findByRole('heading', { name: 'Ayuda' });
    expect(spoken.at(-1)).toContain(helpSpeech('P02'));
  });

  it('Flujo 4: la tarjeta "Derrumbe" inicia el reporte, pide la zona (P04b) y pasa a P04 en rojo', async () => {
    const net = backend({ 'POST /api/reports/draft': () => ({ body: DERRUMBE_DRAFT }) });
    await openMain();
    fireEvent.click(screen.getByRole('button', { name: /Ayuda/ }));
    await screen.findByRole('heading', { name: 'Ayuda' });

    fireEvent.click(screen.getByRole('button', { name: 'Derrumbe' }));
    await screen.findByRole('heading', { name: '¿En qué zona?' });
    const draft = calls(net.calls, '/api/reports/draft');
    expect(draft).toHaveLength(1);
    expect(draft[0]!.body).toMatchObject({ texto: 'Reporto un derrumbe', zonaActual: 'z3' });

    fireEvent.click(screen.getByRole('button', { name: /Zona 3/ }));
    await screen.findByRole('heading', { name: 'Resultado del reporte' });
    expect(calls(net.calls, '/api/reports/r1', 'PATCH')[0]!.body).toEqual({ zonaId: 'z3' });
    expect(document.querySelector('[data-screen="P04"]')!.getAttribute('data-severity')).toBe(
      'rojo',
    );
  });

  it('"Hablar" vuelve al botón de voz de P02', async () => {
    backend();
    await openMain();
    fireEvent.click(screen.getByRole('button', { name: /Ayuda/ }));
    await screen.findByRole('heading', { name: 'Ayuda' });
    fireEvent.click(screen.getByRole('button', { name: 'Hablar' }));
    await screen.findByRole('heading', { name: 'Reportar un riesgo' });
    expect(spoken.at(-1)).toBe('Mantén el botón y cuéntame el riesgo.');
  });
});

describe('frustración y derivación a una persona (HU-14 c. 3 y 4, RF-19)', () => {
  it('2 fallos en P02 abren la ayuda; un 3.º ofrece avisar al supervisor y "sí" llama a /rooms/me/help', async () => {
    const net = backend();
    await openMain();

    await say('sí'); // sin reporte en curso: no se entiende
    expect(screen.queryByRole('heading', { name: 'Ayuda' })).toBeNull();
    await say('corregir la zona es 4');
    await screen.findByRole('heading', { name: 'Ayuda' });
    const opened = spoken.at(-1)!;
    expect(oneOf('noEntendioOtraVez').some((p) => opened.startsWith(p))).toBe(true);
    expect(opened).toContain(helpSpeech('P02'));

    await say('sí'); // vuelve a fallar después de la ayuda
    const offer = screen.getByRole('group', { name: '¿Quieres que avise a tu supervisor?' });
    expect(spoken.at(-1)).toBe('¿Quieres que avise a tu supervisor?');
    expect(calls(net.calls, '/api/rooms/me/help')).toHaveLength(0);
    expect(within(offer).getByRole('button', { name: /Sí, avísale/ })).toBeTruthy();

    await say('sí');
    await waitFor(() => expect(calls(net.calls, '/api/rooms/me/help')).toHaveLength(1));
    const done = await screen.findByTestId('help-result');
    expect(oneOf('derivacionHecha', { supervisor: 'Rosa Huamán' })).toContain(done.textContent);
    expect(spoken.at(-1)).toBe(done.textContent);
    expect(feedback.vibrate).toHaveBeenCalledWith('doble');
  });

  it('no oír nada 2 veces también abre la ayuda; el botón "Sí, avísale" envía el aviso', async () => {
    const net = backend();
    await openMain();
    await say('');
    await say('');
    await screen.findByRole('heading', { name: 'Ayuda' });
    await say('cancelar');
    fireEvent.click(await screen.findByRole('button', { name: /Sí, avísale/ }));
    await waitFor(() => expect(calls(net.calls, '/api/rooms/me/help')).toHaveLength(1));
    expect(calls(net.calls, '/api/rooms/me/help')[0]!.body).toEqual({
      mensaje: 'Pide apoyo para usar la app.',
    });
  });

  it('la frustración ("no me entiendes") ofrece al supervisor de inmediato; "no" lo descarta', async () => {
    const net = backend();
    await openMain();
    await say('No me entiendes nada');
    await screen.findByRole('group', { name: '¿Quieres que avise a tu supervisor?' });
    expect(calls(net.calls, '/api/reports/draft')).toHaveLength(0);
    await say('no');
    expect(screen.queryByRole('group', { name: '¿Quieres que avise a tu supervisor?' })).toBeNull();
    expect(oneOf('derivacionRechazada')).toContain(spoken.at(-1));
    expect(calls(net.calls, '/api/rooms/me/help')).toHaveLength(0);
  });

  it('en P04, 2 comandos no entendidos abren P08 con los ejemplos de P04', async () => {
    backend();
    await openMain();
    await say('Reporto derrame de aceite cerca del chute, zona 4');
    await screen.findByRole('heading', { name: 'Resultado del reporte' });
    await say('bla bla bla');
    expect(screen.getByRole('heading', { name: 'Resultado del reporte' })).toBeTruthy();
    await say('patata');
    await screen.findByRole('heading', { name: 'Ayuda' });
    expect(spoken.at(-1)).toContain(helpSpeech('P04'));
    // Con un reporte en curso, "Volver" regresa a P04.
    fireEvent.click(screen.getByRole('button', { name: /Volver/ }));
    await screen.findByRole('heading', { name: 'Resultado del reporte' });
  });

  it('un comando entendido reinicia la cuenta de fallos', async () => {
    backend();
    await openMain();
    await say('sí');
    await say('habla más lento');
    await say('sí');
    expect(screen.queryByRole('heading', { name: 'Ayuda' })).toBeNull();
  });
});

// ── Reconocimiento (HU-13, HU-18) ──────────────────────────────────────────

describe('reconocimiento del operario (HU-13, HU-18)', () => {
  it('P05 anima la insignia nueva con vibración doble y la anuncia (HU-13 c. 2)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    backend({ 'POST /api/reports/r1/confirm': () => ({ body: makeConfirm(['Ojo de halcón']) }) });
    await openMain();
    await say('Reporto derrame de aceite cerca del chute, zona 4');
    await screen.findByRole('heading', { name: 'Resultado del reporte' });
    feedback.vibrate.mockClear();
    await say('sí');
    await screen.findByRole('heading', { name: 'Enviado' });

    const badge = screen.getByTestId('insignia-nueva');
    expect(badge.textContent).toContain('Nueva insignia');
    expect(badge.textContent).toContain('Ojo de halcón');
    expect(badge.querySelector('svg')).toBeTruthy();
    const doubles = () =>
      (feedback.vibrate.mock.calls as unknown as string[][]).filter(([p]) => p === 'doble').length;
    expect(doubles()).toBe(1); // la del envío

    await act(async () => {
      await vi.advanceTimersByTimeAsync(BADGE_REVEAL_DELAY_MS);
    });
    expect(doubles()).toBe(2); // la de la insignia
    expect(oneOf('insigniaNueva', { insignia: 'Ojo de halcón' })).toContain(spoken.at(-1));

    // Sobria: animación corta, sin rebotes y sin movimiento si el usuario lo pide.
    const css = readFileSync(resolve(__dirname, '../recognition.css'), 'utf8');
    expect(cssBlock(css, '.sm-badge-new')).toContain('animation: sm-badge-in 0.45s');
    expect(css).not.toMatch(/bounce|confetti|cubic-bezier/);
    expect(css).toContain('@media (prefers-reduced-motion: reduce)');

    // El evento de la misma insignia no se repite.
    const count = spoken.length;
    act(() =>
      realtime.socket.serverEmit('recognition:new', {
        recognition: recognition({
          id: 'ins-1',
          tipo: 'insignia',
          mensaje: 'Nueva insignia: Ojo de halcón. 5 reportes en una semana.',
        }),
      }),
    );
    expect(spoken.length).toBe(count);
  });

  it('IT0: la insignia que llega por socket antes del confirm no se repite en un aviso de P05', async () => {
    // El servidor emite `recognition:new` mientras responde el `confirm` (antes de que P05 exista).
    backend({
      'POST /api/reports/r1/confirm': () => {
        realtime.socket.serverEmit('recognition:new', {
          recognition: recognition({
            id: 'ins-guardian',
            tipo: 'insignia',
            mensaje: 'Nueva insignia: Guardián de la zona 4. Tres riesgos cerrados ahí.',
          }),
        });
        realtime.socket.serverEmit('recognition:new', {
          recognition: recognition({
            id: 'ins-otra',
            tipo: 'insignia',
            mensaje: 'Nueva insignia: Constancia. Una semana reportando.',
          }),
        });
        return { body: makeConfirm(['Primer aviso', 'Guardián de la zona 4']) };
      },
    });
    await openMain();
    await say('Reporto derrame de aceite cerca del chute, zona 4');
    await screen.findByRole('heading', { name: 'Resultado del reporte' });
    await say('sí');
    await screen.findByRole('heading', { name: 'Enviado' });

    expect(screen.getAllByTestId('insignia-nueva')).toHaveLength(2);
    // La insignia que P05 ya muestra no se anuncia otra vez; la que P05 no muestra, sí.
    expect(spoken.some((s) => s.includes('Guardián de la zona 4. Tres riesgos'))).toBe(false);
    const toast = screen.getByTestId('reconocimiento');
    expect(toast.textContent).toContain('Constancia');
    expect(toast.textContent).not.toContain('Guardián');
    expect(spoken).toContain('Nueva insignia: Constancia. Una semana reportando.');
  });

  it('IT0: el aviso va abajo, sobre la zona segura, y la página reserva su espacio', () => {
    const css = readFileSync(resolve(__dirname, '../recognition.css'), 'utf8');
    const block = cssBlock(css, '.sm-recognition-toast');
    expect(block).toContain(
      'inset: auto var(--space-4) max(var(--space-4), env(safe-area-inset-bottom))',
    );
    expect(css).toContain('body:has(.sm-recognition-toast)');
  });

  it('sin insignias nuevas no hay animación', async () => {
    backend();
    await openMain();
    await say('Reporto derrame de aceite cerca del chute, zona 4');
    await screen.findByRole('heading', { name: 'Resultado del reporte' });
    await say('sí');
    await screen.findByRole('heading', { name: 'Enviado' });
    expect(screen.queryByTestId('insignia-nueva')).toBeNull();
  });

  it('recognition:new se muestra, se dice y vibra doble, una sola vez (HU-18 c. 1, CU-08)', async () => {
    backend();
    await openMain();
    expect(realtime.socket.token).toBe('token-operario');
    feedback.vibrate.mockClear();
    const mensaje = 'Rosa reconoció tu reporte. ¡Gracias por cuidar a tu equipo!';
    const payload = { recognition: recognition({ id: 'rc9', mensaje }) };

    act(() => realtime.socket.serverEmit('recognition:new', payload));
    expect(screen.getByTestId('reconocimiento').textContent).toContain(mensaje);
    expect(spoken.at(-1)).toBe(mensaje);
    expect(feedback.vibrate).toHaveBeenCalledWith('doble');

    act(() => realtime.socket.serverEmit('recognition:new', payload));
    expect(spoken.filter((s) => s === mensaje)).toHaveLength(1);

    // Sin mensaje del servidor: "{Supervisor} reconoció tu reporte" del catálogo.
    act(() =>
      realtime.socket.serverEmit('recognition:new', {
        recognition: recognition({ id: 'rc10', mensaje: null }),
      }),
    );
    expect(spoken.at(-1)).toMatch(/^Rosa Huamán (reconoció|destacó) tu reporte/);
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar aviso' }));
    expect(screen.queryByTestId('reconocimiento')).toBeNull();
  });

  it('se recibe también en P04 (la conexión sigue abierta en todas las pantallas del operario)', async () => {
    backend();
    await openMain();
    await say('Reporto derrame de aceite cerca del chute, zona 4');
    await screen.findByRole('heading', { name: 'Resultado del reporte' });
    act(() =>
      realtime.socket.serverEmit('recognition:new', {
        recognition: recognition({ id: 'rc11', mensaje: 'Rosa reconoció tu reporte.' }),
      }),
    );
    expect(screen.getByTestId('reconocimiento').textContent).toContain('Rosa reconoció');
  });
});

function recognition(overrides: Partial<Recognition> = {}): Recognition {
  return {
    id: 'rc1',
    userId: 'u-operario',
    tipo: 'supervisor',
    deUserId: 'u-supervisor',
    mensaje: null,
    en: '2026-11-26T10:00:00.000Z',
    ...overrides,
  };
}

// ── P09 (HU-11 c. 4, HU-12, HU-13) ─────────────────────────────────────────

describe('P09 – lo aprendido, insignias y emociones', () => {
  it('"Lo que aprendí de ti" lista los términos y borra uno (HU-11 c. 4)', async () => {
    const net = backend();
    renderAt('/perfil');
    const list = await screen.findByRole('list', { name: 'Lo que aprendí de ti' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(2);
    expect(within(list).getByText('chut')).toBeTruthy();
    expect(within(list).getByText(/→ chute/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Borrar "chut"' }));
    await screen.findByText('Listo, olvidé "chut".');
    expect(calls(net.calls, '/api/me/vocab/v1', 'DELETE')).toHaveLength(1);
    expect(within(list).getAllByRole('listitem')).toHaveLength(1);
    expect(within(list).queryByText('chut')).toBeNull();
  });

  it('sin términos aprendidos lo explica sin lista', async () => {
    backend({ 'GET /api/me/vocab': () => ({ body: { terms: [] } }) });
    renderAt('/perfil');
    await screen.findByText(/Aún no he aprendido palabras tuyas/);
  });

  it('"Mis insignias" muestra racha, insignias con descripción y reconocimientos (HU-13, HU-18 c. 2)', async () => {
    backend();
    renderAt('/perfil');
    const list = await screen.findByRole('list', { name: 'Mis insignias' });
    expect(within(list).getByText('Ojo de halcón')).toBeTruthy();
    expect(within(list).getByText(/5 reportes en una semana/)).toBeTruthy();
    expect(screen.getByText('Esta semana: 5 reportes.')).toBeTruthy();
    expect(screen.getByText('1 reconocimiento de supervisión.')).toBeTruthy();
  });

  it('sin reportes ni insignias no hay culpa ni cero visible (HU-13 c. 4)', async () => {
    backend({
      'GET /api/me/recognitions': () => ({
        body: { racha: 0, insignias: [], reconocimientos: [] },
      }),
    });
    renderAt('/perfil');
    await screen.findByText('Tus insignias aparecerán aquí. Cada aviso suma.');
    expect(screen.queryByText(/Esta semana/)).toBeNull();
  });

  it('"Borrar mis emociones registradas" envía borrarEmociones (HU-12, RNF-09)', async () => {
    const net = backend();
    seedSession('operario');
    const profile = useSessionStore.getState().profile!;
    useSessionStore.getState().setProfile({
      ...profile,
      emociones: [{ emocion: 'estres', origen: 'declarada', en: new Date().toISOString() }],
    });
    renderApp({ routes: discoverFeatureRoutes(), width: WIDTH, path: '/perfil', seed: false });
    await screen.findByText('Hay 1 emoción registrada.');
    fireEvent.click(screen.getByRole('button', { name: 'Borrar mis emociones registradas' }));
    await screen.findByText('Listo, borré tus emociones registradas.');
    expect(calls(net.calls, '/api/me/profile', 'PATCH')[0]!.body).toEqual({
      borrarEmociones: true,
    });
    expect(screen.getByText('No hay emociones registradas.')).toBeTruthy();
  });
});

// ── Resumen del turno (HU-13 c. 3) ─────────────────────────────────────────

describe('cierre de sesión con resumen del turno (HU-13 c. 3 y 4)', () => {
  const summary = (overrides: Partial<ShiftSummaryResponse> = {}): ShiftSummaryResponse => ({
    mensaje: 'Hoy tus 2 reportes ayudaron a cerrar 1 riesgo.',
    desde: '2026-11-26T12:00:00.000Z',
    reportes: 2,
    cerrados: 1,
    reconocimientos: 0,
    racha: 2,
    ...overrides,
  });

  it('lee el resumen al cerrar sesión y lo muestra en P01', async () => {
    const net = backend({ 'GET /api/me/shift-summary': () => ({ body: summary() }) });
    renderAt('/perfil');
    await screen.findByRole('heading', { name: 'Mi perfil' });
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }));
    await screen.findByRole('heading', { name: 'Inicio de turno' });
    expect(calls(net.calls, '/api/me/shift-summary', 'GET')).toHaveLength(1);
    expect(spoken.at(-1)).toBe('Hoy tus 2 reportes ayudaron a cerrar 1 riesgo.');
    expect(screen.getByTestId('resumen-turno').textContent).toBe(
      'Hoy tus 2 reportes ayudaron a cerrar 1 riesgo.',
    );
    expect(useSessionStore.getState().token).toBeNull();
  });

  it('sin reportes en el turno no dice nada; sin red cierra igual', async () => {
    backend({
      'GET /api/me/shift-summary': () => ({
        body: summary({ reportes: 0, cerrados: 0, mensaje: 'Turno tranquilo.' }),
      }),
    });
    renderAt('/perfil');
    await screen.findByRole('heading', { name: 'Mi perfil' });
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }));
    await screen.findByRole('heading', { name: 'Inicio de turno' });
    expect(spoken).not.toContain('Turno tranquilo.');
    expect(screen.queryByTestId('resumen-turno')).toBeNull();

    cleanup();
    seedSession('operario');
    backend({ 'GET /api/me/shift-summary': () => ({ status: 503, body: {} }) });
    renderApp({ routes: discoverFeatureRoutes(), width: WIDTH, path: '/perfil', seed: false });
    await screen.findByRole('heading', { name: 'Mi perfil' });
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }));
    await screen.findByRole('heading', { name: 'Inicio de turno' });
  });
});

// ── Adaptación emocional (HU-12 c. 1 y 4) ──────────────────────────────────

describe('adaptación emocional en el cliente (HU-12)', () => {
  const stressed = makeDraft({
    triage: makeTriage({ emocionInferida: 'estres' }),
    mensaje: 'Primero ponte a salvo. Derrame en zona 4, severidad media. ¿Lo envío?',
  });

  it('con estrés y adaptarEmocion la voz baja 0.1× y luego vuelve; la frase no se duplica', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    backend({ 'POST /api/reports/draft': () => ({ body: stressed }) });
    await openMain();
    await say('Hay un derrame, tengo miedo, rápido');
    await screen.findByRole('heading', { name: 'Resultado del reporte' });
    expect(getSpeechOutput().rate).toBe(0.9);
    const said = spoken.filter((s) => s.includes('Primero ponte a salvo'));
    expect(said).toEqual([stressed.mensaje]);
    expect(said[0]!.match(/Primero ponte a salvo/g)).toHaveLength(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(EMOTION_PACING_MS);
    });
    expect(getSpeechOutput().rate).toBe(1);
  });

  it('con "adaptar a mi estado de ánimo" desactivado no cambia nada (c. 4)', async () => {
    backend({ 'POST /api/reports/draft': () => ({ body: stressed }) });
    seedSession('operario');
    useSessionStore
      .getState()
      .setProfile(makeProfile({ userId: 'u-operario', adaptarEmocion: false }));
    renderApp({ routes: discoverFeatureRoutes(), width: WIDTH, path: '/operario', seed: false });
    await screen.findByRole('heading', { name: 'Reportar un riesgo' });
    await say('Hay un derrame, tengo miedo');
    await screen.findByRole('heading', { name: 'Resultado del reporte' });
    expect(getSpeechOutput().rate).toBe(1);
    expect(useReportFlow.getState().draft?.triage.emocionInferida).toBe('estres');
  });
});
