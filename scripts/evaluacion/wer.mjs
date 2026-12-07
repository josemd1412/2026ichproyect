// @ts-check
/**
 * WER a partir de un CSV con frases de referencia e hipótesis del reconocedor (RNF-04 y RNF-20).
 * Usa `wordErrorRate` del backend (mismas reglas de normalización que la telemetría).
 *
 * Columnas obligatorias: `referencia`, `hipotesis`. Opcionales: `hablante`, `genero`, `region`,
 * `condicion`. Si el reconocedor no devolvió nada, escribe `(vacio)`; una hipótesis en blanco
 * significa "todavía sin medir" y el script no calcula nada con ella.
 *
 * Uso: `npm run eval:wer -- ruta/al/archivo.csv`
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { normalizeWords, wordErrorRate } from '../../backend/src/modules/telemetry/wer.ts';

const UMBRAL_WER = 15; // RNF-04, %
const UMBRAL_BRECHA = 5; // RNF-20, puntos porcentuales

/** CSV con comillas dobles; separador `,` o `;` (el de Excel en español), según la cabecera. */
function leerCsv(texto) {
  const limpio = texto.charCodeAt(0) === 0xfeff ? texto.slice(1) : texto;
  const cabecera = limpio.split(/\r?\n/, 1)[0] ?? '';
  const sep = cabecera.split(';').length > cabecera.split(',').length ? ';' : ',';
  const filas = [[]];
  let campo = '';
  let comillas = false;
  for (let i = 0; i < limpio.length; i++) {
    const c = limpio[i];
    if (comillas) {
      if (c === '"' && limpio[i + 1] === '"') campo += limpio[++i];
      else if (c === '"') comillas = false;
      else campo += c;
    } else if (c === '"') comillas = true;
    else if (c === sep) {
      filas.at(-1).push(campo);
      campo = '';
    } else if (c === '\n') {
      filas.at(-1).push(campo.replace(/\r$/, ''));
      campo = '';
      filas.push([]);
    } else campo += c;
  }
  if (campo !== '') filas.at(-1).push(campo);
  const [nombres = [], ...datos] = filas.filter((f) => f.some((v) => v.trim() !== ''));
  return datos.map((f) =>
    Object.fromEntries(nombres.map((n, i) => [n.trim().toLowerCase(), (f[i] ?? '').trim()])),
  );
}

/** WER del conjunto: errores totales entre palabras totales de las referencias. */
function agregar(filas) {
  const palabras = filas.reduce((s, f) => s + f.palabras, 0);
  const errores = filas.reduce((s, f) => s + f.wer * f.palabras, 0);
  return {
    frases: filas.length,
    palabras,
    werPct: Math.round((errores / palabras) * 1000) / 10,
  };
}

const archivo = process.argv[2];
if (!archivo) {
  console.error('Uso: npm run eval:wer -- ruta/al/archivo.csv');
  process.exit(1);
}
// `INIT_CWD` es la carpeta desde la que se llamó a npm.
const filas = leerCsv(readFileSync(resolve(process.env['INIT_CWD'] ?? '.', archivo), 'utf8'));
if (filas.length === 0 || !('referencia' in filas[0]) || !('hipotesis' in filas[0])) {
  console.error('El CSV necesita las columnas "referencia" e "hipotesis" y al menos una fila.');
  process.exit(1);
}

const medidas = filas
  .filter((f) => f.referencia && f.hipotesis)
  .map((f) => {
    const hipotesis = f.hipotesis.toLowerCase() === '(vacio)' ? '' : f.hipotesis;
    return {
      ...f,
      palabras: normalizeWords(f.referencia).length,
      wer: wordErrorRate(f.referencia, hipotesis),
    };
  });
const sinMedir = filas.length - medidas.length;
if (medidas.length === 0) {
  console.error(`Ninguna fila tiene hipótesis todavía (${filas.length} sin medir).`);
  process.exit(1);
}

const total = agregar(medidas);
console.log(`Filas medidas: ${medidas.length}; sin medir: ${sinMedir}`);
console.log(`WER total: ${total.werPct} % (${total.palabras} palabras)`);
console.log(
  `RNF-04 (WER ≤ ${UMBRAL_WER} %): ${total.werPct <= UMBRAL_WER ? 'cumple' : 'no cumple'}`,
);
if (sinMedir > 0) console.log('Aviso: resultado parcial, faltan filas por medir.');

for (const columna of ['condicion', 'region', 'genero', 'hablante']) {
  const grupos = Object.groupBy(
    medidas.filter((f) => f[columna]),
    (f) => f[columna].toLowerCase(),
  );
  const tabla = Object.fromEntries(
    Object.entries(grupos).map(([nombre, g]) => [nombre, agregar(g ?? [])]),
  );
  const valores = Object.values(tabla).map((g) => g.werPct);
  if (valores.length === 0) continue;
  console.log(`\nPor ${columna}:`);
  console.table(tabla);
  if (valores.length > 1 && (columna === 'region' || columna === 'genero')) {
    const brecha = Math.round((Math.max(...valores) - Math.min(...valores)) * 10) / 10;
    console.log(
      `RNF-20, brecha por ${columna}: ${brecha} p. p. → ` +
        `${brecha <= UMBRAL_BRECHA ? 'cumple' : 'no cumple'} (≤ ${UMBRAL_BRECHA})`,
    );
  }
}
