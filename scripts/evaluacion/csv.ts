/** Lectura y escritura de CSV para los scripts de evaluación (admite `,` o `;`, comillas y BOM). */

/** Convierte el texto de un CSV en filas indexadas por el nombre de columna. */
export function parseCsv(texto: string): Record<string, string>[] {
  const limpio = texto.replace(/^\uFEFF/, '');
  if (limpio.includes('\uFFFD')) {
    throw new Error('El CSV no está en UTF-8. Guárdalo como "CSV UTF-8" e inténtalo de nuevo.');
  }
  // Excel en español separa con ";": se decide mirando la cabecera.
  const cabecera = limpio.split(/\r?\n/, 1)[0] ?? '';
  const separador = cabecera.split(';').length > cabecera.split(',').length ? ';' : ',';

  const filas: string[][] = [];
  let fila: string[] = [];
  let celda = '';
  let entreComillas = false;
  for (let i = 0; i < limpio.length; i++) {
    const c = limpio[i]!;
    if (entreComillas) {
      if (c !== '"') celda += c;
      else if (limpio[i + 1] === '"') celda += limpio[++i];
      else entreComillas = false;
    } else if (c === '"' && celda === '') {
      entreComillas = true;
    } else if (c === separador) {
      fila.push(celda);
      celda = '';
    } else if (c === '\n') {
      filas.push([...fila, celda]);
      fila = [];
      celda = '';
    } else if (c !== '\r') {
      celda += c;
    }
  }
  if (celda !== '' || fila.length > 0) filas.push([...fila, celda]);

  const [nombres = [], ...datos] = filas;
  return datos
    .filter((f) => f.some((v) => v.trim() !== ''))
    .map((f) => Object.fromEntries(nombres.map((n, i) => [n.trim(), (f[i] ?? '').trim()])));
}

/** Serializa filas con las columnas indicadas, separadas por comas. */
export function toCsv<C extends string>(
  columnas: readonly C[],
  filas: readonly Record<C, string | number | boolean>[],
): string {
  const celda = (valor: string | number | boolean): string => {
    const s = String(valor);
    return /[",;\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
  };
  const lineas = filas.map((f) => columnas.map((c) => celda(f[c])).join(','));
  return [columnas.join(','), ...lineas].join('\n') + '\n';
}
