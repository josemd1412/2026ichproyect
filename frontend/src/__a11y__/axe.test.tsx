import axe from 'axe-core';
import type { AxeResults, Result } from 'axe-core';
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  AnalyticsResponse,
  ConfirmResponse,
  Protocol,
  Report,
  TelemetrySummaryResponse,
  TriageResult,
} from '@safemine/shared';
import { discoverFeatureRoutes } from '../app/featureRoutes';
import { renderApp } from '../app/__tests__/renderApp';
import { resetRealtime } from '../core/realtime';
import { installFakeRealtime, type FakeRealtime } from '../core/realtime/testing';
import { resetSessionStore } from '../core/store';
import type { TelemetryClient } from '../core/telemetry';
import type { SpeechInput, SpeechInputHandlers, SpeechResult } from '../core/voice';
import { resetEmergency, useEmergency } from '../features/operario/emergency';
import {
  configureReportFlow,
  registerZones,
  resetReportFlow,
  useReportFlow,
} from '../features/operario/reportFlow';
import { resetSpokenText } from '../features/operario/spokenText';

/**
 * EVF – Escaneo automático de accesibilidad con axe-core (plan de evaluación §3 y §4; Lección 13).
 *
 * Renderiza cada pantalla con datos simulados en jsdom (360 px; S01, S03 y H01 también a 1280 px)
 * y ejecuta axe con las reglas WCAG 2.0/2.1/2.2 A y AA y las buenas prácticas.
 *
 * Limitación: jsdom no calcula diseño ni colores, así que se desactivan las reglas que dependen
 * de ellos (`color-contrast`, `target-size`). El contraste lo cubre `design-system/themes.test.tsx`
 * (≥ 7:1) y el tamaño de los objetivos, los tests de FE3 (`--touch-min`). Ver
 * `documentation/evaluacion/evaluacion-formativa.md` §3.
 *
 * `KNOWN` lista las violaciones aceptadas como pendientes (nodos EVF.n). Una violación nueva hace
 * fallar el test; una conocida que desaparece también, para mantener la lista al día.
 */

const MOBILE = 360;
const DESKTOP = 1280;

const AXE_OPTIONS: axe.RunOptions = {
  runOnly: {
    type: 'tag',
    values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'],
  },
  rules: {
    // Dependen del diseño calculado, que jsdom no tiene.
    'color-contrast': { enabled: false },
    'target-size': { enabled: false },
  },
  resultTypes: ['violations'],
};

/** Violaciones conocidas por pantalla (id de la regla), pendientes como EVF.n. */
const KNOWN: Record<string, readonly string[]> = {};

// ── Datos simulados ─────────────────────────────────────────────────────────

const PROTOCOL: Protocol = {
  id: 'p-der-01',
  codigo: 'P-DER-01',
  tipo: 'derrame',
  titulo: 'Derrame de hidrocarburos',
  pasosInmediatos: ['Señaliza el área.', 'Avisa a limpieza.', 'Coloca material absorbente.'],
  detalle: 'Usa guantes de nitrilo.',
  activo: true,
};

function makeReport(overrides: Partial<Report> = {}): Report {
  return {
    id: 'r1',
    autorId: 'u-operario',
    zonaId: 'z3',
    tipo: 'derrame',
    ubicacion: 'cerca del chute',
    descripcion: 'Derrame de aceite cerca del chute',
    transcripcion: 'Reporto derrame de aceite cerca del chute, zona 3',
    personasAfectadas: 0,
    severidadIA: 'ambar',
    severidadFinal: null,
    confianza: 0.85,
    emergencia: false,
    anonimo: false,
    provisional: false,
    estado: 'ENVIADO',
    protocoloId: 'p-der-01',
    creadoEn: '2026-11-26T10:00:00.000Z',
    ...overrides,
  };
}

const TRIAGE: TriageResult = {
  tipo: 'derrame',
  zona: '3',
  ubicacion: 'cerca del chute',
  descripcion: 'Derrame de aceite cerca del chute',
  personasAfectadas: null,
  severidad: 'ambar',
  esEmergencia: false,
  confianza: 0.85,
  emocionInferida: null,
  faltantes: [],
};

const ZONES = {
  zonas: [
    { id: 'z3', nombre: 'Zona 3', areaId: 'a1' },
    { id: 'z4', nombre: 'Zona 4', areaId: 'a1' },
  ],
  turnos: [{ id: 't-dia', nombre: 'día', horaInicio: '07:00', horaFin: '19:00' }],
  supervisor: { id: 'u-supervisor', nombre: 'Rosa Huamán' },
};

const ROOM_REPORTS: Report[] = [
  makeReport({ id: 'r1', severidadIA: 'rojo', tipo: 'gas', zonaId: 'z3' }),
  makeReport({ id: 'r2', severidadIA: 'ambar', estado: 'RECIBIDO' }),
  makeReport({ id: 'r3', severidadIA: 'verde', tipo: 'condicion_insegura', estado: 'EN_ATENCION' }),
];

const ANALYTICS: AnalyticsResponse = {
  desde: '2026-11-01',
  hasta: '2026-11-03',
  total: 12,
  porSeveridad: [
    { clave: 'rojo', total: 3 },
    { clave: 'ambar', total: 5 },
    { clave: 'verde', total: 4 },
  ],
  porTipo: [
    { clave: 'gas', total: 6 },
    { clave: 'derrame', total: 6 },
  ],
  porZona: [{ clave: 'Zona 3', total: 12 }],
  porTurno: [{ clave: 'día', total: 12 }],
  porEstado: [{ clave: 'CERRADO', total: 7 }],
  emergencias: 2,
  tiempoMedioAcuseS: 45,
  tiempoMedioCierreMin: 95,
  tiempoMedianaCierreMin: 40,
  cerrados: 7,
  precisionIA: {
    evaluados: 2,
    coincidencias: 1,
    porcentaje: 50,
    matriz: [
      { ia: 'ambar', final: 'ambar', total: 1 },
      { ia: 'ambar', final: 'rojo', total: 1 },
    ],
  },
  clasificadosPorReglas: 3,
  porcentajeReglas: 25,
  serieDiaria: [
    { fecha: '2026-11-01', total: 5 },
    { fecha: '2026-11-02', total: 0 },
    { fecha: '2026-11-03', total: 7 },
  ],
};

const TELEMETRY: TelemetrySummaryResponse = {
  totalEventos: 120,
  totalDialogos: 30,
  fallosPorEtapa: [
    { etapa: 'asr', fallos: 4, total: 40 },
    { etapa: 'llm', fallos: 2, total: 40 },
    { etapa: 'logica', fallos: 0, total: 40 },
  ],
  turnosPromedioPorDialogo: 2.4,
  latenciaP90Ms: [
    { etapa: 'asr', p90: 900 },
    { etapa: 'llm', p90: 2300 },
    { etapa: 'logica', p90: 40 },
  ],
  werPorGrupo: [{ grupo: 'costa-f', wer: 0.12, muestras: 10 }],
  bargeIns: 3,
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

/** Backend simulado para todas las pantallas (solo lecturas; las acciones no se ejecutan). */
function mockBackend() {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input), 'http://localhost');
      switch (url.pathname) {
        case '/api/zones':
          return json(ZONES);
        case '/api/reports':
          return json({ reports: ROOM_REPORTS.map((r) => ({ ...r, autorId: 'u-operario' })) });
        case '/api/rooms/room-z3-dia/reports':
          return json({ reports: ROOM_REPORTS });
        case '/api/protocols/p-der-01':
          return json({ protocol: PROTOCOL });
        case '/api/me/vocab':
          return json({
            terms: [
              { id: 'v1', termino: 'chute', normalizado: 'chute', frecuencia: 3, areaId: null },
            ],
          });
        case '/api/me/recognitions':
          return json({ racha: 2, insignias: [], reconocimientos: [] });
        case '/api/analytics':
          return json(ANALYTICS);
        case '/api/telemetry/summary':
          return json(TELEMETRY);
        default:
          return json({ error: 'no_encontrado', mensaje: 'No encontrado' }, 404);
      }
    }),
  );
}

/** ASR simulado (no se usa el micrófono). */
class FakeInput implements SpeechInput {
  readonly kind = 'webspeech' as const;
  listening = false;
  handlers: SpeechInputHandlers | null = null;
  start = vi.fn(async (handlers?: SpeechInputHandlers) => {
    this.listening = true;
    this.handlers = handlers ?? null;
  });
  stop = vi.fn(async (): Promise<SpeechResult> => {
    this.listening = false;
    return { texto: '', confianza: 0.9, latenciaMs: 10, motor: 'webspeech' };
  });
  abort = vi.fn(() => {
    this.listening = false;
  });
}

const telemetry: TelemetryClient = {
  sessionId: 'a11y',
  trackLatency: vi.fn(),
  trackBargeIn: vi.fn(),
  flush: async () => undefined,
};

function draftState() {
  return {
    report: makeReport({ estado: 'BORRADOR' }),
    triage: TRIAGE,
    protocolo: PROTOCOL,
    mensaje: 'Derrame en zona 3, severidad media. ¿Lo envío?',
    confirmacion: 'explicita' as const,
    provisional: false,
  };
}

const SENT: ConfirmResponse = {
  report: makeReport(),
  reconocimiento: {
    mensaje: 'Enviado. Gracias por cuidar a tu equipo.',
    racha: 3,
    insigniasNuevas: [],
  },
  deshacerHasta: new Date(Date.now() + 60_000).toISOString(),
};

// ── Pantallas ──────────────────────────────────────────────────────────────

type Role = 'operario' | 'supervisor' | 'hse' | null;

interface ScreenCase {
  id: string;
  path: string;
  role: Role;
  width: number;
  /** Prepara los *stores* antes de renderizar. */
  before?: () => void;
  /** Texto o rol que indica que la pantalla terminó de cargar. */
  ready: () => Promise<unknown>;
  /** Interacción después de cargar (p. ej., presionar el botón para P03). */
  after?: (ctx: { realtime: FakeRealtime; input: FakeInput }) => Promise<void> | void;
}

const heading = (name: string | RegExp) => () => screen.findByRole('heading', { name });

const CASES: ScreenCase[] = [
  {
    id: 'P00',
    path: '/bienvenida',
    role: null,
    width: MOBILE,
    ready: heading('Bienvenido a SafeMine'),
  },
  {
    id: 'P01',
    path: '/ingreso',
    role: null,
    width: MOBILE,
    ready: () => screen.findByText('Escanear QR'),
  },
  {
    id: 'P02',
    path: '/operario',
    role: 'operario',
    width: MOBILE,
    ready: heading('Reportar un riesgo'),
  },
  {
    id: 'P03',
    path: '/operario',
    role: 'operario',
    width: MOBILE,
    ready: heading('Reportar un riesgo'),
    after: async ({ input }) => {
      const button = screen.getByRole('button', { name: 'Mantén para hablar' });
      fireEvent.pointerDown(button, { button: 0, pointerId: 1 });
      await act(async () => {
        input.handlers?.onPartial?.('Reporto derrame de aceite');
      });
      await screen.findByText('Reporto derrame de aceite');
    },
  },
  {
    id: 'P04',
    path: '/operario/semaforo',
    role: 'operario',
    width: MOBILE,
    before: () => useReportFlow.setState({ phase: 'semaforo', draft: draftState() }),
    ready: heading('Resultado del reporte'),
  },
  {
    id: 'P04b',
    path: '/operario/aclaracion',
    role: 'operario',
    width: MOBILE,
    before: () => {
      registerZones([
        { id: 'z3', nombre: 'Zona 3', corto: '3' },
        { id: 'z4', nombre: 'Zona 4', corto: '4' },
      ]);
      useReportFlow.setState({ phase: 'aclaracion', draft: draftState() });
    },
    ready: heading('¿En qué zona?'),
  },
  {
    id: 'P05',
    path: '/operario/enviado',
    role: 'operario',
    width: MOBILE,
    before: () => useReportFlow.setState({ phase: 'enviado', draft: draftState(), sent: SENT }),
    // EVF-01: lo enviado también se lee en pantalla (TTS silenciado + confirmación implícita).
    ready: () =>
      screen.findByText('Se envió: Derrame en zona 3, cerca del chute. Severidad media.'),
  },
  {
    id: 'P06',
    path: '/operario/emergencia',
    role: 'operario',
    width: MOBILE,
    before: () =>
      useEmergency.setState({
        phase: 'enviada',
        report: makeReport({ emergencia: true, severidadIA: 'rojo' }),
        instrucciones: ['Aléjate del peligro.', 'No muevas al herido.'],
        recibida: true,
        recibidaMensaje: 'Rosa Huamán y la brigada recibieron la alerta.',
      }),
    ready: heading('Ayuda en camino'),
  },
  {
    id: 'P07',
    path: '/operario/reportes',
    role: 'operario',
    width: MOBILE,
    ready: () => screen.findAllByText(/Derrame/),
  },
  {
    id: 'P08',
    path: '/operario/ayuda',
    role: 'operario',
    width: MOBILE,
    ready: () => screen.findAllByRole('heading'),
  },
  {
    id: 'P09',
    path: '/perfil',
    role: 'operario',
    width: MOBILE,
    ready: () => screen.findByText('chute'),
  },
  {
    id: 'S01 📱',
    path: '/supervisor',
    role: 'supervisor',
    width: MOBILE,
    ready: () => screen.findAllByText(/Derrame|Gas/),
  },
  {
    id: 'S02 📱',
    path: '/supervisor',
    role: 'supervisor',
    width: MOBILE,
    ready: () => screen.findAllByText(/Derrame|Gas/),
    after: async ({ realtime }) => {
      act(() =>
        realtime.socket.serverEmit('report:new', {
          report: makeReport({ id: 'r9', severidadIA: 'rojo', emergencia: true, tipo: 'derrumbe' }),
        } as never),
      );
      await screen.findByRole('alertdialog');
    },
  },
  {
    id: 'S03 📱',
    path: '/supervisor/reporte/r1',
    role: 'supervisor',
    width: MOBILE,
    ready: () => screen.findByText('Sugerido por IA'),
  },
  {
    id: 'S01 💻',
    path: '/supervisor',
    role: 'supervisor',
    width: DESKTOP,
    ready: () => screen.findAllByText(/Derrame|Gas/),
  },
  {
    id: 'S03 💻',
    path: '/supervisor/reporte/r1',
    role: 'supervisor',
    width: DESKTOP,
    ready: () => screen.findByText('Sugerido por IA'),
  },
  {
    id: 'H01 💻',
    path: '/hse',
    role: 'hse',
    width: DESKTOP,
    ready: () => screen.findByRole('region', { name: 'Resumen del periodo' }),
  },
];

// ── Ejecución ──────────────────────────────────────────────────────────────

interface Row {
  id: string;
  width: number;
  violations: Array<{ id: string; impact: Result['impact']; nodes: number; help: string }>;
}

const summary: Row[] = [];

let realtime: FakeRealtime;
let input: FakeInput;

beforeEach(() => {
  resetSessionStore();
  resetReportFlow();
  resetEmergency();
  resetSpokenText();
  realtime = installFakeRealtime();
  input = new FakeInput();
  configureReportFlow({
    input,
    feedback: { vibrate: vi.fn(() => true), beep: vi.fn(() => true) },
    telemetry: () => telemetry,
  });
  mockBackend();
});

afterEach(() => {
  cleanup();
  resetRealtime();
  realtime.restore();
  resetReportFlow();
  resetEmergency();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

afterAll(() => {
  // Resumen legible en la salida del test (se copia al informe de EVF).
  const lines = summary.map(
    (r) =>
      `${r.id} @${r.width}px: ${
        r.violations.length === 0
          ? 'sin violaciones'
          : r.violations.map((v) => `${v.id} (${v.impact}, ${v.nodes} nodos)`).join('; ')
      }`,
  );
  if (process.env.A11Y_REPORT) console.log(`\n[axe] Resumen EVF\n${lines.join('\n')}`);
});

describe('EVF – axe-core por pantalla (WCAG 2.2 A/AA + buenas prácticas)', () => {
  it.each(CASES)('$id a $width px', async (c) => {
    c.before?.();
    renderApp({ routes: discoverFeatureRoutes(), role: c.role, width: c.width, path: c.path });
    await c.ready();
    await c.after?.({ realtime, input });

    const results: AxeResults = await axe.run(document.body, AXE_OPTIONS);
    const violations = results.violations.map((v) => ({
      id: v.id,
      impact: v.impact,
      nodes: v.nodes.length,
      help: v.help,
      targets: v.nodes.map((n) => n.target.join(' ')),
    }));
    summary.push({ id: c.id, width: c.width, violations });
    if (process.env.A11Y_REPORT) {
      for (const v of violations) console.log(`[axe] ${c.id}: ${v.id} → ${v.targets.join(' | ')}`);
    }

    const known = KNOWN[c.id] ?? [];
    expect(violations.map((v) => v.id).sort()).toEqual([...known].sort());
  });
});
