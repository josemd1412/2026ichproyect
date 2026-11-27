/**
 * Bandera verde de BE6 (triage) con `MockProvider`: HU-03 (criterios 1–3), HU-05 (criterios 2 y 4)
 * y RNF-18 (JSON validado, protocolos solo del catálogo). El catálogo es el del seed de BE5, en
 * memoria, con la misma regla de selección que `findProtocol` (sin base de datos).
 */
import type { Protocol, RiskType, TriageResult } from '@safemine/shared';
import { describe, expect, it } from 'vitest';
import { buildDetalle, SEED_PROTOCOLS } from '../../../prisma/seed/10-protocols';
import { LlmProviderError, LlmTimeoutError, MockProvider } from '../llm-gateway';
import { countWords, GENERIC_INSTRUCTION, genericProtocol, pickBestProtocol } from '../protocols';
import {
  normalizeZone,
  SAFETY_FIRST,
  triage,
  triageTimeoutMs,
  TRIAGE_JSON_SCHEMA,
  type ProtocolFinder,
  type TriageContext,
} from './index';

const CATALOG: Protocol[] = SEED_PROTOCOLS.map((p) => ({
  id: `id-${p.codigo}`,
  codigo: p.codigo,
  tipo: p.tipo,
  titulo: p.titulo,
  pasosInmediatos: p.pasosInmediatos,
  detalle: buildDetalle(p),
  activo: true,
}));
const CATALOG_IDS = new Set(CATALOG.map((p) => p.id));

/** Igual que `findProtocol` de BE5, pero sobre el catálogo en memoria. */
const catalogFinder: ProtocolFinder = async (tipo, texto) =>
  pickBestProtocol(
    CATALOG.filter((p) => p.tipo === tipo),
    texto,
  ) ?? genericProtocol(tipo);

/** Catálogo vacío: fuerza el protocolo genérico. */
const emptyFinder: ProtocolFinder = async (tipo: RiskType) => genericProtocol(tipo);

const CTX: TriageContext = { zonaActual: 'Zona 1', zonasValidas: ['Zona 1', 'Zona 2', 'Zona 3'] };

function llmResult(overrides: Partial<TriageResult> = {}): TriageResult {
  return {
    tipo: 'derrame',
    zona: '3',
    ubicacion: 'chute',
    descripcion: 'Derrame de aceite en zona 3 cerca del chute.',
    personasAfectadas: null,
    severidad: 'ambar',
    esEmergencia: false,
    confianza: 0.9,
    emocionInferida: 'calma',
    faltantes: [],
    ...overrides,
  };
}

function run(
  texto: string,
  responses: unknown[],
  ctx: TriageContext = CTX,
  finder = catalogFinder,
) {
  const llm = new MockProvider({ responses });
  return { llm, out: triage(texto, ctx, { llm, findProtocol: finder, timeoutMs: 8000 }) };
}

const DERRAME = 'reporto derrame de aceite en zona 3 cerca del chute';

describe('triage (BE6)', () => {
  it('HU-03.1: caso normal → derrame, zona 3, chute y protocolo P-DER citado', async () => {
    const { llm, out } = run(DERRAME, [llmResult()]);
    const r = await out;
    expect(r.fuente).toBe('llm');
    expect(r.provisional).toBe(false);
    expect(r.resultado).toMatchObject({ tipo: 'derrame', zona: '3', ubicacion: 'chute' });
    expect(r.resultado.descripcion.length).toBeGreaterThan(0);
    expect(r.protocolo.codigo).toMatch(/^P-DER-\d\d$/);
    expect(r.protocoloId).toBe(`id-${r.protocolo.codigo}`);
    expect(r.mensaje).toContain(`Según el protocolo ${r.protocolo.codigo}`);
    expect(r.mensajePartes.resumen).toBe('Derrame en zona 3, severidad media.');
    expect(r.modoConfirmacion).toBe('explicita');
    expect(r.mensajePartes.pregunta).toBe('¿Lo envío?');
    // Se llamó al LLM con el JSON Schema del esquema compartido y el prompt con zonas y tipos.
    expect(llm.calls).toHaveLength(1);
    expect(llm.calls[0]!.jsonSchema).toBe(TRIAGE_JSON_SCHEMA);
    expect(llm.calls[0]!.timeoutMs).toBe(8000);
    expect(llm.calls[0]!.system).toContain('Zonas válidas: 1, 2, 3');
    expect(llm.calls[0]!.system).toContain('derrame');
    expect(llm.calls[0]!.system).toMatch(/No inventes protocolos/);
    expect(r.telemetria).toMatchObject({ fuente: 'llm', reintentos: 0, etapaFallo: null });
  });

  it('HU-03.1 con la heurística del MockProvider: la zona "zona 3" se normaliza a "3"', async () => {
    const r = await run(DERRAME, []).out;
    expect(r.resultado.tipo).toBe('derrame');
    expect(r.resultado.zona).toBe('3');
    expect(r.protocolo.codigo).toMatch(/^P-DER-/);
  });

  it('HU-03.2: sin zona → faltantes contiene zona, modo aclaración y pregunta la zona', async () => {
    const texto = 'hay un derrame de aceite cerca del chute';
    const r = await run(texto, [llmResult({ zona: null, faltantes: [] })], {
      zonasValidas: ['1', '2', '3'],
    }).out;
    expect(r.resultado.zona).toBeNull();
    expect(r.resultado.faltantes).toContain('zona');
    expect(r.modoConfirmacion).toBe('aclaracion');
    expect(r.mensajePartes.pregunta).toBe('¿En qué zona?');
    expect(r.mensajePartes.resumen).toBe('Derrame, severidad media.');
  });

  it('sin zona y con zona actual: propone la zona donde está (guía de voz §5)', async () => {
    const r = await run('derrame de aceite', [llmResult({ zona: null })]).out;
    expect(r.mensajePartes.pregunta).toBe('¿Es en zona 1, donde estás?');
  });

  it('no inventa zonas: una zona fuera del área queda en null y se pide aclaración', async () => {
    const r = await run('derrame en zona 9', [llmResult({ zona: 'Zona 9' })]).out;
    expect(r.resultado.zona).toBeNull();
    expect(r.resultado.faltantes).toContain('zona');
    expect(r.modoConfirmacion).toBe('aclaracion');
  });

  it('HU-03.3: JSON inválido una vez → reintento exitoso', async () => {
    const { llm, out } = run(DERRAME, [{ tipo: 'derrame', zona: '3' }, llmResult()]);
    const r = await out;
    expect(llm.calls).toHaveLength(2);
    expect(r.fuente).toBe('llm');
    expect(r.provisional).toBe(false);
    expect(r.telemetria.reintentos).toBe(1);
    expect(r.telemetria.etapaFallo).toBeNull();
  });

  it('HU-03.3: inválido dos veces → reglas y provisional', async () => {
    const { llm, out } = run(DERRAME, [{ tipo: 'fuga rara' }, 'no es json']);
    const r = await out;
    expect(llm.calls).toHaveLength(2);
    expect(r.fuente).toBe('reglas');
    expect(r.provisional).toBe(true);
    expect(r.resultado.tipo).toBe('derrame');
    expect(r.resultado.zona).toBe('3');
    expect(r.resultado.confianza).toBeLessThanOrEqual(0.6);
    expect(r.protocolo.codigo).toMatch(/^P-DER-/);
    expect(r.telemetria).toMatchObject({
      fuente: 'reglas',
      reintentos: 1,
      etapaFallo: 'llm',
      motivoFallo: 'esquema',
    });
    expect(r.telemetria.detalleFallo).toMatch(/esquema/);
    // El resultado provisional también cumple el esquema (sin campos extra de las reglas).
    expect(r.resultado).not.toHaveProperty('provisional');
  });

  it('timeout → reglas sin reintento', async () => {
    const { llm, out } = run(DERRAME, [new LlmTimeoutError('mock', 8000)]);
    const r = await out;
    expect(llm.calls).toHaveLength(1);
    expect(r.fuente).toBe('reglas');
    expect(r.provisional).toBe(true);
    expect(r.telemetria).toMatchObject({
      etapaFallo: 'llm',
      motivoFallo: 'timeout',
      reintentos: 0,
    });
  });

  it('error del proveedor → reglas', async () => {
    const r = await run(DERRAME, [new LlmProviderError('sin conexión', 'mock')]).out;
    expect(r.fuente).toBe('reglas');
    expect(r.telemetria.motivoFallo).toBe('proveedor');
  });

  it('confianza 100 → normalizada a 1 (y 85 → 0.85)', async () => {
    const r1 = await run(DERRAME, [llmResult({ confianza: 100 })]).out;
    expect(r1.fuente).toBe('llm');
    expect(r1.resultado.confianza).toBe(1);
    expect(r1.telemetria.reintentos).toBe(0);
    const r2 = await run(DERRAME, [{ ...llmResult(), confianza: '85', severidad: 'Ámbar' }]).out;
    expect(r2.resultado.confianza).toBe(0.85);
    expect(r2.resultado.severidad).toBe('ambar');
  });

  it('emergencia → modo ninguna y severidad roja', async () => {
    const texto = 'emergencia, hay un compañero herido en zona 2';
    const r = await run(texto, [
      llmResult({
        tipo: 'persona_herida',
        zona: '2',
        ubicacion: null,
        severidad: 'ambar',
        esEmergencia: true,
        confianza: 0.5,
        personasAfectadas: 1,
      }),
    ]).out;
    expect(r.modoConfirmacion).toBe('ninguna');
    expect(r.resultado.severidad).toBe('rojo');
    expect(r.mensajePartes.pregunta).toBe('Envío la alerta ahora.');
    expect(r.protocolo.codigo).toMatch(/^P-HER-/);
  });

  it('verde con confianza alta → implícita', async () => {
    const r = await run('observación leve: falta señalización en la baranda de zona 1', [
      llmResult({
        tipo: 'condicion_insegura',
        zona: '1',
        ubicacion: 'baranda',
        severidad: 'verde',
        confianza: 0.92,
      }),
    ]).out;
    expect(r.modoConfirmacion).toBe('implicita');
    expect(r.mensajePartes.pregunta).toBe('Listo, lo envío.');
    expect(r.mensajePartes.resumen).toBe('Condición insegura en zona 1, severidad baja.');
  });

  it('red de seguridad: un verde que las reglas ven ámbar pide confirmación explícita', async () => {
    const r = await run(DERRAME, [llmResult({ severidad: 'verde', confianza: 1 })]).out;
    expect(r.resultado.severidad).toBe('verde');
    expect(r.resultado.confianza).toBeLessThan(0.8);
    expect(r.modoConfirmacion).toBe('explicita');
    expect(r.telemetria.ajustes).toEqual(['sin_implicita_por_desacuerdo']);
  });

  it('red de seguridad: el LLM no rebaja un disparador rojo de las reglas', async () => {
    const r = await run('huele a gas en zona 2', [
      llmResult({ tipo: 'gas', zona: '2', ubicacion: null, severidad: 'verde', confianza: 0.95 }),
    ]).out;
    expect(r.resultado.severidad).toBe('rojo');
    expect(r.modoConfirmacion).toBe('explicita');
    expect(r.telemetria.ajustes).toEqual(['severidad_minima_roja']);
  });

  it('red de seguridad: sin señal de las reglas no se ajusta el verde', async () => {
    const r = await run('falta de orden en el almacén de zona 1', [
      llmResult({
        tipo: 'otro',
        zona: '1',
        ubicacion: 'almacén',
        severidad: 'verde',
        confianza: 0.9,
      }),
    ]).out;
    expect(r.modoConfirmacion).toBe('implicita');
    expect(r.telemetria.ajustes).toEqual([]);
  });

  it('rojo sin emergencia → explícita breve "¿Envío la alerta?"', async () => {
    const r = await run('huele a gas en zona 2', [
      llmResult({ tipo: 'gas', zona: '2', ubicacion: null, severidad: 'rojo', confianza: 0.9 }),
    ]).out;
    expect(r.modoConfirmacion).toBe('explicita');
    expect(r.mensajePartes.pregunta).toBe('¿Envío la alerta?');
  });

  it('RNF-18: nunca cita un protocolo fuera del catálogo, aunque el LLM lo invente', async () => {
    const r = await run(DERRAME, [
      { ...llmResult(), protocolo: 'P-XYZ-99', protocoloId: 'inventado' },
    ]).out;
    expect(CATALOG_IDS.has(r.protocoloId!)).toBe(true);
    expect(r.mensaje).not.toContain('P-XYZ-99');
    expect(r.resultado).not.toHaveProperty('protocolo');

    // Todos los tipos, por LLM y por reglas: el protocolo es del catálogo o el genérico sin id.
    for (const p of CATALOG) {
      const out = await run(p.titulo, [llmResult({ tipo: p.tipo })]).out;
      expect(out.protocoloId === null || CATALOG_IDS.has(out.protocoloId)).toBe(true);
    }
  });

  it('HU-05.2: sin protocolo en el catálogo → instrucción genérica, sin código ni id', async () => {
    const r = await run(DERRAME, [llmResult()], CTX, emptyFinder).out;
    expect(r.protocoloId).toBeNull();
    expect(r.protocolo.generico).toBe(true);
    expect(r.protocolo.cita).toBe(GENERIC_INSTRUCTION);
    expect(r.mensaje).toContain(GENERIC_INSTRUCTION);
    expect(r.mensaje).not.toContain('P-GEN-00');
  });

  it('catálogo no disponible → genérico y etapa de fallo "logica"', async () => {
    const failing: ProtocolFinder = async () => {
      throw new Error('base caída');
    };
    const r = await run(DERRAME, [llmResult()], CTX, failing).out;
    expect(r.protocoloId).toBeNull();
    expect(r.protocolo.cita).toBe(GENERIC_INSTRUCTION);
    expect(r.telemetria).toMatchObject({ etapaFallo: 'logica', motivoFallo: 'protocolo' });
  });

  it('HU-05.4: la cita incluye el identificador y como máximo 3 pasos', async () => {
    const r = await run(DERRAME, [llmResult()]).out;
    expect(r.protocolo.cita).toMatch(/^Según el protocolo P-DER-\d\d: /);
    const pasos = r.protocolo.cita.replace(/^Según el protocolo [^:]+: /, '').split(/(?<=\.)\s+/);
    expect(pasos.length).toBeLessThanOrEqual(3);
    expect(r.protocolo.detalle.length).toBeGreaterThan(0);
    expect(r.protocolo.detalle).not.toMatch(/Palabras clave/);
  });

  it('el estrés declarado antepone "Primero ponte a salvo"', async () => {
    const r = await run(DERRAME, [llmResult()], { ...CTX, emocionDeclarada: 'estres' }).out;
    expect(r.mensaje.startsWith(SAFETY_FIRST)).toBe(true);
  });

  it('el miedo inferido por el LLM también antepone "Primero ponte a salvo"', async () => {
    const r = await run(DERRAME, [llmResult({ emocionInferida: 'miedo' })]).out;
    expect(r.mensaje.startsWith(SAFETY_FIRST)).toBe(true);
  });

  it('con calma no se antepone la frase de seguridad', async () => {
    const r = await run(DERRAME, [llmResult()]).out;
    expect(r.mensajePartes.prefijo).toBeNull();
    expect(r.mensaje.startsWith('Derrame')).toBe(true);
  });

  it('guía de voz §3.3: resumen y pregunta con ≤ 12 palabras por frase y sin "error"', async () => {
    const r = await run(DERRAME, [llmResult({ tipo: 'caida_objetos' })], {
      ...CTX,
      emocionDeclarada: 'miedo',
    }).out;
    const { prefijo, resumen, pregunta } = r.mensajePartes;
    for (const frase of [prefijo!, resumen, pregunta]) {
      expect(countWords(frase)).toBeLessThanOrEqual(12);
    }
    expect(r.mensaje.toLowerCase()).not.toMatch(/error|inválido|fatal/);
  });

  it('el vocabulario del área y del usuario llega al prompt y a las reglas', async () => {
    const ctx: TriageContext = {
      ...CTX,
      vocabularioArea: [{ termino: 'chute atorado', tipo: 'condicion_insegura' }],
      vocabularioUsuario: [{ termino: 'shotcrete suelto', tipo: 'derrumbe' }],
    };
    const { llm, out } = run(
      'el shotcrete suelto en zona 2',
      [new LlmTimeoutError('mock', 1)],
      ctx,
    );
    const r = await out;
    expect(llm.calls[0]!.system).toContain('"chute atorado" = condicion_insegura');
    expect(llm.calls[0]!.system).toContain('"shotcrete suelto" = derrumbe');
    expect(r.resultado.tipo).toBe('derrumbe');
  });

  it('telemetría: mide la latencia total y la del LLM', async () => {
    let t = 0;
    const llm = new MockProvider({ responses: [llmResult()] });
    const r = await triage(DERRAME, CTX, {
      llm,
      findProtocol: catalogFinder,
      timeoutMs: 8000,
      now: () => (t += 100),
    });
    expect(r.telemetria.latenciaLlmMs).toBe(100);
    expect(r.telemetria.latenciaMs).toBeGreaterThanOrEqual(200);
    expect(r.telemetria.proveedor).toBe('mock');
  });
});

describe('triageTimeoutMs', () => {
  it('lee LLM_TIMEOUT_MS con 8000 por defecto', () => {
    expect(triageTimeoutMs({})).toBe(8000);
    expect(triageTimeoutMs({ LLM_TIMEOUT_MS: '30000' })).toBe(30000);
    expect(triageTimeoutMs({ LLM_TIMEOUT_MS: 'abc' })).toBe(8000);
    expect(triageTimeoutMs({ LLM_TIMEOUT_MS: '0' })).toBe(8000);
  });
});

describe('normalizeZone', () => {
  it('lleva la zona a su identificador canónico', () => {
    expect(normalizeZone('Zona 3')).toBe('3');
    expect(normalizeZone('zona tres')).toBe('3');
    expect(normalizeZone(3)).toBe('3');
    expect(normalizeZone('03')).toBe('3');
    expect(normalizeZone('sector b')).toBe('B');
    expect(normalizeZone('')).toBeNull();
    expect(normalizeZone(null)).toBeNull();
  });
});
