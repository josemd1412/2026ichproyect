/**
 * Configuración del backend: lee las variables de entorno y las valida con Zod.
 * Si falta algo obligatorio o un valor no es válido, lanza un error con un mensaje en español.
 */
import { z } from 'zod';

export const LLM_PROVIDERS = ['anthropic', 'ollama', 'mock'] as const;
export type LlmProviderName = (typeof LLM_PROVIDERS)[number];

const DEFAULT_JWT_SECRET = 'cambia-esto';

const envSchema = z
  .object({
    NODE_ENV: z
      .enum(['development', 'production', 'test'], {
        error: 'debe ser development, production o test',
      })
      .default('development'),
    HOST: z.string().min(1).default('0.0.0.0'),
    PORT: z.coerce
      .number({ error: 'debe ser un número' })
      .int('debe ser un número entero')
      .min(1, 'debe estar entre 1 y 65535')
      .max(65535, 'debe estar entre 1 y 65535')
      .default(3000),
    LLM_PROVIDER: z
      .enum(LLM_PROVIDERS, { error: 'debe ser anthropic, ollama o mock (RF-23)' })
      .default('mock'),
    LLM_MODEL: z.string().min(1).optional(),
    ANTHROPIC_API_KEY: z.string().min(1).optional(),
    OLLAMA_URL: z.url({ error: 'debe ser una URL válida' }).default('http://localhost:11434'),
    JWT_SECRET: z.string({
      error: (issue) =>
        issue.input === undefined
          ? 'falta la variable obligatoria (secreto para firmar los JWT)'
          : 'debe ser texto',
    }),
    DATABASE_URL: z.string({
      error: (issue) =>
        issue.input === undefined
          ? 'falta la variable obligatoria (por ejemplo postgresql://safemine@127.0.0.1:5433/safemine)'
          : 'debe ser texto',
    }),
  })
  .superRefine((env, ctx) => {
    if (env.LLM_PROVIDER === 'anthropic' && !env.ANTHROPIC_API_KEY) {
      ctx.addIssue({
        code: 'custom',
        path: ['ANTHROPIC_API_KEY'],
        message: 'es obligatoria cuando LLM_PROVIDER=anthropic',
      });
    }
    if (env.NODE_ENV === 'production' && env.JWT_SECRET === DEFAULT_JWT_SECRET) {
      ctx.addIssue({
        code: 'custom',
        path: ['JWT_SECRET'],
        message: 'en producción no puede quedar con el valor de ejemplo "cambia-esto"',
      });
    }
  });

export type AppConfig = z.infer<typeof envSchema>;

/** Error de configuración con la lista de problemas encontrados. */
export class ConfigError extends Error {
  override name = 'ConfigError';
}

/**
 * Valida un objeto de variables de entorno (por defecto `process.env`).
 * Las cadenas vacías se tratan como variables no definidas (por ejemplo `ANTHROPIC_API_KEY=`).
 */
export function loadConfig(source: NodeJS.ProcessEnv = process.env): AppConfig {
  const cleaned = Object.fromEntries(
    Object.entries(source).filter(([, value]) => value !== undefined && value.trim() !== ''),
  );
  const result = envSchema.safeParse(cleaned);
  if (!result.success) {
    const lines = result.error.issues.map(
      (issue) => `  - ${issue.path.join('.') || '(raíz)'}: ${issue.message}`,
    );
    throw new ConfigError(
      [
        'Configuración inválida del backend:',
        ...lines,
        'Revisa el archivo .env (puedes partir de .env.example).',
      ].join('\n'),
    );
  }
  return result.data;
}
