import { ApiError as ApiErrorSchema, apiContract, buildPath } from '@safemine/shared';
import type {
  EndpointBodyInput,
  EndpointDef,
  EndpointName,
  EndpointQueryInput,
  EndpointResponse,
} from '@safemine/shared';
import { ApiRequestError, friendlyMessageForStatus, NETWORK_MESSAGE } from './errors';

/**
 * Cliente HTTP tipado sobre `apiContract` (arquitectura §8).
 *
 * - El método, la ruta y los esquemas salen del contrato: `api.call('authPin', { body })`.
 * - Valida la respuesta con Zod antes de entregarla (si no coincide, lanza `ApiRequestError`).
 * - Agrega `Authorization: Bearer <token>` cuando hay sesión.
 * - Convierte cualquier `ApiError` del backend en un `ApiRequestError` con un `mensaje` amable,
 *   listo para mostrar en pantalla (sin "error" ni "inválido", RNF-10).
 */

type Params<K extends EndpointName> = (typeof apiContract)[K] extends { params: unknown }
  ? Record<string, string>
  : never;

export interface CallOptions<K extends EndpointName> {
  body?: EndpointBodyInput<K>;
  params?: Params<K>;
  query?: EndpointQueryInput<K>;
  signal?: AbortSignal;
}

export interface ApiClientOptions {
  /** Prefijo del servidor. Vacío: misma origen (el *proxy* de Vite o el backend que sirve la PWA). */
  baseUrl?: string;
  /** `fetch` inyectable; por defecto, el global en el momento de cada llamada. */
  fetch?: typeof fetch;
  /** Token JWT actual, si hay sesión. */
  getToken?: () => string | null | undefined;
  /** Se llama cuando el servidor responde 401 a una petición que llevaba token (sesión vencida). */
  onUnauthorized?: (error: ApiRequestError) => void;
}

export interface ApiClient {
  call<K extends EndpointName>(name: K, options?: CallOptions<K>): Promise<EndpointResponse<K>>;
}

function toQueryString(query: unknown): string {
  if (!query || typeof query !== 'object') return '';
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(query as Record<string, unknown>)) {
    if (value === undefined || value === null) continue;
    search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return undefined;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

export function createApiClient(options: ApiClientOptions = {}): ApiClient {
  const baseUrl = options.baseUrl ?? '';

  async function call<K extends EndpointName>(
    name: K,
    callOptions: CallOptions<K> = {},
  ): Promise<EndpointResponse<K>> {
    const def: EndpointDef = apiContract[name];
    const path = buildPath(def.path, (callOptions.params as Record<string, string>) ?? {});
    const url = `${baseUrl}${path}${toQueryString(callOptions.query)}`;

    const headers: Record<string, string> = { Accept: 'application/json' };
    const token = options.getToken?.() ?? null;
    if (token) headers.Authorization = `Bearer ${token}`;

    let body: string | undefined;
    if (callOptions.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(callOptions.body);
    }

    const doFetch = options.fetch ?? globalThis.fetch;
    let response: Response;
    try {
      response = await doFetch(url, {
        method: def.method,
        headers,
        body,
        signal: callOptions.signal,
      });
    } catch (cause) {
      throw new ApiRequestError({
        status: 0,
        code: 'sin_conexion',
        mensaje: NETWORK_MESSAGE,
        cause,
      });
    }

    const data = await readJson(response);

    if (!response.ok) {
      const parsed = ApiErrorSchema.safeParse(data);
      const error = new ApiRequestError({
        status: response.status,
        code: parsed.success ? parsed.data.error : `http_${response.status}`,
        mensaje: parsed.success ? parsed.data.mensaje : friendlyMessageForStatus(response.status),
        detalles: parsed.success ? parsed.data.detalles : undefined,
      });
      if (response.status === 401 && token) options.onUnauthorized?.(error);
      throw error;
    }

    const result = def.response.safeParse(data);
    if (!result.success) {
      throw new ApiRequestError({
        status: response.status,
        code: 'respuesta_inesperada',
        mensaje: 'Recibimos una respuesta que no esperábamos. Inténtalo de nuevo en un momento.',
        detalles: result.error.issues,
      });
    }
    return result.data as EndpointResponse<K>;
  }

  return { call };
}
