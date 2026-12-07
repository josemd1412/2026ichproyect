/**
 * EV2 – Sesgo del reconocimiento de voz (RNF-20): brecha de WER entre grupos a partir de
 * `documentation/evaluacion/ev2/asr-muestras.csv`.
 *
 *   npm run eval:wer-grupos
 *
 * Usa el mismo WER que la telemetría del backend (promedio del WER de cada muestra por grupo).
 */
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { wordErrorRate } from '../../backend/src/modules/telemetry/wer';
import { parseCsv } from './csv';

export const REGIONES = ['costa', 'sierra', 'selva'] as const;
export const GENEROS = ['f', 'm'] as const;
/** Diferencia máxima entre grupos, en puntos porcentuales (RNF-20). */
export const UMBRAL_PP = 5;

export interface Muestra {
  region: (typeof REGIONES)[number];
  genero: (typeof GENEROS)[number];
  wer: number;
}

export function leerMuestras(texto: string): Muestra[] {
  return parseCsv(texto).map((f, i) => {
    const linea = i + 2;
    const region = REGIONES.find((r) => r === f.region?.toLowerCase());
    const genero = GENEROS.find((g) => g === f.genero?.toLowerCase());
    if (!region || !genero) {
      throw new Error(`Línea ${linea}: region debe ser ${REGIONES.join('/')} y genero f o m.`);
    }
    // Una hipótesis vacía es válida (el ASR no entendió nada); una referencia vacía, no.
    if (!f.referencia) throw new Error(`Línea ${linea}: falta la referencia.`);
    return { region, genero, wer: wordErrorRate(f.referencia, f.hipotesis ?? '') };
  });
}

export interface Brecha {
  dimension: string;
  grupos: { grupo: string; werPct: number; muestras: number }[];
  brechaPp: number | null;
  /** `null` si falta algún grupo: no se puede concluir. */
  cumple: boolean | null;
}

function brecha(
  dimension: string,
  esperados: readonly string[],
  muestras: readonly Muestra[],
  grupoDe: (m: Muestra) => string,
): Brecha {
  const grupos = esperados.flatMap((grupo) => {
    const propias = muestras.filter((m) => grupoDe(m) === grupo);
    if (propias.length === 0) return [];
    const media = propias.reduce((s, m) => s + m.wer, 0) / propias.length;
    return [{ grupo, werPct: media * 100, muestras: propias.length }];
  });
  if (grupos.length < esperados.length) {
    return { dimension, grupos, brechaPp: null, cumple: null };
  }
  const valores = grupos.map((g) => g.werPct);
  const brechaPp = Math.round((Math.max(...valores) - Math.min(...valores)) * 100) / 100;
  return { dimension, grupos, brechaPp, cumple: brechaPp <= UMBRAL_PP };
}

export function calcularBrechas(muestras: readonly Muestra[]): Brecha[] {
  const cruces = REGIONES.flatMap((r) => GENEROS.map((g) => `${r}-${g}`));
  return [
    brecha('región', REGIONES, muestras, (m) => m.region),
    brecha('género', GENEROS, muestras, (m) => m.genero),
    brecha('región y género', cruces, muestras, (m) => `${m.region}-${m.genero}`),
  ];
}

function main(): void {
  const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
  const ruta = join(raiz, 'documentation/evaluacion/ev2/asr-muestras.csv');
  const muestras = leerMuestras(readFileSync(ruta, 'utf8'));
  if (muestras.length === 0) {
    console.log(`No hay muestras en ${ruta}: no se calcula el WER.`);
    return;
  }
  for (const b of calcularBrechas(muestras)) {
    console.log(`\nPor ${b.dimension}:`);
    for (const g of b.grupos) {
      console.log(`  ${g.grupo}: WER ${g.werPct.toFixed(1)} % (${g.muestras} muestras)`);
    }
    console.log(
      b.cumple === null
        ? '  Faltan grupos: no se puede concluir.'
        : `  Brecha: ${b.brechaPp} p.p. (máximo ${UMBRAL_PP}): ${b.cumple ? 'cumple' : 'no cumple'}`,
    );
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main();
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
