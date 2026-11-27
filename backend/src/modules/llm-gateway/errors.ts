/** Errores tipados del gateway LLM. BE6 los usa para decidir el respaldo por reglas. */
import type { LlmProviderName } from '../../config/env';

/** Error de red, de respuesta del proveedor o de formato (JSON inválido). */
export class LlmProviderError extends Error {
  override name = 'LlmProviderError';
  readonly provider: LlmProviderName;

  constructor(message: string, provider: LlmProviderName, options?: { cause?: unknown }) {
    super(message, options);
    this.provider = provider;
  }
}

/** La llamada superó el tiempo máximo (`timeoutMs`). */
export class LlmTimeoutError extends LlmProviderError {
  override name = 'LlmTimeoutError';
  readonly timeoutMs: number;

  constructor(provider: LlmProviderName, timeoutMs: number) {
    super(`El proveedor LLM "${provider}" no respondió en ${timeoutMs} ms`, provider);
    this.timeoutMs = timeoutMs;
  }
}
