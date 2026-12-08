/**
 * Modo offline (FE6; HU-10, RF-20, RNF-06, CU-13): cola en IndexedDB, clasificación por reglas sin
 * red y sincronización al volver la señal.
 */
export {
  createOfflineQueue,
  defaultOfflineDeps,
  EMERGENCY_RETRY_MS,
  getOfflineQueue,
  holdQueued,
  releaseQueued,
  isOfflineFailure,
  resetOfflineQueue,
  RETRY_BASE_MS,
  RETRY_MAX_MS,
  setOfflineQueue,
  sortQueue,
  startOfflineSync,
  SW_SYNC_MESSAGE,
  SYNC_TAG,
  useOfflineQueueStore,
} from './queue';
export type { OfflineQueue, OfflineQueueDeps, OfflineQueueState } from './queue';
export {
  draftOrQueue,
  emergencyOrQueue,
  isQueuedOffline,
  OFFLINE_NO_ZONE_ID,
  queueOfflineDraft,
} from './offlineDraft';
export type { DraftBody, OfflineZone, OfflineZoneHints } from './offlineDraft';
export { createIdbStorage, createMemoryStorage, OFFLINE_DB_NAME, QUEUE_STORE } from './storage';
export { useOfflineQueue } from './useOfflineQueue';
export type { OfflineQueueView } from './useOfflineQueue';
export { PendingReports, PendingTag } from './PendingReports';
export {
  LOGIN_TO_SEND_MESSAGE,
  OFFLINE_EMERGENCY_HINT,
  OFFLINE_GENERIC_STEP,
  OFFLINE_SAVED_MESSAGE,
  PENDING_LABEL,
  pendingCountLabel,
  SYNCED_ONE_MESSAGE,
  syncedMessage,
} from './copy';
export type {
  NewQueueItem,
  QueueItem,
  QueueItemKind,
  QueueItemState,
  QueueStorage,
  SyncResult,
} from './types';
