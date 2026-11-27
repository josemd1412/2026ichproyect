/**
 * Error de la API listo para mostrar: `mensaje` siempre es una frase amable en español (RNF-10),
 * y `detalles` conserva los datos del backend (`intentosRestantes`, `segundosRestantes`, `ofrecerQr`…).
 */
export class ApiRequestError extends Error {
  readonly status: number;
  /** Código estable del backend (`pin_no_coincide`, `pin_en_pausa`…) o uno local (`sin_conexion`). */
  readonly code: string;
  /** Frase amable para la pantalla. */
  readonly mensaje: string;
  readonly detalles: unknown;

  constructor(init: {
    status: number;
    code: string;
    mensaje: string;
    detalles?: unknown;
    cause?: unknown;
  }) {
    super(init.mensaje, init.cause !== undefined ? { cause: init.cause } : undefined);
    this.name = 'ApiRequestError';
    this.status = init.status;
    this.code = init.code;
    this.mensaje = init.mensaje;
    this.detalles = init.detalles;
  }

  /** Lee un número de `detalles` (por ejemplo `intentosRestantes`). */
  detailNumber(key: string): number | null {
    const value = (this.detalles as Record<string, unknown> | null | undefined)?.[key];
    return typeof value === 'number' ? value : null;
  }

  /** Lee un booleano de `detalles` (por ejemplo `ofrecerQr`). */
  detailFlag(key: string): boolean {
    return (this.detalles as Record<string, unknown> | null | undefined)?.[key] === true;
  }
}

export const NETWORK_MESSAGE =
  'No pudimos conectar con el servidor. Revisa tu señal e inténtalo de nuevo.';

/** Mensaje amable cuando la respuesta no trae un `ApiError` reconocible. */
export function friendlyMessageForStatus(status: number): string {
  if (status === 401) return 'Tu sesión terminó. Vuelve a ingresar con tu PIN o tu QR.';
  if (status === 403) return 'Tu perfil no tiene acceso a esta acción.';
  if (status === 404) return 'No encontramos lo que buscabas.';
  if (status === 429)
    return 'Recibimos muchos intentos seguidos. Espera un momento y vuelve a intentarlo.';
  if (status >= 500) return 'El servidor está ocupado. Inténtalo de nuevo en un momento.';
  return 'No pudimos completar la acción. Inténtalo de nuevo.';
}

/** Convierte cualquier valor lanzado en un mensaje amable para la pantalla. */
export function toFriendlyMessage(error: unknown): string {
  if (error instanceof ApiRequestError) return error.mensaje;
  return 'No pudimos completar la acción. Inténtalo de nuevo.';
}
