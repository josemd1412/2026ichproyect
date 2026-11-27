/**
 * Adaptador Anthropic (nube, D6): Messages API con salida estructurada
 * (`output_config.format` = JSON Schema).
 * Sin reintentos del SDK: el reintento y el respaldo por reglas los decide BE6.
 *
 * Temperatura (RNF-18): la API actual de Anthropic eliminó `temperature`/`top_p`/`top_k`
 * (el SDK 1.14 ya no los tipa y los modelos actuales responden 400 si se envían). La consistencia
 * se obtiene con la salida estructurada (JSON Schema obligatorio) y `effort: 'low'`, que además
 * reduce la latencia para el triage.
 *
 * Nota: la salida estructurada de Anthropic exige `additionalProperties: false` en los objetos
 * del esquema; `z.toJSONSchema()` de Zod 4 ya lo genera para `z.object`.
 */
import Anthropic from '@anthropic-ai/sdk';
import type { CompleteJsonInput, LlmProvider } from './LlmProvider';
import { DEFAULT_LLM_TIMEOUT_MS } from './LlmProvider';
import { LlmProviderError } from './errors';
import { parseJson, withTimeout } from './timeout';

/** Modelo rápido por defecto para el triage. */
export const DEFAULT_ANTHROPIC_MODEL = 'claude-haiku-5-5';
/** Holgado: el modelo puede pensar antes de responder (pensamiento adaptativo). */
export const ANTHROPIC_MAX_TOKENS = 4096;
const HEALTH_TIMEOUT_MS = 2000;

/** Parte del cliente del SDK que usa el adaptador (permite simularlo en los tests). */
export interface AnthropicClientLike {
  messages: {
    create(
      body: Anthropic.MessageCreateParamsNonStreaming,
      options?: { signal?: AbortSignal },
    ): PromiseLike<Anthropic.Message>;
  };
  models: {
    retrieve(
      modelId: string,
      params?: null,
      options?: { signal?: AbortSignal },
    ): PromiseLike<unknown>;
  };
}

export interface AnthropicProviderOptions {
  apiKey?: string;
  model?: string;
  /** Cliente inyectable (tests). */
  client?: AnthropicClientLike;
}

/** Si `LLM_MODEL` falta o parece un tag de Ollama (`qwen2.5:3b`), usa el modelo por defecto. */
export function resolveAnthropicModel(model: string | undefined): string {
  return !model || model.includes(':') ? DEFAULT_ANTHROPIC_MODEL : model;
}

export class AnthropicProvider implements LlmProvider {
  readonly name = 'anthropic' as const;
  readonly model: string;
  private readonly client: AnthropicClientLike;

  constructor(options: AnthropicProviderOptions) {
    this.model = resolveAnthropicModel(options.model);
    this.client = options.client ?? new Anthropic({ apiKey: options.apiKey, maxRetries: 0 });
  }

  completeJson(input: CompleteJsonInput): Promise<unknown> {
    const timeoutMs = input.timeoutMs ?? DEFAULT_LLM_TIMEOUT_MS;
    return withTimeout(this.name, timeoutMs, async (signal) => {
      const message = await this.client.messages.create(
        {
          model: this.model,
          max_tokens: ANTHROPIC_MAX_TOKENS,
          system: input.system,
          messages: [{ role: 'user', content: input.user }],
          output_config: {
            effort: 'low',
            format: { type: 'json_schema', schema: input.jsonSchema as Record<string, unknown> },
          },
        },
        { signal },
      );
      if (message.stop_reason === 'refusal') {
        throw new LlmProviderError('Anthropic rechazó la solicitud', this.name);
      }
      const text = message.content
        .filter((block): block is Anthropic.TextBlock => block.type === 'text')
        .map((block) => block.text)
        .join('');
      if (!text) {
        throw new LlmProviderError('Anthropic devolvió una respuesta sin texto', this.name);
      }
      return parseJson(this.name, text);
    });
  }

  /** Comprueba credenciales y modelo con `models.retrieve` (no genera tokens). */
  async health(): Promise<boolean> {
    try {
      await this.client.models.retrieve(this.model, null, {
        signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS),
      });
      return true;
    } catch {
      return false;
    }
  }
}
