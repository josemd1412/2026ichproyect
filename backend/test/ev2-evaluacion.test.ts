/** Pruebas de los scripts de EV2. Todas las etiquetas y muestras de aquí son ficticias. */
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parseCsv, toCsv } from '../../scripts/evaluacion/csv';
import {
  calcularMetricas,
  evaluar,
  EV2_DIR,
  leerHojaExperto,
  type Prediccion,
} from '../../scripts/evaluacion/ev2-precision';
import { calcularBrechas, leerMuestras } from '../../scripts/evaluacion/ev2-wer';
import { TEST_PHRASES } from '../../shared/src/rules-classifier/test-phrases';

const frases = [
  { id: 'T1', frase: 'hay fuego en el taller, zona 2' },
  { id: 'T2', frase: 'la señal está caída, "una observación"' },
];

type Par = [severidad: string, tipo: string];

function hoja(t1: Par, t2: Par): string {
  return toCsv(
    ['id', 'frase', 'severidad_experto', 'tipo_experto', 'comentario'],
    frases.map((f, i) => {
      const [severidad_experto, tipo_experto] = [t1, t2][i]!;
      return { ...f, severidad_experto, tipo_experto, comentario: '' };
    }),
  );
}

describe('CSV', () => {
  it('lee comillas, BOM y el separador ";" de Excel', () => {
    expect(parseCsv('\uFEFFid;frase\r\nT1;"a; ""b"""\r\n')).toEqual([
      { id: 'T1', frase: 'a; "b"' },
    ]);
  });
});

describe('set de evaluación', () => {
  it('tiene 60 frases distintas de las del clasificador por reglas', () => {
    const set = parseCsv(readFileSync(join(EV2_DIR, 'frases.csv'), 'utf8'));
    const usadas = new Set(TEST_PHRASES.map((p) => p.texto.toLowerCase()));
    expect(new Set(set.map((f) => f.id)).size).toBe(60);
    expect(new Set(set.map((f) => f.frase)).size).toBe(60);
    expect(set.filter((f) => usadas.has(f.frase!.toLowerCase()))).toEqual([]);
  });
});

describe('hoja del experto', () => {
  it('con celdas vacías no está completa', () => {
    const r = leerHojaExperto(hoja(['', ''], ['verde', '']), frases);
    expect(r).toEqual({ completa: false, faltantes: ['T1', 'T2'], invalidas: [] });
  });

  it('acepta tildes y mayúsculas, y rechaza valores fuera de la lista', () => {
    const ok = leerHojaExperto(hoja(['Rojo', 'incendio'], ['Ámbar', 'Caída de objetos']), frases);
    expect(ok.completa && ok.etiquetas.get('T2')).toEqual({
      severidad: 'ambar',
      tipo: 'caida_objetos',
    });
    const mal = leerHojaExperto(hoja(['rojo', 'incendio'], ['amarillo', 'otro']), frases);
    expect(mal.completa).toBe(false);
  });
});

describe('métricas', () => {
  it('cuenta aciertos, matriz 3×3 y errores peligrosos', () => {
    const p = (id: string, severidad: Prediccion['severidad']): Prediccion => ({
      id,
      frase: id,
      severidad,
      tipo: 'gas',
      fuente: 'llm',
    });
    const m = calcularMetricas(
      [p('a', 'verde'), p('b', 'ambar'), p('c', 'rojo'), p('d', 'rojo')],
      new Map([
        ['a', { severidad: 'rojo', tipo: 'gas' }],
        ['b', { severidad: 'rojo', tipo: 'incendio' }],
        ['c', { severidad: 'rojo', tipo: 'gas' }],
        ['d', { severidad: 'verde', tipo: 'otro' }],
      ]),
    );
    expect(m.aciertosSeveridad).toBe(1);
    expect(m.aciertosTipo).toBe(2);
    expect(m.matriz.rojo).toEqual({ verde: 1, ambar: 1, rojo: 1 });
    expect(m.matriz.verde).toEqual({ verde: 0, ambar: 0, rojo: 1 });
    expect(m.erroresPeligrosos.map((e) => e.id)).toEqual(['a', 'b']);
  });
});

describe('evaluar', () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'ev2-'));
    writeFileSync(join(dir, 'frases.csv'), toCsv(['id', 'frase'], frases));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('sin etiquetas guarda las predicciones, avisa y no calcula', async () => {
    writeFileSync(join(dir, 'etiquetas-experto.csv'), hoja(['', ''], ['', '']));
    const salida: string[] = [];
    const r = await evaluar({ proveedor: 'reglas', dir, log: (m) => salida.push(m) });
    expect(r.metricas).toBeNull();
    expect(r.predicciones.map((p) => p.fuente)).toEqual(['reglas', 'reglas']);
    expect(salida.join('\n')).toContain('Faltan etiquetas del experto en 2 de 2');
    expect(existsSync(join(dir, 'predicciones-reglas.csv'))).toBe(true);
    expect(existsSync(join(dir, 'resultados-reglas.md'))).toBe(false);
  });

  it('con la hoja completa escribe el informe', async () => {
    writeFileSync(
      join(dir, 'etiquetas-experto.csv'),
      hoja(['rojo', 'incendio'], ['verde', 'condicion_insegura']),
    );
    const r = await evaluar({ proveedor: 'mock', dir, log: () => undefined });
    expect(r.metricas?.total).toBe(2);
    expect(readFileSync(join(dir, 'resultados-mock.md'), 'utf8')).toContain('Matriz de confusión');
  });
});

describe('sesgo del ASR', () => {
  const cabecera = 'region,genero,referencia,hipotesis\n';

  it('calcula la brecha por región y por género', () => {
    const filas = ['costa', 'sierra', 'selva'].flatMap((region) =>
      ['F', 'M'].map((genero) => {
        const ultima = region === 'selva' ? 'x' : 'cuatro';
        return `${region},${genero},uno dos tres cuatro,uno dos tres ${ultima}`;
      }),
    );
    const [region, genero] = calcularBrechas(leerMuestras(cabecera + filas.join('\n')));
    expect(region).toMatchObject({ brechaPp: 25, cumple: false });
    expect(genero).toMatchObject({ brechaPp: 0, cumple: true });
  });

  it('si falta un grupo no concluye', () => {
    const [region] = calcularBrechas(leerMuestras(`${cabecera}costa,f,hola,hola\n`));
    expect(region?.cumple).toBeNull();
  });
});
