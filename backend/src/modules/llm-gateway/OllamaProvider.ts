/**
 * Adaptador Ollama (modelo local, D6): `POST /api/chat` con `format` = JSON Schema,
 * temperatura 0 (RNF-18) y `keep_alive` largo para no recargar el modelo entre reportes.
 * Usa `fetch` directamente (inyectable en los tests) para controlar el AbortController.
 */
import type { CompleteJsonInput, LlmProvider } from './LlmProvider';
import { DEFAULT_LLM_TIMEOUT_MS } from './LlmProvider';
import { LlmProviderError } from './errors';
import { parseJson, withTimeout } from './timeout';

export const DEFAULT_OLLAMA_MODEL = 'qwen2.5:3b';
/** Mantiene el modelo cargado en memoria 30 min tras la última llamada. */
export const OLLAMA_KEEP_ALIVE = '30m';
/** Tope de tokens generados: un TriageResult cabe holgado en ~300 tokens. */
export const OLLAMA_NUM_PREDICT = 512;
const HEALTH_TIMEOUT_MS = 2000;

export interface OllamaProviderOptions {
  baseUrl: string;
  model?: string;
  /** `fetch` inyectable (tests). */
  fetch?: typeof fetch;
}

interface OllamaChatResponse {
  message?: { content?: string };
  error?: string;
}

export class OllamaProvider implements LlmProvider {
  readonly name = 'ollama' as const;
  readonly model: string;
  private readonly baseUrl: string;
  private readonly fetchFn: typeof fetch;

  constructor(options: OllamaProviderOptions) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, '');
    this.model = options.model ?? DEFAULT_OLLAMA_MODEL;
    this.fetchFn = options.fetch ?? fetch;
  }

  completeJson(input: CompleteJsonInput): Promise<unknown> {
    const timeoutMs = input.timeoutMs ?? DEFAULT_LLM_TIMEOUT_MS;
    return withTimeout(this.name, timeoutMs, async (signal) => {
      const res = await this.fetchFn(`${this.baseUrl}/api/chat`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        signal,
        body: JSON.stringify({
          model: this.model,
          stream: false,
          format: input.jsonSchema,
          keep_alive: OLLAMA_KEEP_ALIVE,
          options: { temperature: 0, num_predict: OLLAMA_NUM_PREDICT },
          messages: [
            { role: 'system', content: input.system },
            { role: 'user', content: input.user },
          ],
        }),
      });
      const body = (await res.json().catch(() => ({}))) as OllamaChatResponse;
      if (!res.ok) {
        throw new LlmProviderError(
          `Ollama respondió ${res.status}: ${body.error ?? 'sin detalle'}`,
          this.name,
        );
      }
      const content = body.message?.content;
      if (typeof content !== 'string') {
        throw new LlmProviderError('Ollama devolvió una respuesta sin contenido', this.name);
      }
      return parseJson(this.name, content);
    });
  }

  /** Comprueba `/api/tags` y que el modelo configurado esté descargado. */
  async health(): Promise<boolean> {
    try {
      const res = await this.fetchFn(`${this.baseUrl}/api/tags`, {
        signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS),
      });
      if (!res.ok) return false;
      const body = (await res.json()) as { models?: { name?: string; model?: string }[] };
      const wanted = this.model.includes(':') ? this.model : `${this.model}:latest`;
      return (body.models ?? []).some((m) => m.name === wanted || m.model === wanted);
    } catch {
      return false;
    }
  }
}
