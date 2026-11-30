import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  ConfirmResponse,
  DraftResponse,
  EmergencyResponse,
  Protocol,
  Report,
  ReportUpdatedPayload,
  ZonesResponse,
} from '@safemine/shared';
import { renderApp } from '../../../app/__tests__/renderApp';
import { discoverFeatureRoutes } from '../../../app/featureRoutes';
import type { TelemetryClient } from '../../../core/telemetry';
import { getSpeechOutput } from '../../../core/voice';
import type { SpeechInput, SpeechInputHandlers, SpeechResult } from '../../../core/voice';
import { resetEmergency, EMERGENCY_RETRY_MS } from '../emergency';
import {
  EMERGENCY_HOLD_MS,
  EMERGENCY_HOLD_RELEASED,
  EMERGENCY_OFFLINE,
  EMERGENCY_SELF_PROTECTION,
  FALSE_ALARM_DONE,
  UNDO_DONE,
  UNDO_NOTICE,
} from '../emergencyCopy';
import { resetMyReports } from '../myReports';
import { DISCARDED_MESSAGE } from '../reportCopy';
import { configureReportFlow, knownZones, resetReportFlow } from '../reportFlow';
import { resetSpokenText } from '../spokenText';
import { resetUndo } from '../undo';
import { resetOperatorAcks } from '../useOperatorAcks';
import { resetRealtime } from '../../../core/realtime';
import { installFakeRealtime } from '../../../core/realtime/testing';
import type { FakeRealtime } from '../../../core/realtime/testing';
import { resetZoneCatalog } from '../zoneCatalog';
import { mockFetch } from './helpers';
import type { MockReply, RecordedCall } from './helpers';

/**
 * Bandera verde de FE5: emergencia (P02 mantener 2 s, voz, P06), deshacer (P05), cancelar (P04),
 * Mis reportes (P07), acuses y catálogo de zonas. Celular de 360 px y temporizadores falsos.
 */

const WIDTH = 360;

// ── Dobles de prueba ───────────────────────────────────────────────────────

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
/** Tiempo real simulado de `core/realtime` (FE7 migró los acuses a la conexión compartida). */
let fake: FakeRealtime;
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

const PROTOCOL: Protocol = {
  id: 'p-her-01',
  codigo: 'P-HER-01',
  tipo: 'persona_herida',
  titulo: 'Persona herida',
  pasosInmediatos: ['Ponte a salvo.', 'No muevas al herido.', 'Espera a la brigada.'],
  detalle: '',
  activo: true,
};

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

const EMERGENCY_REPORT = makeReport({
  id: 'e1',
  zonaId: 'z3',
  tipo: 'persona_herida',
  severidadIA: 'rojo',
  emergencia: true,
  estado: 'ENVIADO',
  descripcion: 'Emergencia',
  transcripcion: '',
  creadoEn: '2026-11-26T11:00:00.000Z',
});

function makeDraft(): DraftResponse {
  return {
    report: makeReport(),
    triage: {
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
    },
    protocolo: null,
    mensaje: 'Derrame en zona 4, severidad media. ¿Lo envío?',
    confirmacion: 'explicita',
    provisional: false,
  };
}

function makeConfirm(): ConfirmResponse {
  return {
    report: makeReport({ estado: 'ENVIADO' }),
    reconocimiento: {
      mensaje: 'Enviado. Gracias por cuidar a tu equipo.',
      racha: 0,
      insigniasNuevas: [],
    },
    deshacerHasta: new Date(Date.now() + 10_000).toISOString(),
  };
}

const ZONES: ZonesResponse = {
  zonas: [
    { id: 'z3', nombre: 'Zona 3', areaId: 'a1' },
    { id: 'z4', nombre: 'Zona 4', areaId: 'a1' },
    { id: 'z5', nombre: 'Zona 5', areaId: 'a1' },
  ],
  turnos: [{ id: 't-dia', nombre: 'día', horaInicio: '07:00', horaFin: '19:00' }],
  supervisor: { id: 'u-supervisor', nombre: 'Rosa Huamán' },
};

const EMERGENCY: EmergencyResponse = {
  report: EMERGENCY_REPORT,
  protocolo: PROTOCOL,
  instrucciones: PROTOCOL.pasosInmediatos,
};

type Handler = (call: RecordedCall) => MockReply | Promise<MockReply> | undefined;

/** Backend simulado; `overrides` reemplaza la respuesta de una ruta (`MÉTODO url`). */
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
      case 'POST /api/reports/r1/confirm':
        return { body: makeConfirm() };
      case 'POST /api/reports/r1/cancel':
        return { body: { report: makeReport({ estado: 'ANULADO' }) } };
      case 'POST /api/reports/r1/undo':
        return { body: { report: makeReport({ estado: 'ANULADO' }) } };
      case 'POST /api/reports/emergency':
        return { body: EMERGENCY };
      case 'PATCH /api/reports/e1/emergency':
        return {
          body: {
            report: { ...EMERGENCY_REPORT, descripcion: (call.body as { texto: string }).texto },
          },
        };
      case 'POST /api/reports/e1/undo':
        return { body: { report: EMERGENCY_REPORT } };
      case 'GET /api/reports?mine=1':
        return { body: { reports: [] } };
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

function emergencyButton() {
  return screen.getByRole('button', { name: /Emergencia/ });
}

async function advance(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

function renderAt(path: string) {
  return renderApp({ routes: discoverFeatureRoutes(), width: WIDTH, path });
}

async function openMain() {
  const view = renderAt('/operario');
  await screen.findByRole('heading', { name: 'Reportar un riesgo' });
  return view;
}

function update(report: Report, deEstado: Report['estado'], aEstado: Report['estado']) {
  const payload: ReportUpdatedPayload = {
    report: { ...report, estado: aEstado },
    deEstado,
    aEstado,
    nota: null,
  };
  act(() => fake.socket.serverEmit('report:updated', payload));
}

beforeEach(() => {
  resetReportFlow();
  resetSpokenText();
  resetEmergency();
  resetMyReports();
  resetZoneCatalog();
  resetUndo();
  resetOperatorAcks();
  fake = installFakeRealtime();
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
  vi.useFakeTimers({ shouldAdvanceTime: true });
});

afterEach(() => {
  unsubscribe();
  cleanup();
  resetEmergency();
  resetOperatorAcks();
  resetRealtime();
  fake.restore();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

// ── Emergencia (HU-07) ─────────────────────────────────────────────────────

describe('P02 → P06: emergencia (HU-07)', () => {
  it('soltar antes de 2 s no envía nada; mantener 2 s envía sin confirmar y va a P06', async () => {
    const net = backend();
    await openMain();
    const button = emergencyButton();
    expect(button.getAttribute('data-slot')).toBe('emergencia');
    expect(button.className).toContain('sm-button');
    expect(button.querySelector('.sm-hold__ring')).toBeTruthy(); // anillo de progreso

    // Criterio 2: se suelta a los 1,5 s → nada.
    fireEvent.pointerDown(button, { button: 0, pointerId: 2 });
    await advance(1500);
    expect(Number(button.getAttribute('data-progress'))).toBeGreaterThan(50);
    fireEvent.pointerUp(button, { button: 0, pointerId: 2 });
    await advance(1500);
    expect(calls(net.calls, '/api/reports/emergency')).toHaveLength(0);
    expect(screen.getByText(EMERGENCY_HOLD_RELEASED)).toBeTruthy();
    expect(button.getAttribute('data-progress')).toBe('0');

    // Criterio 1: se mantiene 2 s → alerta roja sin confirmación.
    fireEvent.pointerDown(emergencyButton(), { button: 0, pointerId: 3 });
    await advance(EMERGENCY_HOLD_MS);
    await screen.findByRole('heading', { name: 'Ayuda en camino' });
    const sent = calls(net.calls, '/api/reports/emergency');
    expect(sent).toHaveLength(1);
    expect(sent[0]!.body).toEqual({ zonaActual: 'z3' });
    expect(calls(net.calls, '/api/reports/draft')).toHaveLength(0);

    // P06: octágono, vibración larga y autoprotección calmada con los pasos (criterio 5).
    expect(document.querySelector('[data-screen="P06"] .sm-status--peligro')).toBeTruthy();
    await waitFor(() => expect(feedback.vibrate).toHaveBeenCalledWith('larga'));
    expect(screen.getByText(EMERGENCY_SELF_PROTECTION)).toBeTruthy();
    expect(within(screen.getByTestId('instrucciones')).getAllByRole('listitem')).toHaveLength(3);
    expect(spoken).toContain(`${EMERGENCY_SELF_PROTECTION} ${PROTOCOL.pasosInmediatos.join(' ')}`);
    expect(screen.getByTestId('acuse').textContent).toContain('Esperando');
  });

  it('"emergencia" por voz en P02 envía sin confirmación, con lo que dijo', async () => {
    const net = backend();
    await openMain();
    await say('Emergencia, compañero atrapado en zona 3');
    await screen.findByRole('heading', { name: 'Ayuda en camino' });
    const sent = calls(net.calls, '/api/reports/emergency');
    expect(sent).toHaveLength(1);
    expect(sent[0]!.body).toEqual({
      texto: 'Emergencia, compañero atrapado en zona 3',
      zonaActual: 'z3',
    });
    expect(calls(net.calls, '/api/reports/draft')).toHaveLength(0);
  });

  it('"emergencia" por voz en P04 envía sin confirmación y cierra el borrador', async () => {
    const net = backend();
    await openMain();
    await say('Reporto derrame de aceite cerca del chute, zona 4');
    await screen.findByRole('heading', { name: 'Resultado del reporte' });
    await say('Emergencia');
    await screen.findByRole('heading', { name: 'Ayuda en camino' });
    expect(calls(net.calls, '/api/reports/emergency')).toHaveLength(1);
    expect(calls(net.calls, '/api/reports/r1/confirm')).toHaveLength(0);
  });

  it('P06 muestra el acuse cuando llega por el socket: "Rosa Huamán y la brigada…"', async () => {
    backend();
    await openMain();
    await say('Emergencia');
    await screen.findByRole('heading', { name: 'Ayuda en camino' });
    feedback.vibrate.mockClear();

    update(EMERGENCY_REPORT, 'ENVIADO', 'RECIBIDO');
    const ack = 'Rosa Huamán y la brigada recibieron la alerta.';
    expect(screen.getByTestId('acuse').textContent).toContain(ack);
    expect(spoken).toContain(ack);
    expect(feedback.vibrate).toHaveBeenCalledWith('doble');
    expect(screen.getByRole('button', { name: 'Volver al inicio' })).toBeTruthy();
  });

  it('P06 también recibe el acuse por polling si el socket no llega', async () => {
    let estado: Report['estado'] = 'ENVIADO';
    backend({
      'GET /api/reports?mine=1': () => ({ body: { reports: [{ ...EMERGENCY_REPORT, estado }] } }),
    });
    await openMain();
    await say('Emergencia');
    await screen.findByRole('heading', { name: 'Ayuda en camino' });
    estado = 'RECIBIDO';
    await advance(5000);
    await waitFor(() =>
      expect(screen.getByTestId('acuse').textContent).toContain('recibieron la alerta'),
    );
  });

  it('hablar después completa la descripción (PATCH emergency); "falsa alarma" llama a undo', async () => {
    const net = backend();
    await openMain();
    await say('Emergencia');
    await screen.findByRole('heading', { name: 'Ayuda en camino' });

    await say('Se cayó una roca sobre el pie de Pedro');
    await waitFor(() =>
      expect(calls(net.calls, '/api/reports/e1/emergency', 'PATCH')).toHaveLength(1),
    );
    expect(calls(net.calls, '/api/reports/e1/emergency', 'PATCH')[0]!.body).toEqual({
      texto: 'Se cayó una roca sobre el pie de Pedro',
    });

    // "Cancelar" por voz no anula una alerta roja: indica el botón.
    await say('Cancelar');
    expect(calls(net.calls, '/api/reports/e1/undo')).toHaveLength(0);

    // Falsa alarma con confirmación (HU-08, criterio 3).
    fireEvent.click(screen.getByRole('button', { name: /Fue falsa alarma/ }));
    expect(calls(net.calls, '/api/reports/e1/undo')).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Sí, fue falsa alarma' }));
    await waitFor(() => expect(calls(net.calls, '/api/reports/e1/undo')).toHaveLength(1));
    await waitFor(() => expect(screen.getByText(FALSE_ALARM_DONE)).toBeTruthy());
  });

  it('sin conexión: "Busca a tu supervisor o usa la radio" y reintenta solo', async () => {
    let online = false;
    const net = backend({
      'POST /api/reports/emergency': () => {
        if (!online) throw new TypeError('Failed to fetch');
        return undefined;
      },
    });
    await openMain();
    await say('Emergencia');
    await screen.findByRole('heading', { name: 'Sin señal' });
    expect(screen.getByRole('alert').textContent).toContain(EMERGENCY_OFFLINE);
    expect(spoken).toContain(EMERGENCY_OFFLINE);

    online = true;
    await advance(EMERGENCY_RETRY_MS);
    await screen.findByRole('heading', { name: 'Ayuda en camino' });
    expect(calls(net.calls, '/api/reports/emergency')).toHaveLength(2);
  });
});

// ── Deshacer y cancelar (HU-08, HU-06 criterio 5) ──────────────────────────

describe('P05 deshacer y P04 cancelar (HU-08)', () => {
  async function reachSent(overrides: Record<string, Handler> = {}) {
    const net = backend(overrides);
    await openMain();
    await say('Reporto derrame de aceite cerca del chute, zona 4');
    await screen.findByRole('heading', { name: 'Resultado del reporte' });
    await say('Sí');
    await screen.findByRole('heading', { name: 'Enviado' });
    return net;
  }

  it('"Deshacer" dentro de 10 s llama a undo y vuelve a P02 con "Reporte anulado"', async () => {
    const net = await reachSent();
    const undo = screen.getByRole('button', { name: /Deshacer \(\d+ s\)/ });
    expect((undo as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(undo);
    await screen.findByRole('heading', { name: 'Reportar un riesgo' });
    expect(calls(net.calls, '/api/reports/r1/undo')).toHaveLength(1);
    expect(screen.getByTestId('assistant-text').textContent).toBe(UNDO_NOTICE);
    expect(spoken).toContain(UNDO_DONE);
  });

  it('"cancelar" por voz en P05 también deshace', async () => {
    const net = await reachSent();
    await say('Cancelar');
    await screen.findByRole('heading', { name: 'Reportar un riesgo' });
    expect(calls(net.calls, '/api/reports/r1/undo')).toHaveLength(1);
  });

  it('pasado el plazo, el servidor responde 409 y se muestra su mensaje amable', async () => {
    const late =
      'Ya pasaron 10 segundos. Pídele a tu supervisor que lo anule; el reporte queda en tu historial.';
    const net = await reachSent({
      'POST /api/reports/r1/undo': () => ({
        status: 409,
        body: { error: 'fuera_de_plazo', mensaje: late },
      }),
    });
    await say('Cancelar');
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe(late));
    expect(calls(net.calls, '/api/reports/r1/undo')).toHaveLength(1);
    expect(spoken).toContain(late);
    expect(screen.getByRole('heading', { name: 'Enviado' })).toBeTruthy();
  });

  it('"Cancelar" en P04 anula el borrador en el servidor (POST /cancel) al vencer el deshacer', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const net = backend();
    await openMain();
    await say('Reporto derrame de aceite cerca del chute, zona 4');
    await screen.findByRole('heading', { name: 'Resultado del reporte' });
    fireEvent.click(screen.getByRole('button', { name: /Cancelar/ }));
    await screen.findByRole('heading', { name: 'Reportar un riesgo' });
    expect(spoken).toContain(DISCARDED_MESSAGE);
    // EVF.3: la anulación espera a que venza "Deshacer (10 s)".
    expect(calls(net.calls, '/api/reports/r1/cancel')).toHaveLength(0);
    await advance(10_000);
    await waitFor(() => expect(calls(net.calls, '/api/reports/r1/cancel')).toHaveLength(1));
  });
});

// ── Mis reportes y acuses (HU-09) ──────────────────────────────────────────

describe('P07 Mis reportes y acuses (HU-09)', () => {
  const MINE: Report[] = [
    makeReport({ id: 'r1', estado: 'RECIBIDO', creadoEn: '2026-11-26T10:00:00.000Z' }),
    makeReport({
      id: 'r2',
      tipo: 'epp_faltante',
      zonaId: 'z5',
      severidadIA: 'verde',
      estado: 'CERRADO',
      creadoEn: '2026-11-26T08:00:00.000Z',
    }),
    makeReport({ id: 'r3', estado: 'BORRADOR', creadoEn: '2026-11-26T12:00:00.000Z' }),
  ];

  it('entrar a /operario registra el catálogo de zonas (GET /api/zones)', async () => {
    const net = backend();
    await openMain();
    await waitFor(() => expect(calls(net.calls, '/api/zones', 'GET')).toHaveLength(1));
    await waitFor(() => expect(knownZones().map((z) => z.id)).toEqual(['z3', 'z4', 'z5']));
  });

  it('lista tarjetas con color, forma, tipo, zona, hora y estado (sin borradores)', async () => {
    backend({ 'GET /api/reports?mine=1': () => ({ body: { reports: MINE } }) });
    renderAt('/operario/reportes');
    await screen.findByRole('heading', { name: 'Mis reportes' });
    const cards = await screen.findAllByTestId('report-card');
    expect(cards).toHaveLength(2);
    const [first, second] = cards;
    expect(first!.querySelector('.sm-status--precaucion')).toBeTruthy(); // color + triángulo
    expect(first!.textContent).toContain('Derrame');
    expect(first!.textContent).toContain('Recibido');
    expect(first!.querySelector('time')?.getAttribute('dateTime')).toBe(MINE[0]!.creadoEn);
    await waitFor(() => expect(first!.textContent).toContain('Zona 4'));
    expect(second!.querySelector('.sm-status--controlado')).toBeTruthy();
    expect(second!.textContent).toContain('Falta de EPP');
    expect(second!.textContent).toContain('Zona 5');
    expect(second!.textContent).toContain('Cerrado');
  });

  it('"¿qué pasó con mi reporte?" en P02 abre P07 y lee el estado del último', async () => {
    backend({ 'GET /api/reports?mine=1': () => ({ body: { reports: MINE } }) });
    await openMain();
    await waitFor(() => expect(knownZones()).toHaveLength(3)); // supervisor cargado
    await say('¿Qué pasó con mi reporte?');
    await screen.findByRole('heading', { name: 'Mis reportes' });
    await waitFor(() => expect(spoken).toContain('Rosa Huamán recibió tu reporte de derrame.'));
    expect(screen.getByTestId('assistant-text').textContent).toBe(
      'Rosa Huamán recibió tu reporte de derrame.',
    );

    // Por voz dentro de P07 y con el botón, también.
    spoken.length = 0;
    fireEvent.click(screen.getByRole('button', { name: /Qué pasó con mi reporte/ }));
    await waitFor(() => expect(spoken).toContain('Rosa Huamán recibió tu reporte de derrame.'));
  });

  it('un acuse actualiza la tarjeta y se anuncia con vibración y voz', async () => {
    backend({
      'GET /api/reports?mine=1': () => ({
        body: { reports: [makeReport({ id: 'r1', estado: 'ENVIADO' })] },
      }),
    });
    renderAt('/operario/reportes');
    const [card] = await screen.findAllByTestId('report-card');
    expect(card!.textContent).toContain('Enviado');
    await waitFor(() => expect(calls(mockedCalls(), '/api/zones', 'GET')).toHaveLength(1));
    feedback.vibrate.mockClear();

    update(makeReport({ id: 'r1' }), 'ENVIADO', 'EN_ATENCION');
    expect(screen.getByTestId('report-card').getAttribute('data-state')).toBe('EN_ATENCION');
    expect(screen.getByTestId('report-card').textContent).toContain('En atención');
    expect(feedback.vibrate).toHaveBeenCalledWith('doble');
    await waitFor(() =>
      expect(spoken).toContain('Rosa Huamán asignó tu reporte de derrame. Ya están en eso.'),
    );

    // El mismo cambio por polling no se anuncia dos veces.
    const before = spoken.length;
    update(makeReport({ id: 'r1' }), 'ENVIADO', 'EN_ATENCION');
    expect(spoken.length).toBe(before);
  });
});

/** Llamadas registradas por el último `mockFetch` (vía el `fetch` global simulado). */
function mockedCalls(): RecordedCall[] {
  const fn = globalThis.fetch as unknown as {
    mock: { calls: Array<[RequestInfo | URL, RequestInit?]> };
  };
  return fn.mock.calls.map(([url, init]) => ({
    url: String(url),
    method: init?.method ?? 'GET',
    headers: {},
    body: undefined,
  }));
}
