/**
 * Punto de entrada de @safemine/shared: enums del dominio, esquemas Zod, contrato de la API REST,
 * eventos WebSocket y utilidades puras. El clasificador por reglas vive en `rules-classifier/` (BE4).
 */
export const APP_NAME = 'SafeMine Hands-Free';

export * from './domain/enums.js';
export * from './domain/report-state.js';
export * from './domain/confirmation.js';
export * from './schemas/triage.js';
export * from './schemas/entities.js';
export * from './api/schemas.js';
export * from './api/contract.js';
export * from './realtime/events.js';
export * from './rules-classifier/index.js';
