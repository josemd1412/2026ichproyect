/**
 * `GET /api/health` y registro de comprobaciones de salud.
 *
 * Punto de extensión: otros módulos registran su comprobación con el decorador `app.health`.
 *   - BE3 (llm-gateway): app.health.register('llm', async () => (await provider.ping()) ? 'ok' : 'down');
 *   - B4 (persistence):  app.health.register('db', async () => { await prisma.$queryRaw`SELECT 1`; return 'ok'; });
 * Mientras nadie registre una comprobación, el componente responde "unknown".
 */
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { LlmProviderName } from '../config/env';

export const COMPONENT_STATUSES = ['ok', 'down', 'unknown'] as const;
export type ComponentStatus = (typeof COMPONENT_STATUSES)[number];
export type HealthComponent = 'llm' | 'db';
export type HealthCheck = () => ComponentStatus | Promise<ComponentStatus>;

/** Tiempo máximo por comprobación; si se excede, el componente se reporta como "down". */
export const HEALTH_CHECK_TIMEOUT_MS = 3000;

export interface HealthRegistry {
  /** Registra (o reemplaza) la comprobación de un componente. */
  register(component: HealthComponent, check: HealthCheck): void;
  /** Ejecuta la comprobación de un componente; nunca lanza. */
  run(component: HealthComponent): Promise<ComponentStatus>;
}

declare module 'fastify' {
  interface FastifyInstance {
    health: HealthRegistry;
  }
}

export const healthResponseSchema = z.object({
  status: z.enum(['ok', 'degraded']),
  llm: z.object({
    provider: z.string(),
    status: z.enum(COMPONENT_STATUSES),
  }),
  db: z.enum(COMPONENT_STATUSES),
});

export function createHealthRegistry(timeoutMs = HEALTH_CHECK_TIMEOUT_MS): HealthRegistry {
  const checks = new Map<HealthComponent, HealthCheck>();
  return {
    register(component, check) {
      checks.set(component, check);
    },
    async run(component) {
      const check = checks.get(component);
      if (!check) return 'unknown';
      let timer: NodeJS.Timeout | undefined;
      const timeout = new Promise<ComponentStatus>((resolve) => {
        timer = setTimeout(() => resolve('down'), timeoutMs);
      });
      try {
        return await Promise.race([Promise.resolve().then(check), timeout]);
      } catch {
        return 'down';
      } finally {
        clearTimeout(timer);
      }
    },
  };
}

/** Decora la instancia raíz con `health` (debe llamarse antes de registrar los módulos). */
export function registerHealthRegistry(app: FastifyInstance): HealthRegistry {
  const registry = createHealthRegistry();
  app.decorate('health', registry);
  return registry;
}

/** Ruta `GET /health` (se monta bajo el prefijo `/api`). Pública. */
export function healthRoutes(llmProvider: LlmProviderName) {
  return async function (app: FastifyInstance): Promise<void> {
    app
      .withTypeProvider<ZodTypeProvider>()
      .get('/health', { schema: { response: { 200: healthResponseSchema } } }, async () => {
        const [llm, db] = await Promise.all([app.health.run('llm'), app.health.run('db')]);
        const status: 'ok' | 'degraded' = llm === 'down' || db === 'down' ? 'degraded' : 'ok';
        return { status, llm: { provider: llmProvider, status: llm }, db };
      });
  };
}
