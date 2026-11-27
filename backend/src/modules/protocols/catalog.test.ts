/** Bandera verde de BE5 (lógica pura): datos del seed, recuperación por palabras clave y cita. */
import { RISK_TYPES, type Protocol } from '@safemine/shared';
import { describe, expect, it } from 'vitest';
import { buildDetalle, SEED_PROTOCOLS } from '../../../prisma/seed/10-protocols';
import {
  countWords,
  extractKeywords,
  formatCitation,
  formatDetail,
  GENERIC_INSTRUCTION,
  GENERIC_PROTOCOL_CODE,
  genericProtocol,
  isGenericProtocol,
  MAX_WORDS_PER_STEP,
  normalize,
  pickBestProtocol,
} from './catalog';

/** El catálogo semilla tal como queda en la base. */
const catalog: Protocol[] = SEED_PROTOCOLS.map((p) => ({
  id: p.codigo,
  codigo: p.codigo,
  tipo: p.tipo,
  titulo: p.titulo,
  pasosInmediatos: p.pasosInmediatos,
  detalle: buildDetalle(p),
  activo: true,
}));

const ofType = (tipo: Protocol['tipo']) => catalog.filter((p) => p.tipo === tipo);

describe('catálogo semilla', () => {
  it('tiene al menos 20 protocolos con códigos únicos del formato P-XXX-NN', () => {
    expect(catalog.length).toBeGreaterThanOrEqual(20);
    const codes = catalog.map((p) => p.codigo);
    expect(new Set(codes).size).toBe(codes.length);
    for (const code of codes) expect(code).toMatch(/^P-[A-Z]{3}-\d{2}$/);
  });

  it('cada RiskType tiene al menos un protocolo y los frecuentes tienen varios', () => {
    for (const tipo of RISK_TYPES) expect(ofType(tipo).length, tipo).toBeGreaterThanOrEqual(1);
    for (const tipo of [
      'derrame',
      'electrico',
      'derrumbe',
      'caida_objetos',
      'epp_faltante',
    ] as const)
      expect(ofType(tipo).length, tipo).toBeGreaterThanOrEqual(2);
  });

  it('cada protocolo tiene 1–3 pasos inmediatos de ≤ 12 palabras y palabras clave', () => {
    for (const p of catalog) {
      expect(p.pasosInmediatos.length, p.codigo).toBeGreaterThanOrEqual(1);
      expect(p.pasosInmediatos.length, p.codigo).toBeLessThanOrEqual(3);
      for (const paso of p.pasosInmediatos) {
        expect(countWords(paso), `${p.codigo}: ${paso}`).toBeLessThanOrEqual(MAX_WORDS_PER_STEP);
      }
      expect(extractKeywords(p.detalle).length, p.codigo).toBeGreaterThan(0);
    }
  });

  it('no usa el código reservado del protocolo genérico', () => {
    expect(catalog.some((p) => p.codigo === GENERIC_PROTOCOL_CODE)).toBe(false);
  });
});

describe('normalize y extractKeywords', () => {
  it('quita tildes, mayúsculas y signos', () => {
    expect(normalize('¡Hay DIÉSEL en la Galería!')).toBe('hay diesel en la galeria');
  });

  it('lee la línea "Palabras clave:" del detalle', () => {
    expect(extractKeywords('4. Paso.\nPalabras clave: Petróleo, carga suspendida.')).toEqual([
      'petroleo',
      'carga suspendida',
    ]);
    expect(extractKeywords('Sin palabras.')).toEqual([]);
  });
});

describe('pickBestProtocol (recuperación por palabras clave)', () => {
  const cases: Array<[Protocol['tipo'], string, string]> = [
    ['derrame', 'Hay un derrame de ÁCIDO cerca del tanque', 'P-DER-02'],
    ['derrame', 'se rompió una manguera y hay lodo por todos lados', 'P-DER-03'],
    ['derrame', 'Se derramó petróleo del cargador', 'P-DER-01'],
    ['electrico', 'el tablero está abierto y energizado', 'P-ELE-02'],
    ['electrico', 'la pluma de la grúa tocó la línea aérea', 'P-ELE-03'],
    ['electrico', 'hay cables pelados en el piso', 'P-ELE-01'],
    ['derrumbe', 'se ven grietas en la cresta del talud', 'P-DRR-02'],
    ['derrumbe', 'cayeron rocas del techo de la galería', 'P-DRR-01'],
    ['caida_objetos', 'una carga suspendida se balancea sobre la gente', 'P-CAI-01'],
    ['epp_faltante', 'un compañero está en el andamio sin arnés', 'P-EPP-02'],
    ['epp_faltante', 'mucho polvo y no tengo mascarilla', 'P-EPP-03'],
    ['gas', 'huele a gas, creo que el balón tiene fuga', 'P-GAS-01'],
    ['persona_herida', 'un compañero quedó atrapado en la faja', 'P-HER-02'],
  ];

  it.each(cases)('%s + "%s" → %s', (tipo, texto, esperado) => {
    expect(pickBestProtocol(ofType(tipo), texto)?.codigo).toBe(esperado);
  });

  it('sin texto o sin coincidencias, elige el -01 del tipo', () => {
    expect(pickBestProtocol(ofType('electrico'))?.codigo).toBe('P-ELE-01');
    expect(pickBestProtocol(ofType('electrico'), 'algo pasa aquí')?.codigo).toBe('P-ELE-01');
  });

  it('devuelve null si no hay candidatos', () => {
    expect(pickBestProtocol([], 'derrame de aceite')).toBeNull();
  });
});

describe('protocolo genérico', () => {
  it('usa el código P-GEN-00 y la instrucción de HU-05', () => {
    const g = genericProtocol('gas');
    expect(g.codigo).toBe('P-GEN-00');
    expect(g.tipo).toBe('gas');
    expect(g.pasosInmediatos).toEqual([GENERIC_INSTRUCTION]);
    expect(GENERIC_INSTRUCTION).toMatch(/Aléjate del peligro y espera al supervisor/);
    expect(isGenericProtocol(g)).toBe(true);
    expect(isGenericProtocol(catalog[0]!)).toBe(false);
  });
});

describe('formatCitation y formatDetail', () => {
  it('cita el código y lee como máximo 3 pasos', () => {
    const der = catalog.find((p) => p.codigo === 'P-DER-01')!;
    const cita = formatCitation({ ...der, pasosInmediatos: [...der.pasosInmediatos, 'Cuarto.'] });
    expect(cita).toBe(
      'Según el protocolo P-DER-01: aléjate del derrame y evita pisarlo. Apaga los equipos cercanos si es seguro hacerlo. Señaliza el área con conos o cinta.',
    );
    expect(cita).not.toContain('Cuarto');
  });

  it('cita también el genérico', () => {
    expect(formatCitation(genericProtocol())).toBe(
      'Según el protocolo P-GEN-00: aléjate del peligro y espera al supervisor.',
    );
  });

  it('agrega el punto final a pasos sin puntuación', () => {
    expect(formatCitation({ codigo: 'P-X-01', pasosInmediatos: ['Sal ya'] })).toBe(
      'Según el protocolo P-X-01: sal ya.',
    );
  });

  it('formatDetail devuelve los pasos restantes sin las palabras clave', () => {
    const detalle = formatDetail(catalog.find((p) => p.codigo === 'P-DER-01')!);
    expect(detalle).toMatch(/^4\. No uses agua/);
    expect(detalle).not.toMatch(/Palabras clave/);
  });
});
