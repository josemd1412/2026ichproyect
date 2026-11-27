/** Interfaz pública del módulo llm-gateway (arquitectura §5 y §9). */
export type { CompleteJsonInput, LlmProvider, LlmProviderName } from './LlmProvider';
export { DEFAULT_LLM_TIMEOUT_MS } from './LlmProvider';
export { LlmProviderError, LlmTimeoutError } from './errors';
export { createLlmProvider, llmConfigFromEnv, type LlmConfig } from './factory';
export { MockProvider, mockTriage, type MockProviderOptions } from './MockProvider';
export { OllamaProvider, DEFAULT_OLLAMA_MODEL } from './OllamaProvider';
export {
  AnthropicProvider,
  DEFAULT_ANTHROPIC_MODEL,
  resolveAnthropicModel,
} from './AnthropicProvider';
export type { LlmGatewayOptions } from './routes';
