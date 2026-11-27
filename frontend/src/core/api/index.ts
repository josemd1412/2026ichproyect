import { getAuthToken, useSessionStore } from '../store/sessionStore';
import { createApiClient } from './client';
import type { ApiClient } from './client';

export { createApiClient } from './client';
export type { ApiClient, ApiClientOptions, CallOptions } from './client';
export {
  ApiRequestError,
  NETWORK_MESSAGE,
  friendlyMessageForStatus,
  toFriendlyMessage,
} from './errors';

/**
 * Cliente de la app: toma el token del *store* de sesión y, si el servidor responde 401 a una
 * petición con token, cierra la sesión como vencida (la app vuelve a P01).
 */
export const api: ApiClient = createApiClient({
  getToken: getAuthToken,
  onUnauthorized: () => useSessionStore.getState().endSession('expired'),
});
