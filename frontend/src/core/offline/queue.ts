import { create } from 'zustand';
import { api as defaultApi, ApiRequestError } from '../api';
import type { ApiClient } from '../api';
import { vibrate } from '../feedback';
import type { VibrationPattern } from '../feedback';
import { getAuthToken, useSessionStore } from '../store/sessionStore';
import { getSpeechOutput } from '../voice';
import { syncedMessage } from './copy';
import { createIdbStorage } from './storage';
import type { NewQueueItem, QueueItem, QueueStorage, SyncResult } from './types';

/**
 * Motor de la cola offline (FE6, CU-13).
 *
 * - `enqueue` guarda en IndexedDB y actualiza el contador.
 * - `sync` envía en orden, **las emergencias primero** (`POST /api/reports/emergency`); los reportes
 *   con `draft` (mismo `clientId`, idempotente en BE7) y luego `confirm`. El LLM reclasifica en el
 *   servidor. Al terminar: doble vibración y "Tu reporte ya fue enviado.".
 * - `start` sincroniza con el evento `online`, al iniciar sesión, con *Background Sync* (mensaje del
 *   *service worker*) y con reintentos de espera exponencial (máx. 8 s, para cumplir ≤ 10 s tras
 *   reconectar, HU-10 criterio 3). Con una emergencia en cola se reintenta cada 3 s (CU-04 3a).
 * - Si el token venció (401) o no hay sesión, conserva la cola y marca `necesitaSesion` (CU-13 2a).
 */

export const RETRY_BASE_MS = 1000;
export const RETRY_MAX_MS = 8000;
export const EMERGENCY_RETRY_MS = 3000;
/** Etiqueta de *Background Sync* (la escucha `public/sw-sync.js`). */
export const SYNC_TAG = 'safemine-cola';
export const SW_SYNC_MESSAGE = 'safemine:sync';

export interface OfflineQueueState {
  items: QueueItem[];
  syncing: boolean;
  /** La cola espera un inicio de sesión para enviarse. */
  needsLogin: boolean;
  /** Ya se leyó IndexedDB al menos una vez. */
  loaded: boolean;
}

const INITIAL_STATE: OfflineQueueState = {
  items: [],
  syncing: false,
  needsLogin: false,
  loaded: false,
};

export const useOfflineQueueStore = create<OfflineQueueState>()(() => ({ ...INITIAL_STATE }));

export interface OfflineQueueDeps {
  storage: QueueStorage;
  api: ApiClient;
  vibrate: (pattern: VibrationPattern) => void;
  speak: (texto: string) => void;
  isOnline: () => boolean;
  hasToken: () => boolean;
  getUserId: () => string | null;
  now: () => number;
}

export function defaultOfflineDeps(): OfflineQueueDeps {
  return {
    storage: createIdbStorage(),
    api: defaultApi,
    vibrate: (pattern) => void vibrate(pattern),
    speak: (texto) => void getSpeechOutput().speak(texto),
    isOnline: () => typeof navigator === 'undefined' || navigator.onLine !== false,
    hasToken: () => !!getAuthToken(),
    getUserId: () => useSessionStore.getState().user?.id ?? null,
    now: () => Date.now(),
  };
}

/** Emergencias primero; después, en el orden en que se dijeron. */
export function sortQueue(items: readonly QueueItem[]): QueueItem[] {
  return [...items].sort((a, b) => {
    if (a.tipo !== b.tipo) return a.tipo === 'emergencia' ? -1 : 1;
    return a.orden - b.orden;
  });
}

/** El fallo es de red (`fetch` rechazado): reintentar más tarde. */
export function isOfflineFailure(failure: unknown): boolean {
  return failure instanceof ApiRequestError && failure.code === 'sin_conexion';
}

function isRetryable(failure: unknown): boolean {
  if (!(failure instanceof ApiRequestError)) return true;
  return (
    failure.status === 0 ||
    failure.status === 408 ||
    failure.status === 429 ||
    failure.status >= 500
  );
}

export interface OfflineQueue {
  /** Lee IndexedDB y publica la cola en el *store* (al abrir la app). */
  load(): Promise<QueueItem[]>;
  enqueue(item: NewQueueItem): Promise<QueueItem>;
  remove(clientId: string): Promise<void>;
  sync(): Promise<SyncResult>;
  /** Escucha la red, la sesión y el *service worker*. Devuelve la función para detenerse. */
  start(): () => void;
  stop(): void;
  /** Milisegundos hasta el próximo reintento programado, o `null`. */
  nextRetryIn(): number | null;
}

/**
 * Elementos que otra parte de la app está enviando (la emergencia con P06 abierta): la cola los
 * guarda pero no los envía. Al recargar la app el conjunto está vacío y se envían solos.
 */
const held = new Set<string>();
export const holdQueued = (clientId: string) => void held.add(clientId);
export const releaseQueued = (clientId: string) => void held.delete(clientId);

export function createOfflineQueue(partial: Partial<OfflineQueueDeps> = {}): OfflineQueue {
  const deps: OfflineQueueDeps = { ...defaultOfflineDeps(), ...partial };
  let inFlight: Promise<SyncResult> | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let timerDelay: number | null = null;
  let cleanup: (() => void) | null = null;

  async function publish(): Promise<QueueItem[]> {
    const items = sortQueue(await deps.storage.getAll());
    useOfflineQueueStore.setState({ items, loaded: true });
    return items;
  }

  function mine(items: readonly QueueItem[]): QueueItem[] {
    const userId = deps.getUserId();
    return items.filter((i) => i.autorId === null || i.autorId === userId);
  }

  function clearTimer() {
    if (timer !== null) clearTimeout(timer);
    timer = null;
    timerDelay = null;
  }

  function schedule(items: readonly QueueItem[]) {
    clearTimer();
    const waiting = mine(items).filter((i) => i.estado !== 'rechazado' && !held.has(i.clientId));
    if (waiting.length === 0 || !cleanup) return;
    const head = waiting[0]!;
    const delay =
      head.tipo === 'emergencia'
        ? EMERGENCY_RETRY_MS
        : Math.min(RETRY_MAX_MS, RETRY_BASE_MS * 2 ** Math.max(0, head.intentos - 1));
    timerDelay = delay;
    timer = setTimeout(() => {
      timer = null;
      timerDelay = null;
      void sync();
    }, delay);
  }

  async function sendOne(item: QueueItem): Promise<void> {
    if (item.tipo === 'emergencia') {
      await deps.api.call('emergency', {
        body: { texto: item.texto, zonaActual: item.zonaActual },
      });
      return;
    }
    // Mismo `clientId`: si el borrador ya existía (reintento), el servidor devuelve el mismo.
    const draft = await deps.api.call('createDraft', {
      body: { texto: item.texto, clientId: item.clientId, zonaActual: item.zonaActual },
    });
    if (draft.report.estado === 'BORRADOR') {
      await deps.api.call('confirmReport', { params: { id: draft.report.id }, body: {} });
    }
  }

  async function runSync(): Promise<SyncResult> {
    let items = await publish();
    const eligible = () =>
      mine(items).filter((i) => i.estado !== 'rechazado' && !held.has(i.clientId));
    if (eligible().length === 0) {
      useOfflineQueueStore.setState({ needsLogin: false });
      return { enviados: 0, restantes: items.length, necesitaSesion: false };
    }
    if (!deps.hasToken()) {
      useOfflineQueueStore.setState({ needsLogin: true });
      return { enviados: 0, restantes: items.length, necesitaSesion: true };
    }
    if (!deps.isOnline()) {
      schedule(items);
      return { enviados: 0, restantes: items.length, necesitaSesion: false };
    }

    useOfflineQueueStore.setState({ syncing: true, needsLogin: false });
    let enviados = 0;
    let necesitaSesion = false;
    try {
      for (const item of eligible()) {
        await deps.storage.put({ ...item, estado: 'enviando' });
        try {
          await sendOne(item);
          await deps.storage.delete(item.clientId);
          enviados += 1;
        } catch (failure) {
          if (failure instanceof ApiRequestError && failure.status === 401) {
            await deps.storage.put({ ...item, estado: 'pendiente' });
            necesitaSesion = true;
            break;
          }
          if (isRetryable(failure)) {
            // Se detiene para conservar el orden: lo siguiente espera a este.
            await deps.storage.put({ ...item, estado: 'pendiente', intentos: item.intentos + 1 });
            break;
          }
          // 4xx que reintentar no arregla: se conserva y se sigue con el resto.
          await deps.storage.put({ ...item, estado: 'rechazado', intentos: item.intentos + 1 });
        }
      }
    } finally {
      items = await publish();
      useOfflineQueueStore.setState({ syncing: false, needsLogin: necesitaSesion });
    }

    if (enviados > 0) {
      deps.vibrate('doble');
      deps.speak(syncedMessage(enviados));
    }
    if (!necesitaSesion) schedule(items);
    else clearTimer();
    return { enviados, restantes: items.length, necesitaSesion };
  }

  function sync(reload = false): Promise<SyncResult> {
    if (inFlight) return inFlight;
    inFlight = (reload ? load().then(runSync) : runSync()).finally(() => {
      inFlight = null;
    });
    return inFlight;
  }

  async function enqueue(input: NewQueueItem): Promise<QueueItem> {
    const current = await deps.storage.getAll();
    const existing = current.find((i) => i.clientId === input.clientId);
    if (existing) return existing;
    const item: QueueItem = {
      clientId: input.clientId,
      tipo: input.tipo,
      texto: input.texto,
      zonaActual: input.zonaActual,
      creadoEn: new Date(deps.now()).toISOString(),
      intentos: 0,
      estado: 'pendiente',
      autorId: input.autorId ?? deps.getUserId(),
      orden: current.reduce((max, i) => Math.max(max, i.orden), 0) + 1,
    };
    await deps.storage.put(item);
    const items = await publish();
    schedule(items);
    void registerBackgroundSync();
    return item;
  }

  async function remove(clientId: string): Promise<void> {
    await deps.storage.delete(clientId);
    const items = await publish();
    schedule(items);
  }

  async function load(): Promise<QueueItem[]> {
    const stored = await deps.storage.getAll();
    // Un envío que quedó a medias al cerrar la app vuelve a pendiente (no se duplica: clientId).
    await Promise.all(
      stored
        .filter((i) => i.estado === 'enviando')
        .map((i) => deps.storage.put({ ...i, estado: 'pendiente' })),
    );
    return publish();
  }

  function start(): () => void {
    if (cleanup) return cleanup;
    const onOnline = () => {
      clearTimer();
      void sync();
    };
    const onMessage = (event: MessageEvent) => {
      if ((event.data as { type?: string } | null)?.type === SW_SYNC_MESSAGE) void sync();
    };
    let lastToken = deps.hasToken();
    const unsubscribeSession = useSessionStore.subscribe(() => {
      const hasToken = deps.hasToken();
      if (hasToken && !lastToken) void sync();
      lastToken = hasToken;
    });
    if (typeof window !== 'undefined') window.addEventListener('online', onOnline);
    const sw = typeof navigator !== 'undefined' ? navigator.serviceWorker : undefined;
    sw?.addEventListener('message', onMessage);

    cleanup = () => {
      if (typeof window !== 'undefined') window.removeEventListener('online', onOnline);
      sw?.removeEventListener('message', onMessage);
      unsubscribeSession();
      clearTimer();
      cleanup = null;
    };
    const stopFn = cleanup;
    void sync(true);
    return stopFn;
  }

  return {
    load,
    enqueue,
    remove,
    sync: () => sync(),
    start,
    stop: () => cleanup?.(),
    nextRetryIn: () => timerDelay,
  };
}

/** Pide al navegador un *Background Sync* donde exista (Chrome Android). Si no, no hace nada. */
async function registerBackgroundSync(): Promise<void> {
  try {
    if (typeof navigator === 'undefined' || !navigator.serviceWorker) return;
    const registration = (await navigator.serviceWorker.ready) as ServiceWorkerRegistration & {
      sync?: { register(tag: string): Promise<void> };
    };
    await registration.sync?.register(SYNC_TAG);
  } catch {
    // Sin Background Sync: quedan el evento `online` y los reintentos.
  }
}

// ── Instancia de la app ────────────────────────────────────────────────────

let instance: OfflineQueue | null = null;

export function getOfflineQueue(): OfflineQueue {
  if (!instance) instance = createOfflineQueue();
  return instance;
}

/** Reemplaza la instancia de la app (tests). */
export function setOfflineQueue(queue: OfflineQueue | null): void {
  instance?.stop();
  instance = queue;
}

/** Vuelve al estado inicial (tests). */
export function resetOfflineQueue(): void {
  setOfflineQueue(null);
  useOfflineQueueStore.setState({ ...INITIAL_STATE });
}

/** Arranca la cola al abrir la app (lo llama `main.tsx`). */
export function startOfflineSync(): () => void {
  return getOfflineQueue().start();
}
