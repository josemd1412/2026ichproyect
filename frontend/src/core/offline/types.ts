/**
 * Tipos de la cola offline (FE6, HU-10, RF-20, CU-13).
 *
 * Cada elemento es un reporte (o una emergencia) dicho sin señal. Se guarda en IndexedDB y se
 * envía al volver la conexión con el mismo `clientId`, que el backend usa para no duplicar (BE7).
 */

export type QueueItemKind = 'reporte' | 'emergencia';

/**
 * - `pendiente`: espera la conexión.
 * - `enviando`: hay un envío en curso (al reabrir la app vuelve a `pendiente`).
 * - `rechazado`: el servidor lo rechazó por un motivo que reintentar no arregla; se conserva.
 */
export type QueueItemState = 'pendiente' | 'enviando' | 'rechazado';

export interface QueueItem {
  clientId: string;
  tipo: QueueItemKind;
  texto: string;
  /** Zona de la sala del operario al reportar (la misma que va en `DraftRequest.zonaActual`). */
  zonaActual: string | null;
  /** ISO 8601. */
  creadoEn: string;
  intentos: number;
  estado: QueueItemState;
  /** Usuario que lo dictó: solo se envía con su propia sesión. */
  autorId: string | null;
  /** Orden de llegada (desempata reportes creados en el mismo milisegundo). */
  orden: number;
}

export interface NewQueueItem {
  clientId: string;
  tipo: QueueItemKind;
  texto: string;
  zonaActual: string | null;
  autorId?: string | null;
}

/** Almacenamiento de la cola (IndexedDB en la app; en memoria si IndexedDB no está disponible). */
export interface QueueStorage {
  getAll(): Promise<QueueItem[]>;
  put(item: QueueItem): Promise<void>;
  delete(clientId: string): Promise<void>;
}

export interface SyncResult {
  /** Reportes y emergencias enviados en esta pasada. */
  enviados: number;
  /** Elementos que siguen en la cola (pendientes o rechazados). */
  restantes: number;
  /** La sesión venció o no hay token: la cola se conserva hasta iniciar sesión (CU-13 2a). */
  necesitaSesion: boolean;
}
