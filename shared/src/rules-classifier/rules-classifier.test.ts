import { describe, expect, it } from 'vitest';
import { TriageResult } from '../schemas/triage.js';
import { classifyByRules, isProvisional, normalizeText, RULES_MAX_CONFIDENCE } from './index.js';
import { TEST_PHRASES } from './test-phrases.js';

/** Umbral de la bandera verde de BE4 (grafo §3.2): ≥ 80 % del tipo correcto en el set de 30 frases. */
const TYPE_ACCURACY_THRESHOLD = 0.8;

describe('set de prueba de 30 frases', () => {
  const resultados = TEST_PHRASES.map((f) => ({ frase: f, r: classifyByRules(f.texto) }));
  const fallosTipo = resultados.filter(({ frase, r }) => r.tipo !== frase.tipo);
  const fallosSeveridad = resultados.filter(({ frase, r }) => r.severidad !== frase.severidad);
  const precisionTipo = 1 - fallosTipo.length / resultados.length;
  const precisionSeveridad = 1 - fallosSeveridad.length / resultados.length;

  it('tiene exactamente 30 frases', () => {
    expect(TEST_PHRASES).toHaveLength(30);
  });

  it(`clasifica el tipo correctamente en ≥ ${TYPE_ACCURACY_THRESHOLD * 100} % de las frases`, () => {
    console.info(
      `[BE4] precisión tipo: ${(precisionTipo * 100).toFixed(1)} % · severidad: ${(precisionSeveridad * 100).toFixed(1)} %`,
    );
    for (const { frase, r } of [...fallosTipo, ...fallosSeveridad]) {
      console.info(
        `[BE4] fallo: "${frase.texto}" → ${r.tipo}/${r.severidad} (esperado ${frase.tipo}/${frase.severidad})`,
      );
    }
    expect(precisionTipo).toBeGreaterThanOrEqual(TYPE_ACCURACY_THRESHOLD);
  });

  it('nunca pierde la severidad roja en las frases de emergencia', () => {
    const emergencias = resultados.filter(({ frase }) => frase.emergencia);
    expect(emergencias.length).toBeGreaterThan(0);
    for (const { frase, r } of emergencias) {
      expect(r.severidad, frase.texto).toBe('rojo');
      expect(r.esEmergencia, frase.texto).toBe(true);
    }
  });

  it('marca como rojas todas las frases que se esperan rojas', () => {
    for (const { frase, r } of resultados.filter(({ frase }) => frase.severidad === 'rojo')) {
      expect(r.severidad, frase.texto).toBe('rojo');
    }
  });

  it('extrae la zona esperada', () => {
    for (const { frase, r } of resultados) {
      expect(r.zona, frase.texto).toBe(frase.zona);
      expect(r.faltantes.includes('zona'), frase.texto).toBe(frase.zona === null);
    }
  });

  it('cada resultado valida contra el esquema TriageResult de B2', () => {
    for (const { frase, r } of resultados) {
      expect(TriageResult.safeParse(r).success, frase.texto).toBe(true);
    }
  });
});

describe('classifyByRules', () => {
  it('es provisional y con confianza baja y explícita (≤ 0.6)', () => {
    const r = classifyByRules('derrame de aceite en la zona 3, mucho aceite chorreando');
    expect(r.provisional).toBe(true);
    expect(r.fuente).toBe('reglas');
    expect(isProvisional(r)).toBe(true);
    expect(r.confianza).toBeLessThanOrEqual(RULES_MAX_CONFIDENCE);
    expect(r.confianza).toBeGreaterThan(0);
    expect(isProvisional({ ...r, provisional: false })).toBe(false);
  });

  it('normaliza tildes y mayúsculas', () => {
    expect(normalizeText('¡Se DERRUMBÓ el Planchón, señor!')).toBe('se derrumbo el planchon senor');
    expect(classifyByRules('SE DERRUMBÓ EL TECHO').tipo).toBe('derrumbe');
  });

  it('reconoce la zona en sus distintas formas', () => {
    expect(classifyByRules('derrame en zona 3').zona).toBe('3');
    expect(classifyByRules('derrame en zona tres').zona).toBe('3');
    expect(classifyByRules('derrame en la 3').zona).toBe('3');
    expect(classifyByRules('derrame en la zona B').zona).toBe('B');
    expect(classifyByRules('derrame en la tarde').zona).toBeNull();
  });

  it('marca faltantes cuando no hay tipo, zona ni descripción', () => {
    const vacio = classifyByRules('   ');
    expect(vacio.tipo).toBe('otro');
    expect(vacio.faltantes).toEqual(['tipo', 'zona', 'descripcion']);
    expect(vacio.confianza).toBeLessThanOrEqual(RULES_MAX_CONFIDENCE);
    expect(TriageResult.safeParse(vacio).success).toBe(true);
  });

  it('recorta la descripción a 500 caracteres y limpia espacios', () => {
    const largo = `derrame   de aceite\n${'x'.repeat(1000)}`;
    const r = classifyByRules(largo);
    expect(r.descripcion.length).toBeLessThanOrEqual(500);
    expect(r.descripcion.startsWith('derrame de aceite x')).toBe(true);
    expect(TriageResult.safeParse(r).success).toBe(true);
  });

  it('respeta la negación: "no hay heridos" no es una emergencia', () => {
    const r = classifyByRules('derrame de aceite en la zona 2, no hay heridos');
    expect(r.tipo).toBe('derrame');
    expect(r.esEmergencia).toBe(false);
    expect(r.severidad).toBe('ambar');
  });

  it('"emergencia" sola es roja y emergencia aunque no haya tipo', () => {
    const r = classifyByRules('emergencia emergencia');
    expect(r.severidad).toBe('rojo');
    expect(r.esEmergencia).toBe(true);
    expect(r.faltantes).toContain('tipo');
  });

  it('cuenta personas afectadas en persona_herida', () => {
    expect(classifyByRules('hay dos heridos en la rampa').personasAfectadas).toBe(2);
    expect(classifyByRules('un compañero atrapado').personasAfectadas).toBe(1);
    expect(classifyByRules('derrame de aceite').personasAfectadas).toBeNull();
  });

  it('extrae una ubicación sencilla', () => {
    expect(classifyByRules('derrame de aceite cerca de la chancadora en zona 3').ubicacion).toBe(
      'cerca de la chancadora',
    );
  });

  it('infiere una emoción básica', () => {
    expect(classifyByRules('rápido, hay fuego').emocionInferida).toBe('apuro');
    expect(classifyByRules('por favor por favor vengan, olor a gas').emocionInferida).toBe(
      'estres',
    );
    expect(classifyByRules('ayuda, hay un herido').emocionInferida).toBe('estres');
    expect(classifyByRules('tengo miedo, se escucha crujir el techo').emocionInferida).toBe(
      'miedo',
    );
    expect(classifyByRules('derrame de aceite en la zona 3').emocionInferida).toBeNull();
  });

  it('acepta vocabulario extra del área o del usuario (RF-16)', () => {
    const texto = 'el chancado secundario está atorado en el tolvín';
    expect(classifyByRules(texto).tipo).toBe('otro');
    const r = classifyByRules(texto, {
      vocabulario: [{ termino: 'Tolvín', tipo: 'condicion_insegura' }],
    });
    expect(r.tipo).toBe('condicion_insegura');
    expect(r.faltantes).not.toContain('tipo');
  });

  it('el vocabulario con raíz (*) coincide con variantes', () => {
    const r = classifyByRules('se ve un shotcretazo agrietado', {
      vocabulario: [{ termino: 'agrietad*', tipo: 'derrumbe' }],
    });
    expect(r.tipo).toBe('derrumbe');
  });
});
