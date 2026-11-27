/**
 * Plugin del gateway LLM (sin rutas HTTP): decora `app.llm` con el proveedor configurado
 * y registra la comprobación `llm` en `GET /api/health`.
 *
 * Se marca con `skip-override` (lo mismo que hace `fastify-plugin`) para que el decorador sea
 * visible en los módulos hermanos que se registran después (BE6, triage).
 */
import type { FastifyInstance } from 'fastify';
import { createLlmProvider, llmConfigFromEnv, type LlmConfig } from './factory';
import type { LlmProvider } from './LlmProvider';

declare module 'fastify' {
  interface FastifyInstance {
    llm: LlmProvider;
  }
}

export interface LlmGatewayOptions {
  /** Proveedor ya construido (tests). */
  provider?: LlmProvider;
  /** Configuración del LLM; por defecto se lee de `process.env`. */
  config?: LlmConfig;
}

async function llmGateway(app: FastifyInstance, options: LlmGatewayOptions = {}): Promise<void> {
  const provider = options.provider ?? createLlmProvider(options.config ?? llmConfigFromEnv());
  app.decorate('llm', provider);
  app.health.register('llm', async () => ((await provider.health()) ? 'ok' : 'down'));
  app.log.info({ provider: provider.name, model: provider.model }, 'Gateway LLM listo');
}

(llmGateway as unknown as Record<symbol, boolean>)[Symbol.for('skip-override')] = true;

export default llmGateway;
