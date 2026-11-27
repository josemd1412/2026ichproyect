/**
 * Fábrica de proveedores LLM (arquitectura §5, RF-23): el único punto que lee
 * `LLM_PROVIDER` y `LLM_MODEL`. Cambiar el proveedor no toca el código de negocio.
 */
import { z } from 'zod';
import { LLM_PROVIDERS, type AppConfig } from '../../config/env';
import { AnthropicProvider } from './AnthropicProvider';
import type { LlmProvider } from './LlmProvider';
import { MockProvider } from './MockProvider';
import { DEFAULT_OLLAMA_MODEL, OllamaProvider } from './OllamaProvider';

export type LlmConfig = Pick<AppConfig, 'LLM_PROVIDER' | 'OLLAMA_URL'> &
  Partial<Pick<AppConfig, 'LLM_MODEL' | 'ANTHROPIC_API_KEY'>>;

export function createLlmProvider(config: LlmConfig): LlmProvider {
  switch (config.LLM_PROVIDER) {
    case 'anthropic':
      return new AnthropicProvider({ apiKey: config.ANTHROPIC_API_KEY, model: config.LLM_MODEL });
    case 'ollama':
      // Un nombre sin ":" (por ejemplo, un modelo de Claude) no es un tag de Ollama.
      return new OllamaProvider({
        baseUrl: config.OLLAMA_URL,
        model: config.LLM_MODEL?.includes(':') ? config.LLM_MODEL : DEFAULT_OLLAMA_MODEL,
      });
    case 'mock':
      return new MockProvider();
  }
}

const llmEnvSchema = z.object({
  LLM_PROVIDER: z.enum(LLM_PROVIDERS).default('mock'),
  LLM_MODEL: z.string().min(1).optional(),
  ANTHROPIC_API_KEY: z.string().min(1).optional(),
  OLLAMA_URL: z.url().default('http://localhost:11434'),
});

/**
 * Lee solo las variables del LLM (mismas reglas y valores por defecto que `config/env.ts`).
 * Lo usa el plugin, que el registro automático de módulos carga sin opciones.
 */
export function llmConfigFromEnv(source: NodeJS.ProcessEnv = process.env): LlmConfig {
  const cleaned = Object.fromEntries(
    Object.entries(source).filter(([, v]) => v !== undefined && v.trim() !== ''),
  );
  return llmEnvSchema.parse(cleaned);
}
