import { describe, expect, it } from 'vitest';
import { ConfigError, loadConfig } from './env';

const base = { JWT_SECRET: 'secreto', DATABASE_URL: 'postgresql://safemine@127.0.0.1:1/no_se_usa' };

describe('loadConfig', () => {
  it('aplica los valores por defecto', () => {
    const config = loadConfig(base);
    expect(config).toMatchObject({
      NODE_ENV: 'development',
      PORT: 3000,
      LLM_PROVIDER: 'mock',
      OLLAMA_URL: 'http://localhost:11434',
    });
  });

  it('convierte PORT a número y trata las cadenas vacías como no definidas', () => {
    const config = loadConfig({ ...base, PORT: '8080', ANTHROPIC_API_KEY: '' });
    expect(config.PORT).toBe(8080);
    expect(config.ANTHROPIC_API_KEY).toBeUndefined();
  });

  it('explica en español qué variables obligatorias faltan', () => {
    expect(() => loadConfig({})).toThrow(ConfigError);
    try {
      loadConfig({});
    } catch (error) {
      const message = (error as Error).message;
      expect(message).toContain('JWT_SECRET: falta la variable obligatoria');
      expect(message).toContain('DATABASE_URL: falta la variable obligatoria');
      expect(message).toContain('.env.example');
    }
  });

  it('rechaza un LLM_PROVIDER desconocido', () => {
    expect(() => loadConfig({ ...base, LLM_PROVIDER: 'openai' })).toThrow(
      /LLM_PROVIDER: debe ser anthropic, ollama o mock/,
    );
  });

  it('exige ANTHROPIC_API_KEY cuando LLM_PROVIDER=anthropic', () => {
    expect(() => loadConfig({ ...base, LLM_PROVIDER: 'anthropic' })).toThrow(/ANTHROPIC_API_KEY/);
    expect(
      loadConfig({ ...base, LLM_PROVIDER: 'anthropic', ANTHROPIC_API_KEY: 'sk-x' }).LLM_PROVIDER,
    ).toBe('anthropic');
  });

  it('no permite el secreto de ejemplo en producción', () => {
    expect(() =>
      loadConfig({ ...base, NODE_ENV: 'production', JWT_SECRET: 'cambia-esto' }),
    ).toThrow(/JWT_SECRET/);
  });

  it('rechaza un PORT fuera de rango', () => {
    expect(() => loadConfig({ ...base, PORT: '70000' })).toThrow(
      /PORT: debe estar entre 1 y 65535/,
    );
  });
});
