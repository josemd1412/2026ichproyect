import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { classifyByRules } from '@safemine/shared';
import type {
  ConfirmResponse,
  DraftResponse,
  EmergencyResponse,
  Report,
  TriageResult,
} from '@safemine/shared';
import { renderApp } from '../../../app/__tests__/renderApp';
import { discoverFeatureRoutes } from '../../../app/featureRoutes';
import { configureReportFlow, resetReportFlow } from '../../../features/operario/reportFlow';
import { resetSpokenText } from '../../../features/operario/spokenText';
import { seedSession } from '../../store/testing';
import { useSessionStore } from '../../store';
import type { TelemetryClient } from '../../telemetry';
import { getSpeechOutput } from '../../voice';
import type { SpeechInput, SpeechInputHandlers, SpeechResult } from '../../voice';
import {
  createIdbStorage,
  createOfflineQueue,
  OFFLINE_EMERGENCY_HINT,
  OFFLINE_SAVED_MESSAGE,
  PENDING_LABEL,
  resetOfflineQueue,
  RETRY_MAX_MS,
  setOfflineQueue,
  SYNCED_ONE_MESSAGE,
  useOfflineQueueStore,
} from '../index';
import type { OfflineQueue } from '../index';

// ── IndexedDB simulado (jsdom no trae `indexedDB` y no hay `fake-indexeddb`) ───────────────────
// Imita la parte de `idb` que usa `storage.ts`. Las bases viven en un Map compartido: una nueva
// instancia de `createIdbStorage` con el mismo nombre lee lo que guardó la anterior ("reinicio").

const fakeIdb = vi.hoisted(() => {
  type Store = { keyPath: string; rows: Map<string, unknown> };
  const databases = new Map<string, Map<string, Store>>();
  const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
  const openDB = vi.fn(
    async (name: string, _version?: number, callbacks?: { upgrade?: (db: unknown) => void }) => {
      let stores = databases.get(name);
      const isNew = !stores;
      if (!stores) {
        stores = new Map();
        databases.set(name, stores);
      }
      const s = stores;
      const store = (n: string) => {
        const found = s.get(n);
        if (!found) throw new Error(`No existe el almacén ${n}`);
        return found;
      };
      const db = {
        objectStoreNames: { contains: (n: string) => s.has(n) },
        createObjectStore: (n: string, options: { keyPath: string }) => {
          s.set(n, { keyPath: options.keyPath, rows: new Map() });
        },
        getAll: async (n: string) => [...store(n).rows.values()].map(clone),
        put: async (n: string, value: Record<string, unknown>) => {
          const st = store(n);
          st.rows.set(String(value[st.keyPath]), clone(value));
        },
        delete: async (n: string, key: string) => {
          store(n).rows.delete(key);
        },
      };
      if (isNew) callbacks?.upgrade?.(db);
      return db;
    },
  );
  return { databases, openDB };
});

vi.mock('idb', () => ({ openDB: fakeIdb.openDB }));

// ── Red simulada ───────────────────────────────────────────────────────────

interface Call {
  url: string;
  method: string;
  body: Record<string, unknown> | undefined;
  auth: string | undefined;
}

type Handler = (call: Call) => { status?: number; body?: unknown } | 'offline';

function stubFetch(handler: Handler) {
  const calls: Call[] = [];
  const fn = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const call: Call = {
      url: String(input),
      method: init.method ?? 'GET',
      body: typeof init.body === 'string' ? JSON.parse(init.body) : undefined,
      auth: (init.headers as Record<string, string> | undefined)?.Authorization,
    };
    calls.push(call);
    const reply = handler(call);
    if (reply === 'offline') throw new TypeError('Failed to fetch');
    return new Response(reply.body === undefined ? '' : JSON.stringify(reply.body), {
      status: reply.status ?? 200,
      headers: { 'Content-Type': 'application/json' },
    });
  });
  vi.stubGlobal('fetch', fn);
  return calls;
}

let online = true;
function setOnline(value: boolean, dispatch = false) {
  online = value;
  if (dispatch) window.dispatchEvent(new Event(value ? 'online' : 'offline'));
}

// ── Datos del servidor ─────────────────────────────────────────────────────

function makeReport(id: string, overrides: Partial<Report> = {}): Report {
  return {
    id,
    autorId: 'u-operario',
    zonaId: 'z3',
    tipo: 'derrame',
    ubicacion: null,
    descripcion: 'Derrame',
    transcripcion: 'Derrame',
    personasAfectadas: null,
    severidadIA: 'ambar',
    severidadFinal: null,
    confianza: 0.9,
    emergencia: false,
    anonimo: false,
    provisional: false,
    estado: 'BORRADOR',
    protocoloId: null,
    creadoEn: '2026-11-26T10:00:00.000Z',
    ...overrides,
  };
}

const TRIAGE: TriageResult = {
  tipo: 'derrame',
  zona: '3',
  ubicacion: null,
  descripcion: 'Derrame',
  personasAfectadas: null,
  severidad: 'ambar',
  esEmergencia: false,
  confianza: 0.9,
  emocionInferida: null,
  faltantes: [],
};

/**
 * Backend simulado con la idempotencia de BE7: el mismo `clientId` devuelve el mismo reporte y
 * confirmar dos veces no crea otro.
 */
function fakeServer(options: { failConfirmOnce?: boolean; draftStatus?: number } = {}) {
  const byClientId = new Map<string, Report>();
  let failConfirm = options.failConfirmOnce ?? false;
  const calls = stubFetch((call) => {
    if (call.url === '/api/reports/draft') {
      if (options.draftStatus) {
        return {
          status: options.draftStatus,
          body: { error: 'token_vencido', mensaje: 'Tu sesión terminó.' },
        };
      }
      const clientId = String(call.body?.clientId);
      let report = byClientId.get(clientId);
      if (!report) {
        report = makeReport(`srv-${byClientId.size + 1}`, {
          transcripcion: String(call.body?.texto),
        });
        byClientId.set(clientId, report);
      }
      const body: DraftResponse = {
        report,
        triage: TRIAGE,
        protocolo: null,
        mensaje: '¿Lo envío?',
        confirmacion: 'explicita',
        provisional: false,
      };
      return { body };
    }
    const confirm = /^\/api\/reports\/(.+)\/confirm$/.exec(call.url);
    if (confirm) {
      if (failConfirm) {
        failConfirm = false;
        return 'offline';
      }
      const entry = [...byClientId.entries()].find(([, r]) => r.id === confirm[1]);
      if (!entry) return { status: 404, body: { error: 'no_encontrado', mensaje: 'No está.' } };
      const sent: Report = { ...entry[1], estado: 'ENVIADO' };
      byClientId.set(entry[0], sent);
      const body: ConfirmResponse = {
        report: sent,
        reconocimiento: { mensaje: 'Gracias.', racha: 0, insigniasNuevas: [] },
        deshacerHasta: new Date(Date.now() + 10_000).toISOString(),
      };
      return { body };
    }
    if (call.url === '/api/reports/emergency') {
      const body: EmergencyResponse = {
        report: makeReport('srv-emergencia', {
          estado: 'ENVIADO',
          emergencia: true,
          severidadIA: 'rojo',
        }),
        protocolo: null,
        instrucciones: ['Aléjate del peligro.'],
      };
      return { body };
    }
    return { status: 404, body: { error: 'no_encontrado', mensaje: 'No está.' } };
  });
  return { calls, byClientId };
}

// ── Preparación ────────────────────────────────────────────────────────────

let dbCounter = 0;
let dbName: string;
const vibrate = vi.fn();
const speak = vi.fn();

function newQueue(name = dbName): OfflineQueue {
  return createOfflineQueue({ storage: createIdbStorage(name), vibrate, speak });
}

beforeEach(() => {
  dbCounter += 1;
  dbName = `safemine-test-${dbCounter}`;
  vibrate.mockClear();
  speak.mockClear();
  online = true;
  Object.defineProperty(window.navigator, 'onLine', { configurable: true, get: () => online });
  vi.stubGlobal('indexedDB', {});
  resetOfflineQueue();
  seedSession('operario');
});

afterEach(() => {
  resetOfflineQueue();
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

// ── Flujo 3 en la interfaz (HU-10, criterios 1 y 2) ────────────────────────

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

const telemetry: TelemetryClient = {
  sessionId: 'test',
  trackLatency: vi.fn(),
  trackBargeIn: vi.fn(),
  flush: async () => undefined,
};

describe('Flujo 3 – sin señal (informe §10.3)', () => {
  let input: FakeInput;
  let clock: number;
  let spoken: string[];
  let unsubscribe: () => void;

  beforeEach(() => {
    resetReportFlow();
    resetSpokenText();
    input = new FakeInput();
    clock = 0;
    configureReportFlow({
      input,
      feedback: { vibrate: vi.fn(() => true), beep: vi.fn(() => true) },
      telemetry: () => telemetry,
      now: () => clock,
      newClientId: () => 'client-offline-1',
    });
    const speech = getSpeechOutput();
    speech.setSilent(false);
    spoken = [];
    unsubscribe = speech.subscribe((e) => {
      if (e.type === 'texto') spoken.push(e.texto);
    });
    setOfflineQueue(newQueue());
  });

  afterEach(() => unsubscribe());

  async function say(text: string) {
    input.next = text;
    const button = screen.getByRole('button', { name: 'Mantén para hablar' });
    fireEvent.pointerDown(button, { button: 0, pointerId: 1 });
    clock += 1500;
    await act(async () => {
      fireEvent.pointerUp(button, { button: 0, pointerId: 1 });
    });
  }

  function renderOperario() {
    return renderApp({ routes: discoverFeatureRoutes(), width: 360, path: '/operario' });
  }

  const TEXT = 'Reporto derrame de aceite cerca del chute, zona 3';

  it('navegador offline: indicador "Sin señal", reglas, "Pendiente de envío" y se encola', async () => {
    const calls = stubFetch(() => 'offline');
    setOnline(false);
    renderOperario();
    await screen.findByRole('heading', { name: 'Reportar un riesgo' });
    // Criterio 1: el indicador de la cabecera.
    expect(screen.getByText('Sin señal')).toBeTruthy();

    await say(TEXT);
    await screen.findByRole('heading', { name: 'Resultado del reporte' });

    // Criterio 2: clasificación por reglas, provisional y pendiente.
    const rules = classifyByRules(TEXT);
    const p04 = document.querySelector('[data-screen="P04"]')!;
    expect(p04.getAttribute('data-severity')).toBe(rules.severidad);
    expect(screen.getByTestId('pending-tag').textContent).toBe(PENDING_LABEL);
    expect(screen.getByText('Clasificación provisional')).toBeTruthy();
    expect(screen.getByText('Zona 3')).toBeTruthy();
    expect(spoken).toContain(OFFLINE_SAVED_MESSAGE);
    expect(screen.getByTestId('protocolo').textContent).toContain('Señaliza el área');
    // Sin red no se intenta el `draft`.
    expect(calls.filter((c) => c.url === '/api/reports/draft')).toHaveLength(0);
    // Sin "Enviar" ni "Corregir": ya está guardado.
    expect(screen.queryByRole('button', { name: /Enviar/ })).toBeNull();

    const items = useOfflineQueueStore.getState().items;
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      clientId: 'client-offline-1',
      tipo: 'reporte',
      texto: TEXT,
      zonaActual: 'z3',
      intentos: 0,
      estado: 'pendiente',
      autorId: 'u-operario',
    });

    // "Listo" vuelve a P02 y la cabecera muestra el contador.
    fireEvent.click(screen.getByRole('button', { name: /Listo/ }));
    await screen.findByRole('heading', { name: 'Reportar un riesgo' });
    expect(screen.getByTestId('pending-reports').textContent).toContain('1 reporte pendiente');
  });

  it('el fetch falla con `sin_conexion` (navegador "en línea"): también se encola', async () => {
    const calls = stubFetch(() => 'offline');
    renderOperario();
    await screen.findByRole('heading', { name: 'Reportar un riesgo' });
    await say(TEXT);
    await screen.findByTestId('pending-tag');
    expect(calls.filter((c) => c.url === '/api/reports/draft')).toHaveLength(1);
    expect(useOfflineQueueStore.getState().items).toHaveLength(1);
  });

  it('una emergencia sin señal se encola como emergencia y sugiere la radio (CU-04 3a)', async () => {
    stubFetch(() => 'offline');
    setOnline(false);
    renderOperario();
    await screen.findByRole('heading', { name: 'Reportar un riesgo' });
    await say('Derrumbe en zona 3, hay un compañero atrapado');
    await screen.findByTestId('pending-tag');
    expect(document.querySelector('[data-screen="P04"]')?.getAttribute('data-severity')).toBe(
      'rojo',
    );
    expect(spoken.join(' ')).toContain(OFFLINE_EMERGENCY_HINT);
    expect(useOfflineQueueStore.getState().items[0]?.tipo).toBe('emergencia');
  });

  it('"Cancelar" en P04 quita el reporte de la cola', async () => {
    stubFetch(() => 'offline');
    setOnline(false);
    renderOperario();
    await screen.findByRole('heading', { name: 'Reportar un riesgo' });
    await say(TEXT);
    await screen.findByTestId('pending-tag');
    fireEvent.click(screen.getByRole('button', { name: /Cancelar/ }));
    await screen.findByRole('heading', { name: 'Reportar un riesgo' });
    await waitFor(() => expect(useOfflineQueueStore.getState().items).toHaveLength(0));
  });
});

// ── Sincronización (HU-10, criterio 3; CU-13) ──────────────────────────────

describe('sincronización al reconectar', () => {
  it('envía en orden con las emergencias primero, borra la cola y notifica', async () => {
    const server = fakeServer();
    const queue = newQueue();
    setOnline(false);
    await queue.enqueue({
      clientId: 'a',
      tipo: 'reporte',
      texto: 'derrame en zona 3',
      zonaActual: 'z3',
    });
    await queue.enqueue({
      clientId: 'b',
      tipo: 'reporte',
      texto: 'cable pelado',
      zonaActual: 'z3',
    });
    await queue.enqueue({ clientId: 'c', tipo: 'emergencia', texto: 'herido', zonaActual: 'z3' });

    setOnline(true);
    const result = await queue.sync();

    expect(result).toEqual({ enviados: 3, restantes: 0, necesitaSesion: false });
    expect(server.calls.map((c) => `${c.method} ${c.url}`)).toEqual([
      'POST /api/reports/emergency',
      'POST /api/reports/draft',
      'POST /api/reports/srv-1/confirm',
      'POST /api/reports/draft',
      'POST /api/reports/srv-2/confirm',
    ]);
    expect(server.calls[1]?.body).toMatchObject({ clientId: 'a', texto: 'derrame en zona 3' });
    expect(server.calls[3]?.body).toMatchObject({ clientId: 'b' });
    expect(server.calls.every((c) => c.auth === 'Bearer token-operario')).toBe(true);
    expect(useOfflineQueueStore.getState().items).toHaveLength(0);
    expect(vibrate).toHaveBeenCalledWith('doble');
    expect(speak).toHaveBeenCalledWith('Tus 3 reportes ya fueron enviados.');
  });

  it('el evento `online` dispara el envío al instante (≤ 10 s) y dice "Tu reporte ya fue enviado."', async () => {
    fakeServer();
    setOnline(false);
    const queue = newQueue();
    setOfflineQueue(queue);
    const stop = queue.start();
    await queue.sync();
    await queue.enqueue({ clientId: 'a', tipo: 'reporte', texto: 'derrame', zonaActual: 'z3' });
    await waitFor(() => expect(useOfflineQueueStore.getState().loaded).toBe(true));

    const reconnectedAt = Date.now();
    setOnline(true, true);
    await waitFor(() => expect(speak).toHaveBeenCalledWith(SYNCED_ONE_MESSAGE));
    expect(Date.now() - reconnectedAt).toBeLessThan(10_000);
    expect(vibrate).toHaveBeenCalledWith('doble');
    expect(useOfflineQueueStore.getState().items).toHaveLength(0);
    stop();
  });

  it('reintenta con espera exponencial (tope 8 s) y sin duplicar: mismo `clientId`', async () => {
    const server = fakeServer({ failConfirmOnce: true });
    const queue = newQueue();
    const stop = queue.start();
    await queue.sync();
    await queue.enqueue({ clientId: 'a', tipo: 'reporte', texto: 'derrame', zonaActual: 'z3' });

    // 1.er intento: el `draft` llega, el `confirm` se corta.
    let result = await queue.sync();
    expect(result.enviados).toBe(0);
    const item = useOfflineQueueStore.getState().items[0]!;
    expect(item).toMatchObject({ clientId: 'a', intentos: 1, estado: 'pendiente' });
    expect(queue.nextRetryIn()).toBe(1000);
    expect(speak).not.toHaveBeenCalled();

    // 2.º intento: mismo `clientId` → mismo reporte en el servidor.
    result = await queue.sync();
    expect(result.enviados).toBe(1);
    const drafts = server.calls.filter((c) => c.url === '/api/reports/draft');
    expect(drafts.map((c) => c.body?.clientId)).toEqual(['a', 'a']);
    expect(server.byClientId.size).toBe(1);
    expect(server.byClientId.get('a')?.estado).toBe('ENVIADO');
    expect(useOfflineQueueStore.getState().items).toHaveLength(0);
    stop();
  });

  it('la espera crece y no pasa de 8 s', async () => {
    stubFetch(() => 'offline');
    const queue = newQueue();
    const stop = queue.start();
    await queue.sync();
    await queue.enqueue({ clientId: 'a', tipo: 'reporte', texto: 'derrame', zonaActual: 'z3' });
    const delays: Array<number | null> = [];
    for (let i = 0; i < 6; i += 1) {
      await queue.sync();
      delays.push(queue.nextRetryIn());
    }
    expect(delays).toEqual([1000, 2000, 4000, RETRY_MAX_MS, RETRY_MAX_MS, RETRY_MAX_MS]);
    stop();
  });

  it('con una emergencia en cola reintenta cada 3 s', async () => {
    stubFetch(() => 'offline');
    const queue = newQueue();
    const stop = queue.start();
    await queue.sync();
    await queue.enqueue({ clientId: 'e', tipo: 'emergencia', texto: 'herido', zonaActual: 'z3' });
    await queue.sync();
    expect(queue.nextRetryIn()).toBe(3000);
    stop();
  });

  it('token vencido: conserva la cola, pide sesión y envía al volver a ingresar (CU-13 2a)', async () => {
    fakeServer({ draftStatus: 401 });
    const queue = newQueue();
    setOfflineQueue(queue);
    const stop = queue.start();
    await queue.sync();
    await queue.enqueue({ clientId: 'a', tipo: 'reporte', texto: 'derrame', zonaActual: 'z3' });

    const result = await queue.sync();
    expect(result.necesitaSesion).toBe(true);
    expect(useOfflineQueueStore.getState().needsLogin).toBe(true);
    expect(useOfflineQueueStore.getState().items).toHaveLength(1);
    // El cliente de la API cerró la sesión como vencida (la app vuelve a P01).
    expect(useSessionStore.getState().token).toBeNull();
    expect(useSessionStore.getState().endedReason).toBe('expired');

    // Sigue guardada tras un "reinicio".
    expect(await createIdbStorage(dbName).getAll()).toHaveLength(1);

    // Vuelve a ingresar: la cola se envía sola.
    fakeServer();
    act(() => seedSession('operario'));
    await waitFor(() => expect(speak).toHaveBeenCalledWith(SYNCED_ONE_MESSAGE));
    expect(useOfflineQueueStore.getState().items).toHaveLength(0);
    expect(useOfflineQueueStore.getState().needsLogin).toBe(false);
    stop();
  });

  it('sin token no intenta enviar y marca que falta iniciar sesión', async () => {
    const calls = stubFetch(() => 'offline');
    const queue = newQueue();
    setOfflineQueue(queue);
    await queue.enqueue({ clientId: 'a', tipo: 'reporte', texto: 'derrame', zonaActual: 'z3' });
    useSessionStore.setState({ token: null });
    await queue.sync();
    expect(calls).toHaveLength(0);
    expect(useOfflineQueueStore.getState().needsLogin).toBe(true);
  });

  it('no envía reportes de otro usuario con la sesión actual', async () => {
    const server = fakeServer();
    const queue = newQueue();
    await queue.enqueue({
      clientId: 'ajeno',
      tipo: 'reporte',
      texto: 'derrame',
      zonaActual: 'z3',
      autorId: 'u-otro',
    });
    const result = await queue.sync();
    expect(result.enviados).toBe(0);
    expect(server.calls).toHaveLength(0);
  });
});

// ── Persistencia ───────────────────────────────────────────────────────────

describe('persistencia en IndexedDB', () => {
  it('la cola sobrevive a un reinicio (nueva instancia que lee IndexedDB)', async () => {
    setOnline(false);
    const first = newQueue();
    await first.enqueue({ clientId: 'a', tipo: 'reporte', texto: 'uno', zonaActual: 'z3' });
    await first.enqueue({ clientId: 'b', tipo: 'emergencia', texto: 'dos', zonaActual: null });
    // Un envío a medias al cerrar la app.
    const storage = createIdbStorage(dbName);
    const [a] = (await storage.getAll()).filter((i) => i.clientId === 'a');
    await storage.put({ ...a!, estado: 'enviando' });

    // "Reinicio": se borra la memoria y otra instancia lee la misma base.
    resetOfflineQueue();
    expect(useOfflineQueueStore.getState().items).toHaveLength(0);
    const second = newQueue();
    const items = await second.load();

    expect(items.map((i) => i.clientId)).toEqual(['b', 'a']); // emergencia primero
    expect(items.find((i) => i.clientId === 'a')?.estado).toBe('pendiente');
    expect(useOfflineQueueStore.getState().items).toHaveLength(2);
    expect(fakeIdb.openDB).toHaveBeenCalledWith(dbName, 1, expect.anything());
  });

  it('encolar dos veces el mismo `clientId` no duplica', async () => {
    const queue = newQueue();
    setOnline(false);
    await queue.enqueue({ clientId: 'a', tipo: 'reporte', texto: 'uno', zonaActual: 'z3' });
    await queue.enqueue({ clientId: 'a', tipo: 'reporte', texto: 'uno', zonaActual: 'z3' });
    expect(await createIdbStorage(dbName).getAll()).toHaveLength(1);
  });
});
