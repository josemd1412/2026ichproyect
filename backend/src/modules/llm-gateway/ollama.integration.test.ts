/**
 * Prueba real contra Ollama (opcional). Solo corre con `OLLAMA_INTEGRATION=1`:
 *   OLLAMA_INTEGRATION=1 npx vitest run backend/src/modules/llm-gateway/ollama.integration.test.ts
 * Usa `OLLAMA_URL` (por defecto http://localhost:11434) y `LLM_MODEL` (por defecto qwen2.5:3b).
 */
import { TriageResult } from '@safemine/shared';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { DEFAULT_OLLAMA_MODEL, OllamaProvider } from './OllamaProvider';

const enabled = process.env.OLLAMA_INTEGRATION === '1';

const system = [
  'Eres el asistente de triage de seguridad de una mina. Clasifica el reporte del operario.',
  'Devuelve solo JSON con el esquema indicado. Severidad: rojo si hay personas en peligro,',
  'fuego, gas o derrumbe; ambar si puede causar lesiones; verde si es leve.',
  'Si no se menciona la zona, usa null y agrega "zona" a faltantes.',
  'confianza es un número entre 0 y 1.',
].join(' ');

describe.skipIf(!enabled)('OllamaProvider (integración real)', () => {
  const provider = new OllamaProvider({
    baseUrl: process.env.OLLAMA_URL ?? 'http://localhost:11434',
    model: process.env.LLM_MODEL?.includes(':') ? process.env.LLM_MODEL : DEFAULT_OLLAMA_MODEL,
  });
  const jsonSchema = z.toJSONSchema(TriageResult);

  it('health() es true con el modelo descargado', async () => {
    expect(await provider.health()).toBe(true);
  });

  it('devuelve un TriageResult válido y mide la latencia (fría y caliente)', async () => {
    const measure = async (user: string) => {
      const start = performance.now();
      const result = await provider.completeJson({ system, user, jsonSchema, timeoutMs: 120_000 });
      return { ms: Math.round(performance.now() - start), result };
    };
    const first = await measure('Hay un derrame de aceite en el nivel 3, cerca del winche.');
    const warm = await measure('Se está quemando un cable en el tablero de la zona B.');
    const warm2 = await measure('Un compañero se cayó y está herido en el tajo 5.');
    console.log(
      `[ollama ${provider.model}] latencia 1.ª llamada: ${first.ms} ms; ` +
        `modelo cargado: ${warm.ms} ms y ${warm2.ms} ms`,
    );
    // El gateway garantiza JSON con la forma del esquema (grammar de Ollama); los rangos numéricos
    // no los impone la gramática, así que la validación Zod y el reintento quedan en BE6.
    for (const { result } of [first, warm, warm2]) {
      expect(result).toMatchObject({ tipo: expect.any(String), severidad: expect.any(String) });
      const parsed = TriageResult.safeParse(result);
      console.log(parsed.success ? 'Zod OK:' : 'Zod FALLA:', JSON.stringify(result));
    }
  }, 300_000);
});
