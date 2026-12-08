import axe from 'axe-core';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  ConfirmResponse,
  DraftResponse,
  Protocol,
  Report,
  ReportPatchResponse,
  TriageResult,
} from '@safemine/shared';
import { renderApp } from '../../../app/__tests__/renderApp';
import { discoverFeatureRoutes } from '../../../app/featureRoutes';
import { BACKCHANNEL_VARIANTS } from '../../../content/microcopy/backchannel';
import type { TelemetryClient } from '../../../core/telemetry';
import { resetRealtime } from '../../../core/realtime';
import { installFakeRealtime } from '../../../core/realtime/testing';
import type { FakeRealtime } from '../../../core/realtime/testing';
import { useSessionStore } from '../../../core/store';
import { makeProfile } from '../../../core/store/testing';
import { getSpeechOutput, SpeechOutput, TOO_SHORT_MESSAGE } from '../../../core/voice';
import type { SpeechInput, SpeechInputHandlers, SpeechResult } from '../../../core/voice';
import { FakeSynth, FakeUtterance } from '../../../core/voice/__tests__/mocks';
import { resetEmergency } from '../emergency';
import { RESPONSE_TIMEOUT_MS } from '../P04Semaphore';
import {
  DISCARD_RESTORED_MESSAGE,
  DISCARDED_MESSAGE,
  LEFT_AS_DRAFT_MESSAGE,
  REPROMPT_MESSAGE,
  SLOWER_MESSAGE,
} from '../reportCopy';
import {
  configureReportFlow,
  DISCARD_UNDO_MS,
  IMPLICIT_MIN_VISIBLE_MS,
  resetReportFlow,
  useReportFlow,
} from '../reportFlow';
import { resetSpokenText } from '../spokenText';
import { mockFetch } from './helpers';
import type { RecordedCall } from './helpers';

const WIDTH = 360; // celular de gama baja (RNF-13)

// ── Dobles de prueba ───────────────────────────────────────────────────────

/** ASR simulado: el test decide qué "se dijo". */
class FakeInput implements SpeechInput {
  readonly kind = 'webspeech' as const;
  listening = false;
  handlers: SpeechInputHandlers | null = null;
  next = '';
  confianza: number | null = 0.95;
  start = vi.fn(async (handlers?: SpeechInputHandlers) => {
    this.listening = true;
    this.handlers = handlers ?? null;
  });
  stop = vi.fn(async (): Promise<SpeechResult> => {
    this.listening = false;
    return { texto: this.next, confianza: this.confianza, latenciaMs: 40, motor: 'webspeech' };
  });
  abort = vi.fn(() => {
    this.listening = false;
  });
}

let input: FakeInput;
/** Tiempo real simulado: P02 abre la conexión compartida de los acuses (FE7). */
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

const PROTOCOL: Protocol = {
  id: 'p-der-01',
  codigo: 'P-DER-01',
  tipo: 'derrame',
  titulo: 'Derrame de hidrocarburos',
  pasosInmediatos: [
    'Señaliza el área.',
    'Avisa a limpieza.',
    'Aléjate de fuentes de calor.',
    'Coloca material absorbente.',
  ],
  detalle: 'Usa guantes de nitrilo.',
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
    protocoloId: 'p-der-01',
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

const AMBER_MESSAGE =
  'Derrame en zona 4, severidad media. Según el protocolo P-DER-01: Señaliza el área. Avisa a limpieza. ¿Lo envío?';

function makeDraft(overrides: Partial<DraftResponse> = {}): DraftResponse {
  return {
    report: makeReport(),
    triage: makeTriage(),
    protocolo: PROTOCOL,
    mensaje: AMBER_MESSAGE,
    confirmacion: 'explicita',
    provisional: false,
    ...overrides,
  };
}

function makeConfirm(report: Report = makeReport()): ConfirmResponse {
  return {
    report: { ...report, estado: 'ENVIADO' },
    reconocimiento: {
      mensaje: 'Enviado. Gracias por cuidar a tu equipo.',
      racha: 0,
      insigniasNuevas: [],
    },
    deshacerHasta: new Date(Date.now() + 10_000).toISOString(),
  };
}

interface Backend {
  draft?: DraftResponse | (() => Promise<{ body: DraftResponse }>);
  patch?: (body: Record<string, unknown>) => ReportPatchResponse;
  confirm?: ConfirmResponse;
}

function backend(options: Backend = {}) {
  return mockFetch(async (call: RecordedCall) => {
    if (call.url === '/api/reports/draft') {
      const draft = options.draft ?? makeDraft();
      return typeof draft === 'function' ? draft() : { body: draft };
    }
    if (call.url === '/api/reports/r1' && call.method === 'PATCH') {
      const body = call.body as Record<string, unknown>;
      const reply = options.patch?.(body) ?? {
        report: makeReport({ zonaId: String(body.zonaId ?? 'z4') }),
        mensaje: 'Listo, corregí la zona. Derrame en zona 3, severidad media. ¿Lo envío?',
        confirmacion: 'explicita' as const,
      };
      return { body: reply };
    }
    if (call.url === '/api/reports/r1/confirm') return { body: options.confirm ?? makeConfirm() };
    if (call.url === '/api/me/profile') {
      const state = useSessionStore.getState();
      return {
        body: {
          user: state.user,
          profile: { ...state.profile, ...(call.body as object) },
        },
      };
    }
    return { status: 404, body: { error: 'no_encontrado', mensaje: 'No encontrado' } };
  });
}

// ── Utilidades ─────────────────────────────────────────────────────────────

function stopButton() {
  return screen.getByRole('button', { name: 'Toca para terminar' });
}

function talkButton() {
  return screen.getByRole('button', { name: 'Toca para hablar' });
}

/** Toca el botón, "habla" y lo toca de nuevo tras `holdMs`. */
async function say(text: string, { holdMs = 1500, confianza = 0.95 } = {}) {
  input.next = text;
  input.confianza = confianza;
  const button = talkButton();
  fireEvent.click(button);
  await act(async () => {
    input.handlers?.onPartial?.(text);
  });
  clock += holdMs;
  await act(async () => {
    fireEvent.click(button);
  });
}

function calls(list: RecordedCall[], url: string, method = 'POST') {
  return list.filter((c) => c.url === url && c.method === method);
}

function renderOperario() {
  return renderApp({ routes: discoverFeatureRoutes(), width: WIDTH, path: '/operario' });
}

async function reachSemaphore(options: Backend = {}) {
  const net = backend(options);
  renderOperario();
  await screen.findByRole('heading', { name: 'Reportar un riesgo' });
  await say('Reporto derrame de aceite cerca del chute, zona 4');
  await screen.findByRole('heading', { name: 'Resultado del reporte' });
  return net;
}

beforeEach(() => {
  resetReportFlow();
  resetSpokenText();
  realtime = installFakeRealtime();
  input = new FakeInput();
  clock = 0;
  feedback.vibrate.mockClear();
  feedback.beep.mockClear();
  vi.mocked(telemetry.trackLatency).mockClear();
  vi.mocked(telemetry.trackBargeIn).mockClear();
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
  resetReportFlow();
  resetEmergency();
  resetRealtime();
  realtime.restore();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

// ── Tests ──────────────────────────────────────────────────────────────────

describe('P02 – Toca para hablar (HU-02)', () => {
  it('sin el permiso de voz, tocar el botón no abre el micrófono y explica qué hacer', async () => {
    backend();
    renderOperario();
    await screen.findByRole('button', { name: 'Toca para hablar' });
    act(() =>
      useSessionStore.setState({
        profile: makeProfile({
          consentimientos: { voz: false, emociones: false, vocabulario: false },
        }),
      }),
    );
    fireEvent.click(talkButton());
    expect(input.start).not.toHaveBeenCalled();
    expect(spoken.join(' ')).toContain('El permiso de voz está apagado');
  });

  it('botón ≥ 50 % de la pantalla, objetivos táctiles, zona, turno, red, saludo y huecos', async () => {
    backend();
    renderOperario();
    const button = await screen.findByRole('button', { name: 'Toca para hablar' });
    expect(button.className).toContain('sm-talk--hero');
    expect(button.style.minHeight).toBe('50vh');

    const css = readFileSync(resolve(__dirname, '../report.css'), 'utf8');
    const tokens = readFileSync(resolve(__dirname, '../../../design-system/tokens.css'), 'utf8');
    expect(css).toMatch(/\.sm-talk \{[^}]*min-height: var\(--touch-min\)/);
    expect(css).toMatch(/\.sm-p02__aux \{[^}]*gap: var\(--touch-gap\)/);
    expect(css).toMatch(/\.sm-p04__actions,\s*\.sm-p04b__options \{[^}]*gap: var\(--touch-gap\)/);
    expect(tokens).toContain('--touch-min: 76px');
    expect(tokens).toContain('--touch-gap: 32px');

    // Cabecera del MobileShell: zona, turno y red.
    expect(screen.getByText('Zona 3')).toBeTruthy();
    expect(screen.getByText('día')).toBeTruthy();
    expect(screen.getByText('En línea')).toBeTruthy();
    expect(screen.getByText('Micrófono apagado')).toBeTruthy();
    // Saludo como texto (informe §10.3, Flujo 1 paso 1).
    expect(screen.getByTestId('assistant-text').textContent).toBe('Hola Juan, turno día, zona 3.');

    // Huecos de FE7 y FE5, con clase táctil.
    const help = screen.getByRole('button', { name: /Ayuda/ });
    const emergency = screen.getByRole('button', { name: /Emergencia/ });
    expect(help.getAttribute('data-slot')).toBe('ayuda');
    expect(emergency.getAttribute('data-slot')).toBe('emergencia');
    expect(help.className).toContain('sm-button');
    expect(emergency.className).toContain('sm-button');
  });

  it('muestra el saludo que P01 dijo antes de navegar', async () => {
    backend();
    getSpeechOutput().speak('Hola Juan, turno día, zona 3.');
    renderOperario();
    expect((await screen.findByTestId('assistant-text')).textContent).toBe(
      'Hola Juan, turno día, zona 3.',
    );
  });

  it('suelto antes de 1 s: no crea reporte y avisa (HU-02, criterio 4)', async () => {
    const net = backend();
    renderOperario();
    await screen.findByRole('heading', { name: 'Reportar un riesgo' });
    await say('derrame', { holdMs: 400 });
    expect(spoken).toContain(TOO_SHORT_MESSAGE);
    expect(calls(net.calls, '/api/reports/draft')).toHaveLength(0);
    expect(screen.getByTestId('assistant-text').textContent).toBe(TOO_SHORT_MESSAGE);
  });
});

describe('Flujo 1 completo (informe §10.3)', () => {
  it('habla, P03 con backchannel, P04 ámbar explícita, corrige la zona, "sí" y P05', async () => {
    let resolveDraft: (value: { body: DraftResponse }) => void = () => undefined;
    const net = backend({
      draft: () => new Promise((r) => (resolveDraft = r)),
    });
    renderOperario();
    await screen.findByRole('heading', { name: 'Reportar un riesgo' });

    // Paso 2: presiona → vibración corta, "Escuchando…", borde pulsante y micrófono activo.
    input.next = 'Reporto derrame de aceite cerca del chute, zona 4';
    fireEvent.click(talkButton());
    expect(feedback.vibrate).toHaveBeenCalledWith('corta');
    expect(screen.getAllByText('Escuchando…').length).toBeGreaterThan(0);
    expect(screen.getByText('Micrófono activo')).toBeTruthy();
    expect(document.querySelector('[data-screen="P02"]')?.className).toContain('sm-p02--listening');

    // Paso 3: transcripción en vivo (HU-02, criterio 2).
    await act(async () => input.handlers?.onPartial?.('Reporto derrame de aceite'));
    expect(screen.getByLabelText('Transcripción').textContent).toBe('Reporto derrame de aceite');

    // Paso 4: suelta → backchannel local antes de la respuesta y "Procesando…".
    clock += 2000;
    await act(async () => fireEvent.click(stopButton()));
    expect(spoken.some((t) => (BACKCHANNEL_VARIANTS as readonly string[]).includes(t))).toBe(true);
    await waitFor(() => expect(calls(net.calls, '/api/reports/draft')).toHaveLength(1));
    expect(screen.getAllByText('Procesando…').length).toBeGreaterThan(0);
    expect(document.querySelector('[data-screen="P03"]')).toBeTruthy();
    expect(calls(net.calls, '/api/reports/draft')[0]!.body).toEqual({
      texto: 'Reporto derrame de aceite cerca del chute, zona 4',
      clientId: 'client-1',
      zonaActual: 'z3',
    });

    // Paso 5: P04 ámbar, triángulo "!" PRECAUCIÓN, protocolo citado y pregunta.
    clock += 1800;
    await act(async () => resolveDraft({ body: makeDraft() }));
    await screen.findByRole('heading', { name: 'Resultado del reporte' });
    const p04 = document.querySelector('[data-screen="P04"]')!;
    expect(p04.getAttribute('data-severity')).toBe('ambar');
    expect(p04.className).toContain('sm-p04--precaucion');
    const shape = screen.getByRole('img', { name: /precaución \(triángulo/ });
    expect(shape.getAttribute('data-shape')).toBe('triangle');
    expect(within(shape).getByText('PRECAUCIÓN')).toBeTruthy();
    expect(screen.getByText('Sugerido por IA')).toBeTruthy();
    expect(screen.queryByText('Clasificación provisional')).toBeNull();
    expect(screen.getByText('Derrame en zona 4, cerca del chute')).toBeTruthy();
    const protocol = screen.getByTestId('protocolo');
    expect(within(protocol).getByText('Según el protocolo P-DER-01:')).toBeTruthy();
    expect(within(protocol).getAllByRole('listitem')).toHaveLength(3); // ≤ 3 pasos (HU-05)
    for (const name of [/Enviar/, /Corregir/, /Cancelar/]) {
      expect(screen.getByRole('button', { name })).toBeTruthy();
    }
    // Resumen leído y mostrado como texto (HU-06, criterio 1); no se envía solo.
    expect(spoken).toContain(AMBER_MESSAGE);
    expect(screen.getByTestId('assistant-text').textContent).toBe(AMBER_MESSAGE);
    expect(calls(net.calls, '/api/reports/r1/confirm')).toHaveLength(0);
    expect(telemetry.trackLatency).toHaveBeenCalledWith('llm', 1800, {
      reportId: 'r1',
      turno: 1,
      confianza: 0.85,
    });

    // Paso 6: "Corregir, la zona es 3" → PATCH solo de la zona, resaltada, y nueva pregunta.
    await say('Corregir, la zona es 3');
    await waitFor(() => expect(calls(net.calls, '/api/reports/r1', 'PATCH')).toHaveLength(1));
    expect(calls(net.calls, '/api/reports/r1', 'PATCH')[0]!.body).toEqual({ zonaId: 'z3' });
    await waitFor(() => expect(spoken).toContain('Listo, zona 3. ¿Lo envío?'));
    const zoneField = document.querySelector('[data-field="zona"]')!;
    expect(zoneField.className).toContain('sm-p04__field--changed');
    expect(zoneField.textContent).toContain('Zona 3');
    expect(zoneField.textContent).toContain('corregido');
    expect(calls(net.calls, '/api/reports/r1/confirm')).toHaveLength(0);

    // Paso 7: "Sí" → envío, doble vibración, check y "Deshacer (10 s)".
    await say('Sí');
    await screen.findByRole('heading', { name: 'Enviado' });
    expect(calls(net.calls, '/api/reports/r1/confirm')).toHaveLength(1);
    expect(feedback.vibrate).toHaveBeenCalledWith('doble');
    expect(screen.getByText('Enviado. Gracias por cuidar a tu equipo.')).toBeTruthy();
    expect(spoken).toContain('Enviado. Gracias por cuidar a tu equipo.');
    const undo = screen.getByRole('button', { name: /Deshacer \(\d+ s\)/ });
    expect(undo.getAttribute('data-slot')).toBe('deshacer');
    // Telemetría del diálogo: 3 turnos (reporte, corrección, "sí").
    expect(telemetry.trackLatency).toHaveBeenCalledWith(
      'logica',
      expect.any(Number),
      expect.objectContaining({ reportId: 'r1', turno: 3 }),
    );
  });
});

describe('Confirmación según el riesgo (guía de voz §4)', () => {
  it('verde con confianza alta: confirmación implícita, se envía solo tras ≥ 3 s en P04 (EVF.1)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const report = makeReport({
      severidadIA: 'verde',
      confianza: 0.92,
      tipo: 'condicion_insegura',
    });
    const net = backend({
      draft: makeDraft({
        report,
        triage: makeTriage({ severidad: 'verde', confianza: 0.92, tipo: 'condicion_insegura' }),
        protocolo: null,
        mensaje: 'Condición insegura en zona 4, severidad baja. Listo, lo envío.',
        confirmacion: 'implicita',
      }),
      confirm: makeConfirm(report),
    });
    renderOperario();
    await screen.findByRole('heading', { name: 'Reportar un riesgo' });
    await say('Hay una baranda floja en la zona 4');
    await screen.findByRole('heading', { name: 'Resultado del reporte' });
    expect(calls(net.calls, '/api/reports/r1/confirm')).toHaveLength(0);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(IMPLICIT_MIN_VISIBLE_MS);
    });
    await screen.findByRole('heading', { name: 'Enviado' });
    expect(calls(net.calls, '/api/reports/r1/confirm')).toHaveLength(1);
    expect(spoken).toContain('Condición insegura en zona 4, severidad baja. Listo, lo envío.');
    expect(feedback.vibrate).toHaveBeenCalledWith('doble');
    expect(screen.getByRole('button', { name: /Deshacer \(\d+ s\)/ })).toBeTruthy();
  });

  it('emergencia del triage (confirmación "ninguna"): se envía sin preguntar y abre P06 (EVF.2)', async () => {
    const report = makeReport({ severidadIA: 'rojo', emergencia: true, tipo: 'persona_herida' });
    const net = backend({
      draft: makeDraft({
        report,
        triage: makeTriage({ severidad: 'rojo', esEmergencia: true, tipo: 'persona_herida' }),
        confirmacion: 'ninguna',
        mensaje: 'Persona herida en zona 4, severidad alta. Envío la alerta ahora.',
      }),
      confirm: makeConfirm(report),
    });
    renderOperario();
    await screen.findByRole('heading', { name: 'Reportar un riesgo' });
    await say('Un compañero se cayó y está herido en la zona 4');
    // Directo a P06 (informe §10.2, P03 → P06): instrucciones, acuse y "Fue falsa alarma".
    await screen.findByRole('heading', { name: 'Ayuda en camino' });
    expect(document.querySelector('[data-screen="P06"]')).toBeTruthy();
    expect(document.querySelector('[data-screen="P05"]')).toBeNull();
    expect(within(screen.getByTestId('instrucciones')).getAllByRole('listitem')).toHaveLength(3);
    expect(screen.getByTestId('acuse').textContent).toContain('Esperando que la reciban');
    expect(screen.getByRole('button', { name: /Fue falsa alarma/ })).toBeTruthy();
    // Un solo envío: P06 adopta el reporte confirmado, sin `POST /emergency`.
    expect(calls(net.calls, '/api/reports/r1/confirm')).toHaveLength(1);
    expect(calls(net.calls, '/api/reports/emergency')).toHaveLength(0);
    expect(feedback.vibrate).toHaveBeenCalledWith('larga');
    expect(screen.queryByRole('button', { name: /Deshacer/ })).toBeNull();
    expect(useReportFlow.getState().phase).toBe('inactivo');
  });

  it('esEmergencia tras una corrección (confirmación "ninguna") también abre P06 (EVF.2)', async () => {
    const red = makeReport({ severidadIA: 'rojo', emergencia: true, tipo: 'derrumbe' });
    const net = await reachSemaphore({
      patch: () => ({
        report: red,
        mensaje: 'Derrumbe en zona 4, severidad alta. Envío la alerta ahora.',
        confirmacion: 'ninguna',
      }),
      confirm: makeConfirm(red),
    });
    await say('Corregir, el tipo es derrumbe');
    await screen.findByRole('heading', { name: 'Ayuda en camino' });
    expect(calls(net.calls, '/api/reports/r1/confirm')).toHaveLength(1);
    expect(calls(net.calls, '/api/reports/emergency')).toHaveLength(0);
  });

  it('zona faltante: P04b propone la zona actual y al elegir hace PATCH y vuelve a P04', async () => {
    const net = backend({
      draft: makeDraft({
        report: makeReport({ zonaId: null }),
        triage: makeTriage({ zona: null, faltantes: ['zona'] }),
        confirmacion: 'aclaracion',
        mensaje:
          'Derrame, severidad media. Según el protocolo P-DER-01: Señaliza el área. ¿Es en zona 3, donde estás?',
      }),
    });
    renderOperario();
    await screen.findByRole('heading', { name: 'Reportar un riesgo' });
    await say('Hay un derrame de aceite cerca del chute');
    await screen.findByRole('heading', { name: '¿En qué zona?' });
    expect(document.querySelector('[data-screen="P04b"]')).toBeTruthy();
    expect(screen.getByText('¿Es en zona 3, donde estás?')).toBeTruthy();
    const options = within(screen.getByRole('group', { name: 'Zonas' })).getAllByRole('button');
    expect(options[0]!.textContent).toContain('Zona 3 · donde estás');

    fireEvent.click(options[0]!);
    await screen.findByRole('heading', { name: 'Resultado del reporte' });
    expect(calls(net.calls, '/api/reports/r1', 'PATCH')[0]!.body).toEqual({ zonaId: 'z3' });
    const zoneField = document.querySelector('[data-field="zona"]')!;
    expect(zoneField.textContent).toContain('Zona 3');
    expect(zoneField.className).toContain('sm-p04__field--changed');
    expect(spoken).toContain('Listo, zona 3. ¿Lo envío?');
  });

  it('zona dicha que no se reconoce: abre P04b con opciones cerradas', async () => {
    await reachSemaphore();
    await say('Corregir, la zona es 9');
    await screen.findByRole('heading', { name: '¿En qué zona?' });
    await waitFor(() =>
      expect(spoken).toContain('No encontré la zona 9. ¿Es en zona 3, donde estás?'),
    );
  });

  it('"cancelar" descarta y vuelve a P02 con "Reporte descartado"', async () => {
    const net = await reachSemaphore();
    await say('Cancelar');
    await screen.findByRole('heading', { name: 'Reportar un riesgo' });
    expect(screen.getByTestId('assistant-text').textContent).toBe(DISCARDED_MESSAGE);
    expect(spoken).toContain(DISCARDED_MESSAGE);
    expect(calls(net.calls, '/api/reports/r1/confirm')).toHaveLength(0);
    expect(useReportFlow.getState().draft).toBeNull();
  });

  it('el botón Enviar también confirma (HU-06, criterio 3)', async () => {
    const net = await reachSemaphore();
    fireEvent.click(screen.getByRole('button', { name: /Enviar/ }));
    await screen.findByRole('heading', { name: 'Enviado' });
    expect(calls(net.calls, '/api/reports/r1/confirm')).toHaveLength(1);
  });

  it('clasificación provisional: muestra la etiqueta', async () => {
    await reachSemaphore({
      draft: makeDraft({ provisional: true, report: makeReport({ provisional: true }) }),
    });
    expect(screen.getByText('Clasificación provisional')).toBeTruthy();
    expect(screen.getByText('Sugerido por IA')).toBeTruthy();
  });
});

describe('Correcciones de la evaluación formativa (EVF.1 a EVF.4)', () => {
  function implicitBackend(): Backend {
    const report = makeReport({
      severidadIA: 'verde',
      confianza: 0.92,
      tipo: 'condicion_insegura',
    });
    return {
      draft: makeDraft({
        report,
        triage: makeTriage({ severidad: 'verde', confianza: 0.92, tipo: 'condicion_insegura' }),
        protocolo: null,
        mensaje: 'Condición insegura en zona 4, severidad baja. Listo, lo envío.',
        confirmacion: 'implicita',
      }),
      confirm: makeConfirm(report),
    };
  }

  it('EVF.1: con modo silencio, P04 implícito muestra el resumen y una cuenta regresiva de 3 s', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    getSpeechOutput().setSilent(true);
    const net = await reachSemaphore(implicitBackend());
    expect(screen.getByText('Condición insegura en zona 4, cerca del chute')).toBeTruthy();
    const countdown = await screen.findByTestId('auto-send');
    expect(countdown.textContent).toBe('Se envía en 3 s. Puedes corregir o cancelar.');
    expect(screen.getByRole('button', { name: /Corregir/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Cancelar/ })).toBeTruthy();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(IMPLICIT_MIN_VISIBLE_MS - 1000);
    });
    expect(screen.getByRole('heading', { name: 'Resultado del reporte' })).toBeTruthy();
    expect(calls(net.calls, '/api/reports/r1/confirm')).toHaveLength(0);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    await screen.findByRole('heading', { name: 'Enviado' });
    expect(calls(net.calls, '/api/reports/r1/confirm')).toHaveLength(1);
  });

  it('EVF.1: tocar "Corregir" durante la cuenta regresiva detiene el envío implícito', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    getSpeechOutput().setSilent(true);
    const net = await reachSemaphore(implicitBackend());
    await screen.findByTestId('auto-send');
    fireEvent.click(screen.getByRole('button', { name: /Corregir/ }));
    expect(screen.queryByTestId('auto-send')).toBeNull();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(IMPLICIT_MIN_VISIBLE_MS * 2);
    });
    expect(screen.getByRole('heading', { name: 'Resultado del reporte' })).toBeTruthy();
    expect(calls(net.calls, '/api/reports/r1/confirm')).toHaveLength(0);
    expect(screen.getByRole('group', { name: 'Corregir' })).toBeTruthy();
  });

  it('EVF.3: "cancelar" descarta, "Deshacer" recupera el borrador y no anula en el servidor', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const net = await reachSemaphore();
    await say('Cancelar');
    await screen.findByRole('heading', { name: 'Reportar un riesgo' });
    expect(screen.getByTestId('assistant-text').textContent).toBe(DISCARDED_MESSAGE);
    const undo = screen.getByRole('button', { name: /Deshacer \(10 s\)/ });
    expect(within(screen.getByRole('group', { name: DISCARDED_MESSAGE })).getByRole('button')).toBe(
      undo,
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });
    expect(screen.getByRole('button', { name: /Deshacer \(7 s\)/ })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Deshacer/ }));
    await screen.findByRole('heading', { name: 'Resultado del reporte' });
    expect(screen.getByText('Derrame en zona 4, cerca del chute')).toBeTruthy();
    expect(useReportFlow.getState().draft?.report.id).toBe('r1');
    await waitFor(() => expect(spoken).toContain(DISCARD_RESTORED_MESSAGE));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(DISCARD_UNDO_MS);
    });
    expect(calls(net.calls, '/api/reports/r1/cancel')).toHaveLength(0);

    // Recuperado, se envía como cualquier borrador.
    fireEvent.click(screen.getByRole('button', { name: /Enviar/ }));
    await screen.findByRole('heading', { name: 'Enviado' });
    expect(calls(net.calls, '/api/reports/r1/confirm')).toHaveLength(1);
  });

  it('EVF.3: "deshacer" por voz también recupera el borrador', async () => {
    const net = await reachSemaphore();
    await say('No');
    await screen.findByRole('heading', { name: 'Reportar un riesgo' });
    await say('Deshacer');
    await screen.findByRole('heading', { name: 'Resultado del reporte' });
    expect(calls(net.calls, '/api/reports/draft')).toHaveLength(1);
    expect(calls(net.calls, '/api/reports/r1/cancel')).toHaveLength(0);
  });

  it('EVF.3: al vencer los 10 s el aviso desaparece y se anula en el servidor', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const net = await reachSemaphore();
    await say('Cancelar');
    await screen.findByRole('heading', { name: 'Reportar un riesgo' });
    expect(calls(net.calls, '/api/reports/r1/cancel')).toHaveLength(0);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(DISCARD_UNDO_MS);
    });
    await waitFor(() => expect(calls(net.calls, '/api/reports/r1/cancel')).toHaveLength(1));
    expect(screen.queryByRole('button', { name: /Deshacer/ })).toBeNull();
    expect(useReportFlow.getState().discarded).toBeNull();
  });

  it('EVF.3: un reporte nuevo cierra el plazo y anula el anterior al instante', async () => {
    const net = await reachSemaphore();
    await say('Cancelar');
    await screen.findByRole('heading', { name: 'Reportar un riesgo' });
    await say('Reporto derrame de aceite cerca del chute, zona 4');
    await screen.findByRole('heading', { name: 'Resultado del reporte' });
    await waitFor(() => expect(calls(net.calls, '/api/reports/r1/cancel')).toHaveLength(1));
  });

  it('EVF.4: "Cambiar tipo" muestra tarjetas grandes y el toque hace PATCH del tipo', async () => {
    const net = await reachSemaphore({
      patch: (body) => ({
        report: makeReport({ tipo: body.tipo as Report['tipo'] }),
        mensaje: 'Listo, corregí el tipo. Incendio en zona 4, severidad media. ¿Lo envío?',
        confirmacion: 'explicita',
      }),
    });
    fireEvent.click(screen.getByRole('button', { name: /Corregir/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar tipo' }));
    const list = screen.getByRole('list', { name: 'Toca el tipo de riesgo.' });
    const cards = within(list).getAllByRole('button');
    expect(cards.map((c) => c.textContent)).toEqual([
      'Derrame',
      'Caída de objetos',
      'Derrumbe',
      'Fuego',
      'Eléctrico',
      'Presencia de gas',
      'Acto inseguro',
      'Condición insegura',
      'Falta de EPP',
      'Persona herida',
    ]);
    expect(cards[0]!.getAttribute('aria-pressed')).toBe('true');
    // Botones ≥ 76 px y separación ≥ 32 px (RNF-01): las mismas tarjetas de P08.
    expect(cards[0]!.className).toContain('sm-p08__card');
    const css = readFileSync(resolve(__dirname, '../P08help.css'), 'utf8');
    expect(css).toMatch(/\.sm-p08__cards \{[^}]*gap: var\(--touch-gap\)/);
    expect(css).toMatch(/\.sm-p08__card \{[^}]*min-height: var\(--touch-min\)/);

    fireEvent.click(within(list).getByRole('button', { name: /Fuego/ }));
    await waitFor(() => expect(calls(net.calls, '/api/reports/r1', 'PATCH')).toHaveLength(1));
    expect(calls(net.calls, '/api/reports/r1', 'PATCH')[0]!.body).toEqual({ tipo: 'incendio' });
    await waitFor(() =>
      expect(document.querySelector('[data-field="tipo"]')!.textContent).toContain('Incendio'),
    );
    const tipoField = document.querySelector('[data-field="tipo"]')!;
    expect(tipoField.className).toContain('sm-p04__field--changed');
    expect(tipoField.textContent).toContain('corregido');
    expect(screen.queryByRole('list', { name: 'Toca el tipo de riesgo.' })).toBeNull();
    expect(calls(net.calls, '/api/reports/r1/confirm')).toHaveLength(0);
  });

  it('EVF.4: "Cambiar lugar" permite escribir el lugar y hace PATCH', async () => {
    const net = await reachSemaphore({
      patch: (body) => ({
        report: makeReport({ ubicacion: String(body.ubicacion) }),
        mensaje: 'Listo, corregí el lugar. ¿Lo envío?',
        confirmacion: 'explicita',
      }),
    });
    fireEvent.click(screen.getByRole('button', { name: /Corregir/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar lugar' }));
    const field = screen.getByLabelText('Lugar') as HTMLInputElement;
    expect(field.value).toBe('cerca del chute');
    fireEvent.change(field, { target: { value: 'junto a la faja 2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar lugar' }));
    await waitFor(() => expect(calls(net.calls, '/api/reports/r1', 'PATCH')).toHaveLength(1));
    expect(calls(net.calls, '/api/reports/r1', 'PATCH')[0]!.body).toEqual({
      ubicacion: 'junto a la faja 2',
    });
    await waitFor(() =>
      expect(document.querySelector('[data-field="ubicacion"]')!.textContent).toContain(
        'junto a la faja 2',
      ),
    );
  });

  it('axe: cuenta regresiva, selector de tipo, campo de lugar y aviso de deshacer sin violaciones', async () => {
    const options: axe.RunOptions = {
      runOnly: {
        type: 'tag',
        values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'],
      },
      rules: { 'color-contrast': { enabled: false }, 'target-size': { enabled: false } },
      resultTypes: ['violations'],
    };
    const check = async (where: string) => {
      const results = await axe.run(document.body, options);
      expect(results.violations.map((v) => `${where}: ${v.id}`)).toEqual([]);
    };
    vi.useFakeTimers({ shouldAdvanceTime: true });
    getSpeechOutput().setSilent(true);
    await reachSemaphore(implicitBackend());
    await screen.findByTestId('auto-send');
    await check('P04 cuenta regresiva');
    fireEvent.click(screen.getByRole('button', { name: /Corregir/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar tipo' }));
    await check('P04 selector de tipo');
    fireEvent.click(screen.getByRole('button', { name: /Corregir/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar lugar' }));
    await check('P04 campo de lugar');
    fireEvent.click(screen.getByRole('button', { name: /Cancelar/ }));
    await screen.findByRole('button', { name: /Deshacer/ });
    await check('P02 deshacer');
  });

  it('EVF.4: "Cambiar zona" sigue abriendo P04b', async () => {
    await reachSemaphore();
    fireEvent.click(screen.getByRole('button', { name: /Corregir/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar zona' }));
    await screen.findByRole('heading', { name: '¿En qué zona?' });
  });
});

describe('Sin respuesta en 15 s (HU-06, criterio 6)', () => {
  it('repregunta una vez y luego deja el reporte como borrador', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const net = await reachSemaphore();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(RESPONSE_TIMEOUT_MS);
    });
    expect(spoken).toContain(REPROMPT_MESSAGE);
    expect(screen.getByRole('heading', { name: 'Resultado del reporte' })).toBeTruthy();
    expect(spoken.filter((t) => t === REPROMPT_MESSAGE)).toHaveLength(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(RESPONSE_TIMEOUT_MS);
    });
    await screen.findByRole('heading', { name: 'Reportar un riesgo' });
    expect(screen.getByTestId('assistant-text').textContent).toBe(LEFT_AS_DRAFT_MESSAGE);
    expect(calls(net.calls, '/api/reports/r1/confirm')).toHaveLength(0);
    expect(spoken.filter((t) => t === REPROMPT_MESSAGE)).toHaveLength(1);
  });

  it('si es rojo, lo envía tras la repregunta', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const report = makeReport({ severidadIA: 'rojo' });
    const net = await reachSemaphore({
      draft: makeDraft({ report, triage: makeTriage({ severidad: 'rojo' }) }),
      confirm: makeConfirm(report),
    });
    expect(screen.getByRole('img', { name: /peligro \(octágono/ }).getAttribute('data-shape')).toBe(
      'octagon',
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(RESPONSE_TIMEOUT_MS * 2);
    });
    await screen.findByRole('heading', { name: 'Enviado' });
    expect(calls(net.calls, '/api/reports/r1/confirm')).toHaveLength(1);
  });
});

describe('Comandos por voz en P04', () => {
  it('"habla más lento" guarda la velocidad con savePreferences y lo confirma por voz', async () => {
    useSessionStore.setState({ profile: makeProfile({ userId: 'u-operario', ttsRate: 1 }) });
    const net = await reachSemaphore();
    await say('Habla más lento');
    await waitFor(() => expect(calls(net.calls, '/api/me/profile', 'PATCH')).toHaveLength(1));
    expect(calls(net.calls, '/api/me/profile', 'PATCH')[0]!.body).toEqual({ ttsRate: 0.9 });
    expect(spoken).toContain(SLOWER_MESSAGE);
    expect(getSpeechOutput().rate).toBe(0.9);
    await waitFor(() => expect(useSessionStore.getState().profile?.ttsRate).toBe(0.9));
  });

  it('"más detalles" lee el resto del protocolo citado (HU-05, criterio 3)', async () => {
    await reachSemaphore();
    await say('Más detalles');
    await waitFor(() =>
      expect(spoken).toContain(
        'Según el protocolo P-DER-01: Coloca material absorbente. Usa guantes de nitrilo.',
      ),
    );
  });

  it('presionar mientras habla corta la voz (barge-in, HU-06 criterio 7)', async () => {
    const synth = new FakeSynth();
    const output = new SpeechOutput({
      synth: synth as unknown as SpeechSynthesis,
      utteranceCtor: FakeUtterance as unknown as typeof SpeechSynthesisUtterance,
    });
    configureReportFlow({ output: () => output });
    backend();
    renderOperario();
    await screen.findByRole('heading', { name: 'Reportar un riesgo' });
    await say('Reporto derrame de aceite cerca del chute, zona 4');
    await screen.findByRole('heading', { name: 'Resultado del reporte' });
    await waitFor(() => expect(output.speaking).toBe(true));

    fireEvent.click(talkButton());
    expect(synth.cancel).toHaveBeenCalled();
    expect(output.speaking).toBe(false);
    expect(telemetry.trackBargeIn).toHaveBeenCalled();
    expect(screen.getByText('Micrófono activo')).toBeTruthy();
  });
});
