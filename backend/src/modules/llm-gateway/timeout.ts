/** Utilidades compartidas por los adaptadores: tiempo máximo con AbortController y parseo de JSON. */
import type { LlmProviderName } from '../../config/env';
import { LlmProviderError, LlmTimeoutError } from './errors';

/**
 * Ejecuta `task` con un `AbortSignal` que se aborta a los `timeoutMs`.
 * Si se excede el tiempo lanza `LlmTimeoutError` (aunque el cliente ignore la señal);
 * cualquier otro error se envuelve en `LlmProviderError`.
 */
export async function withTimeout<T>(
  provider: LlmProviderName,
  timeoutMs: number,
  task: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  const controller = new AbortController();
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new LlmTimeoutError(provider, timeoutMs));
    }, timeoutMs);
  });
  try {
    return await Promise.race([task(controller.signal), timeout]);
  } catch (error) {
    if (error instanceof LlmProviderError) throw error;
    if (controller.signal.aborted) throw new LlmTimeoutError(provider, timeoutMs);
    const detail = error instanceof Error ? error.message : String(error);
    throw new LlmProviderError(
      `Fallo al llamar al proveedor LLM "${provider}": ${detail}`,
      provider,
      { cause: error },
    );
  } finally {
    clearTimeout(timer);
  }
}

/** Parsea el texto del modelo como JSON; si no es JSON válido lanza `LlmProviderError`. */
export function parseJson(provider: LlmProviderName, text: string): unknown {
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new LlmProviderError(
      `El proveedor LLM "${provider}" devolvió un JSON inválido: ${text.slice(0, 200)}`,
      provider,
      { cause: error },
    );
  }
}
