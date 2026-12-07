import { TriageResult } from '@safemine/shared';
import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { buildApp } from '../../app';
import { loadConfig } from '../../config/env';
import { AnthropicProvider, type AnthropicClientLike } from './AnthropicProvider';
import {
  createLlmProvider,
  DEFAULT_ANTHROPIC_MODEL,
  DEFAULT_OLLAMA_MODEL,
  llmConfigFromEnv,
  LlmProviderError,
  LlmTimeoutError,
  MockProvider,
  OllamaProvider,
} from './index';
import llmGateway from './routes';

const jsonSchema = z.toJSONSchema(TriageResult);
const baseInput = {
  system: 'Eres un asistente de triage.',
  user: 'Hay fuego en el nivel 3',
  jsonSchema,
};
const validTriage = {
  tipo: 'incendio',
  zona: 'nivel 3',
  ubicacion: null,
  descripcion: 'Hay fuego en el nivel 3',
  personasAfectadas: null,
  severidad: 'rojo',
  esEmergencia: false,
  confianza: 0.9,
  emocionInferida: 'apuro',
  faltantes: [],
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

/** `fetch` que nunca responde salvo que lo aborten (simula un modelo colgado). */
const hangingFetch = vi.fn(
  (_url: string | URL | Request, init?: RequestInit) =>
    new Promise<Response>((_, reject) => {
      init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
    }),
) as unknown as typeof fetch;

describe('MockProvider', () => {
  it('devuelve un TriageResult válido y determinista sin red', async () => {
    const provider = new MockProvider();
    const a = await provider.completeJson(baseInput);
    const b = await provider.completeJson(baseInput);
    expect(a).toEqual(b);
    const parsed = TriageResult.parse(a);
    expect(parsed).toMatchObject({ tipo: 'incendio', severidad: 'rojo', zona: 'nivel 3' });
    expect(parsed.faltantes).toEqual([]);
  });

  it('marca faltantes y baja confianza cuando no reconoce el riesgo ni la zona', async () => {
    const parsed = TriageResult.parse(
      await new MockProvider().completeJson({ ...baseInput, user: 'algo raro pasa' }),
    );
    expect(parsed.tipo).toBe('otro');
    expect(parsed.faltantes).toEqual(['zona', 'tipo']);
    expect(parsed.confianza).toBeLessThan(0.6);
  });

  it('detecta personas heridas como emergencia', async () => {
    const parsed = TriageResult.parse(
      await new MockProvider().completeJson({
        ...baseInput,
        user: 'Un compañero está herido en la zona B',
      }),
    );
    expect(parsed).toMatchObject({ tipo: 'persona_herida', esEmergencia: true, severidad: 'rojo' });
  });

  it('permite inyectar respuestas fijas y errores en orden', async () => {
    const provider = new MockProvider({
      responses: [{ fijo: true }, new LlmTimeoutError('mock', 10), (i: { user: string }) => i.user],
    });
    await expect(provider.completeJson(baseInput)).resolves.toEqual({ fijo: true });
    await expect(provider.completeJson(baseInput)).rejects.toBeInstanceOf(LlmTimeoutError);
    await expect(provider.completeJson(baseInput)).resolves.toBe(baseInput.user);
    // Agotadas, vuelve a la heurística.
    expect(TriageResult.safeParse(await provider.completeJson(baseInput)).success).toBe(true);
    expect(provider.calls).toHaveLength(4);
  });

  it('health() configurable', async () => {
    expect(await new MockProvider().health()).toBe(true);
    expect(await new MockProvider({ healthy: false }).health()).toBe(false);
  });
});

describe('OllamaProvider (fetch simulado)', () => {
  it('envía format con el JSON Schema, temperature 0, keep_alive y num_predict', async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse({ message: { role: 'assistant', content: JSON.stringify(validTriage) } }),
    );
    const provider = new OllamaProvider({
      baseUrl: 'http://ollama:11434/',
      model: 'qwen2.5:3b',
      fetch: fetchMock as unknown as typeof fetch,
    });
    await expect(provider.completeJson(baseInput)).resolves.toEqual(validTriage);
    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('http://ollama:11434/api/chat');
    expect(init.method).toBe('POST');
    expect(init.signal).toBeInstanceOf(AbortSignal);
    const body = JSON.parse(init.body as string);
    expect(body).toMatchObject({
      model: 'qwen2.5:3b',
      stream: false,
      format: jsonSchema,
      keep_alive: '30m',
      options: { temperature: 0, num_predict: 512 },
      messages: [
        { role: 'system', content: baseInput.system },
        { role: 'user', content: baseInput.user },
      ],
    });
  });

  it('lanza LlmTimeoutError si supera timeoutMs y aborta la petición', async () => {
    const provider = new OllamaProvider({ baseUrl: 'http://x', fetch: hangingFetch });
    const error = (await provider
      .completeJson({ ...baseInput, timeoutMs: 20 })
      .catch((e: unknown) => e)) as LlmTimeoutError;
    expect(error).toBeInstanceOf(LlmTimeoutError);
    expect(error).toBeInstanceOf(LlmProviderError);
    expect(error.timeoutMs).toBe(20);
    const init = (hangingFetch as unknown as ReturnType<typeof vi.fn>).mock.calls.at(-1)?.[1];
    expect((init as RequestInit).signal?.aborted).toBe(true);
  });

  it('lanza LlmProviderError ante JSON inválido, HTTP de error o error de red', async () => {
    const bad = new OllamaProvider({
      baseUrl: 'http://x',
      fetch: (async () => jsonResponse({ message: { content: 'no es json' } })) as typeof fetch,
    });
    await expect(bad.completeJson(baseInput)).rejects.toThrow(/JSON inválido/);

    const http = new OllamaProvider({
      baseUrl: 'http://x',
      fetch: (async () => jsonResponse({ error: 'model not found' }, 404)) as typeof fetch,
    });
    await expect(http.completeJson(baseInput)).rejects.toThrow(/404: model not found/);

    const net = new OllamaProvider({
      baseUrl: 'http://x',
      fetch: (async () => {
        throw new TypeError('fetch failed');
      }) as typeof fetch,
    });
    const error = await net.completeJson(baseInput).catch((e) => e);
    expect(error).toBeInstanceOf(LlmProviderError);
    expect(error).not.toBeInstanceOf(LlmTimeoutError);
  });

  it('health() comprueba /api/tags y que el modelo exista', async () => {
    const tags = (async (url: string) => {
      expect(url).toBe('http://x/api/tags');
      return jsonResponse({ models: [{ name: 'qwen2.5:3b', model: 'qwen2.5:3b' }] });
    }) as unknown as typeof fetch;
    expect(await new OllamaProvider({ baseUrl: 'http://x', fetch: tags }).health()).toBe(true);
    expect(
      await new OllamaProvider({ baseUrl: 'http://x', model: 'llama3.2:1b', fetch: tags }).health(),
    ).toBe(false);
    const down = (async () => {
      throw new TypeError('ECONNREFUSED');
    }) as typeof fetch;
    expect(await new OllamaProvider({ baseUrl: 'http://x', fetch: down }).health()).toBe(false);
  });
});

describe('AnthropicProvider (cliente simulado)', () => {
  function fakeClient(create: AnthropicClientLike['messages']['create']): AnthropicClientLike {
    return { messages: { create }, models: { retrieve: vi.fn(async () => ({ id: 'x' })) } };
  }

  it('usa salida estructurada con el JSON Schema, effort low y el modelo configurado (sin temperature, que la API eliminó)', async () => {
    const create = vi.fn(async () => ({
      stop_reason: 'end_turn',
      content: [{ type: 'text', text: JSON.stringify(validTriage) }],
    })) as unknown as AnthropicClientLike['messages']['create'];
    const provider = new AnthropicProvider({
      model: 'claude-sonnet-5-5',
      client: fakeClient(create),
    });
    await expect(provider.completeJson(baseInput)).resolves.toEqual(validTriage);
    const [body, options] = (create as unknown as ReturnType<typeof vi.fn>).mock.calls[0]!;
    expect(body).toMatchObject({
      model: 'claude-sonnet-5-5',
      system: baseInput.system,
      messages: [{ role: 'user', content: baseInput.user }],
      output_config: { effort: 'low', format: { type: 'json_schema', schema: jsonSchema } },
    });
    expect(body).not.toHaveProperty('temperature');
    expect(options.signal).toBeInstanceOf(AbortSignal);
  });

  it('usa un modelo rápido de Claude si LLM_MODEL parece un tag de Ollama o falta', () => {
    const client = fakeClient(vi.fn() as never);
    expect(new AnthropicProvider({ model: 'qwen2.5:3b', client }).model).toBe(
      DEFAULT_ANTHROPIC_MODEL,
    );
    expect(new AnthropicProvider({ client }).model).toBe('claude-haiku-5-5');
  });

  it('lanza LlmTimeoutError si supera timeoutMs', async () => {
    const create = ((_b: unknown, opts?: { signal?: AbortSignal }) =>
      new Promise((_, reject) => {
        opts?.signal?.addEventListener('abort', () => reject(new Error('Request was aborted.')));
      })) as unknown as AnthropicClientLike['messages']['create'];
    const provider = new AnthropicProvider({ client: fakeClient(create) });
    await expect(provider.completeJson({ ...baseInput, timeoutMs: 20 })).rejects.toBeInstanceOf(
      LlmTimeoutError,
    );
  });

  it('lanza LlmProviderError ante error de API, rechazo o texto no JSON', async () => {
    const apiError = new AnthropicProvider({
      client: fakeClient((async () => {
        throw new Error('401 invalid x-api-key');
      }) as never),
    });
    await expect(apiError.completeJson(baseInput)).rejects.toThrow(/401/);

    const refusal = new AnthropicProvider({
      client: fakeClient((async () => ({ stop_reason: 'refusal', content: [] })) as never),
    });
    await expect(refusal.completeJson(baseInput)).rejects.toThrow(/rechazó/);

    const notJson = new AnthropicProvider({
      client: fakeClient((async () => ({
        stop_reason: 'end_turn',
        content: [{ type: 'text', text: 'hola' }],
      })) as never),
    });
    await expect(notJson.completeJson(baseInput)).rejects.toBeInstanceOf(LlmProviderError);
  });

  it('health() usa models.retrieve y no lanza', async () => {
    const ok = new AnthropicProvider({ client: fakeClient(vi.fn() as never) });
    expect(await ok.health()).toBe(true);
    const failing: AnthropicClientLike = {
      messages: { create: vi.fn() as never },
      models: {
        retrieve: async () => {
          throw new Error('401');
        },
      },
    };
    expect(await new AnthropicProvider({ client: failing }).health()).toBe(false);
  });
});

describe('createLlmProvider (RF-23)', () => {
  const base = { OLLAMA_URL: 'http://localhost:11434' };

  it('selecciona el adaptador según LLM_PROVIDER sin tocar otro código', () => {
    expect(createLlmProvider({ ...base, LLM_PROVIDER: 'mock' })).toBeInstanceOf(MockProvider);
    expect(createLlmProvider({ ...base, LLM_PROVIDER: 'ollama' })).toBeInstanceOf(OllamaProvider);
    expect(
      createLlmProvider({ ...base, LLM_PROVIDER: 'anthropic', ANTHROPIC_API_KEY: 'sk-prueba' }),
    ).toBeInstanceOf(AnthropicProvider);
  });

  it('pasa LLM_MODEL al adaptador (y usa el modelo local por defecto si no es un tag de Ollama)', () => {
    expect(
      createLlmProvider({ ...base, LLM_PROVIDER: 'ollama', LLM_MODEL: 'llama3.2:1b' }).model,
    ).toBe('llama3.2:1b');
    expect(
      createLlmProvider({ ...base, LLM_PROVIDER: 'ollama', LLM_MODEL: 'claude-haiku-5-5' }).model,
    ).toBe(DEFAULT_OLLAMA_MODEL);
  });

  it('llmConfigFromEnv aplica los mismos valores por defecto que la configuración', () => {
    expect(llmConfigFromEnv({})).toEqual({
      LLM_PROVIDER: 'mock',
      OLLAMA_URL: 'http://localhost:11434',
    });
    expect(llmConfigFromEnv({ LLM_PROVIDER: 'ollama', LLM_MODEL: '' }).LLM_PROVIDER).toBe('ollama');
  });
});

describe('plugin llm-gateway', () => {
  const config = loadConfig({
    NODE_ENV: 'test',
    JWT_SECRET: 'x',
    DATABASE_URL: 'postgresql://safemine@127.0.0.1:1/no_se_usa',
  });
  const here = dirname(fileURLToPath(import.meta.url));
  const noDir = resolve(here, 'no-existe');
  let app: FastifyInstance | undefined;

  afterEach(async () => {
    await app?.close();
    app = undefined;
  });

  it('decora app.llm y /api/health muestra llm ok con mock (configuración por defecto)', async () => {
    // Se registra como lo haría el registro automático de módulos: sin opciones.
    // `app.llm` vive en el ámbito `/api` donde se montan los módulos (no en la raíz).
    let name: string | undefined;
    const sibling: FastifyPluginAsync = async (api) => {
      name = api.llm.name;
    };
    app = await buildApp({
      config,
      modulesDir: noDir,
      staticDir: noDir,
      extraModules: [llmGateway, sibling],
    });
    await app.ready();
    expect(name).toBe('mock');
    const res = await app.inject({ method: 'GET', url: '/api/health' });
    expect(res.statusCode).toBe(200);
    expect(res.json().llm).toEqual({ provider: 'mock', status: 'ok' });
  });

  it('app.llm es visible para módulos hermanos (BE6) y /api/health reporta down si falla', async () => {
    const provider = new MockProvider({ healthy: false });
    const gatewayWithProvider = Object.assign(
      async (api: FastifyInstance) => llmGateway(api, { provider }),
      { [Symbol.for('skip-override')]: true },
    );
    let fromSibling: unknown;
    const sibling: FastifyPluginAsync = async (api) => {
      fromSibling = api.llm;
    };
    app = await buildApp({
      config,
      modulesDir: noDir,
      staticDir: noDir,
      extraModules: [gatewayWithProvider as FastifyPluginAsync, sibling],
    });
    await app.ready();
    expect(fromSibling).toBe(provider);
    const res = await app.inject({ method: 'GET', url: '/api/health' });
    expect(res.json()).toMatchObject({ status: 'degraded', llm: { status: 'down' } });
  });
});
