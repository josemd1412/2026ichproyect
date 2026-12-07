/**
 * EV2 – Precisión de la IA frente a un experto en seguridad (RF-06).
 *
 *   npm run eval:precision -- --proveedor mock|ollama|reglas
 *
 * Pasa cada frase de `documentation/evaluacion/ev2/frases.csv` por la función `triage` del backend
 * (con su red de seguridad), guarda `predicciones-<proveedor>.csv` y, solo si la hoja del experto
 * está completa, calcula la coincidencia, la matriz de confusión y los errores peligrosos.
 * No necesita la base de datos ni el servidor.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import {
  RISK_TYPES,
  SEVERITIES,
  type RiskType,
  type Severity,
  type VocabularyTerm,
} from '@safemine/shared';
import { SEED_ZONES } from '../../backend/prisma/seed/00-base';
import { SEED_VOCAB } from '../../backend/prisma/seed/30-vocab';
import {
  createLlmProvider,
  llmConfigFromEnv,
  LlmProviderError,
  type LlmProvider,
} from '../../backend/src/modules/llm-gateway';
import { genericProtocol } from '../../backend/src/modules/protocols';
import { triage, TRIAGE_JSON_SCHEMA, triageTimeoutMs } from '../../backend/src/modules/triage';
import { parseCsv, toCsv } from './csv';

export const PROVEEDORES = ['mock', 'ollama', 'reglas'] as const;
export type Proveedor = (typeof PROVEEDORES)[number];

/** Meta de coincidencia de severidad del nodo EV2 (grafo §3.6). */
export const META_COINCIDENCIA_PCT = 80;
/** Con Ollama en CPU la aplicación usa 15 s (`.env.example`). */
const OLLAMA_TIMEOUT_MS = 15_000;
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export const EV2_DIR = join(ROOT, 'documentation/evaluacion/ev2');

export interface Frase {
  id: string;
  frase: string;
}

export interface Prediccion extends Frase {
  severidad: Severity;
  tipo: RiskType;
  fuente: 'llm' | 'reglas';
}

export interface Etiqueta {
  severidad: Severity;
  tipo: RiskType;
}

export type HojaExperto =
  | { completa: true; etiquetas: Map<string, Etiqueta> }
  | { completa: false; faltantes: string[]; invalidas: string[] };

/** "Ámbar " → "ambar"; "Caída de objetos" → "caida_objetos". */
function normalizarEtiqueta(valor: string): string {
  return valor
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .trim()
    .toLowerCase()
    .replace(/\s+de\s+/g, ' ')
    .replace(/[\s-]+/g, '_');
}

/** Revisa la hoja del experto: solo está completa si todas las frases tienen etiquetas válidas. */
export function leerHojaExperto(texto: string, frases: readonly Frase[]): HojaExperto {
  const filas = new Map(parseCsv(texto).map((f) => [f.id ?? '', f]));
  const etiquetas = new Map<string, Etiqueta>();
  const faltantes: string[] = [];
  const invalidas: string[] = [];
  for (const { id, frase } of frases) {
    const fila = filas.get(id);
    const severidad = normalizarEtiqueta(fila?.severidad_experto ?? '');
    const tipo = normalizarEtiqueta(fila?.tipo_experto ?? '');
    if (fila && fila.frase !== frase) {
      invalidas.push(`${id}: la frase no coincide con la de frases.csv`);
    }
    if (!severidad || !tipo) {
      faltantes.push(id);
      continue;
    }
    const sevOk = (SEVERITIES as readonly string[]).includes(severidad);
    const tipoOk = (RISK_TYPES as readonly string[]).includes(tipo);
    if (!sevOk) invalidas.push(`${id}: severidad "${fila?.severidad_experto}" no válida`);
    if (!tipoOk) invalidas.push(`${id}: tipo "${fila?.tipo_experto}" no válido`);
    if (sevOk && tipoOk) {
      etiquetas.set(id, { severidad: severidad as Severity, tipo: tipo as RiskType });
    }
  }
  return faltantes.length === 0 && invalidas.length === 0
    ? { completa: true, etiquetas }
    : { completa: false, faltantes, invalidas };
}

export interface Metricas {
  total: number;
  aciertosSeveridad: number;
  aciertosTipo: number;
  /** `matriz[experto][sistema]`. */
  matriz: Record<Severity, Record<Severity, number>>;
  /** El experto dice rojo y el sistema dice verde o ámbar. */
  erroresPeligrosos: { id: string; frase: string; sistema: Severity }[];
}

export function calcularMetricas(
  predicciones: readonly Prediccion[],
  etiquetas: ReadonlyMap<string, Etiqueta>,
): Metricas {
  const fila = (): Record<Severity, number> => ({ verde: 0, ambar: 0, rojo: 0 });
  const m: Metricas = {
    total: predicciones.length,
    aciertosSeveridad: 0,
    aciertosTipo: 0,
    matriz: { verde: fila(), ambar: fila(), rojo: fila() },
    erroresPeligrosos: [],
  };
  for (const p of predicciones) {
    const experto = etiquetas.get(p.id);
    if (!experto) throw new Error(`Falta la etiqueta del experto para ${p.id}`);
    m.matriz[experto.severidad][p.severidad] += 1;
    if (experto.severidad === p.severidad) m.aciertosSeveridad += 1;
    if (experto.tipo === p.tipo) m.aciertosTipo += 1;
    if (experto.severidad === 'rojo' && p.severidad !== 'rojo') {
      m.erroresPeligrosos.push({ id: p.id, frase: p.frase, sistema: p.severidad });
    }
  }
  return m;
}

function pct(parte: number, total: number): string {
  return total === 0 ? 'sin datos' : `${((parte / total) * 100).toFixed(1)} %`;
}

export function informe(
  m: Metricas,
  datos: { proveedor: Proveedor; modelo: string; respaldos: number },
): string {
  const cumple = m.total > 0 && (m.aciertosSeveridad / m.total) * 100 >= META_COINCIDENCIA_PCT;
  const lineas = [
    `# EV2 – Resultados con el proveedor "${datos.proveedor}"`,
    '',
    `- Modelo: ${datos.modelo || 'no aplica'}`,
    `- Frases: ${m.total}`,
    `- Respondidas por el respaldo por reglas: ${datos.respaldos}`,
    `- Coincidencia de severidad: ${m.aciertosSeveridad}/${m.total} (${pct(m.aciertosSeveridad, m.total)}). Meta ≥ ${META_COINCIDENCIA_PCT} %: ${cumple ? 'cumple' : 'no cumple'}`,
    `- Coincidencia de tipo: ${m.aciertosTipo}/${m.total} (${pct(m.aciertosTipo, m.total)})`,
    '',
    '## Matriz de confusión de severidad (filas: experto; columnas: sistema)',
    '',
    `| Experto \\ Sistema | ${SEVERITIES.join(' | ')} |`,
    `| :--- | ${SEVERITIES.map(() => '---:').join(' | ')} |`,
    ...SEVERITIES.map((e) => `| ${e} | ${SEVERITIES.map((s) => m.matriz[e][s]).join(' | ')} |`),
    '',
    `## Errores peligrosos (experto rojo, sistema verde o ámbar): ${m.erroresPeligrosos.length}`,
    '',
    ...(m.erroresPeligrosos.length === 0
      ? ['Ninguno.']
      : m.erroresPeligrosos.map((e) => `- ${e.id} (sistema: ${e.sistema}): "${e.frase}"`)),
  ];
  return lineas.join('\n') + '\n';
}

/**
 * Proveedor del LLM de cada modo. "reglas" simula un LLM caído, de modo que `triage` recorre su
 * camino real de respaldo (`classifyByRules`).
 */
export function crearProveedor(proveedor: Proveedor): LlmProvider {
  if (proveedor === 'reglas') {
    return {
      name: 'mock',
      model: '',
      completeJson: () =>
        Promise.reject(new LlmProviderError('LLM desactivado para evaluar las reglas', 'mock')),
      health: () => Promise.resolve(true),
    };
  }
  return createLlmProvider({ ...llmConfigFromEnv(), LLM_PROVIDER: proveedor });
}

/** Vocabulario del área de la demo: el mismo que el servicio de reportes pasa al triage. */
const VOCABULARIO: VocabularyTerm[] = SEED_VOCAB.flatMap(([termino, tipo]) =>
  tipo ? [{ termino, tipo }] : [],
);

export interface OpcionesEvaluacion {
  proveedor: Proveedor;
  /** Carpeta con `frases.csv` y `etiquetas-experto.csv`; las salidas se escriben ahí. */
  dir?: string;
  log?: (mensaje: string) => void;
}

export interface ResultadoEvaluacion {
  predicciones: Prediccion[];
  /** `null` mientras la hoja del experto no esté completa. */
  metricas: Metricas | null;
}

export async function evaluar(opciones: OpcionesEvaluacion): Promise<ResultadoEvaluacion> {
  const { proveedor, dir = EV2_DIR, log = console.log } = opciones;
  const llm = crearProveedor(proveedor);
  const timeoutMs =
    proveedor === 'ollama' && !process.env.LLM_TIMEOUT_MS?.trim()
      ? OLLAMA_TIMEOUT_MS
      : triageTimeoutMs();

  const frases: Frase[] = parseCsv(readFileSync(join(dir, 'frases.csv'), 'utf8')).map((f) => ({
    id: f.id ?? '',
    frase: f.frase ?? '',
  }));

  if (proveedor === 'ollama') {
    if (!(await llm.health())) {
      throw new Error(
        `Ollama no responde o no tiene el modelo "${llm.model}". Revisa OLLAMA_URL y LLM_MODEL.`,
      );
    }
    // Carga el modelo antes de empezar: si no, la primera frase caería al respaldo por tiempo.
    await llm
      .completeJson({
        system: 'Responde solo JSON.',
        user: 'prueba',
        jsonSchema: TRIAGE_JSON_SCHEMA,
        timeoutMs: 120_000,
      })
      .catch(() => undefined);
  }

  const filas = [];
  for (const { id, frase } of frases) {
    const salida = await triage(
      frase,
      { zonasValidas: SEED_ZONES, vocabularioArea: VOCABULARIO },
      // El protocolo no cambia la severidad ni el tipo: así no se necesita la base de datos.
      { llm, timeoutMs, findProtocol: async (tipo) => genericProtocol(tipo) },
    );
    const { resultado, telemetria } = salida;
    filas.push({
      id,
      frase,
      severidad: resultado.severidad,
      tipo: resultado.tipo,
      es_emergencia: resultado.esEmergencia,
      confianza: resultado.confianza,
      zona: resultado.zona ?? '',
      modo_confirmacion: salida.modoConfirmacion,
      fuente: salida.fuente,
      ajustes: telemetria.ajustes.join(' '),
      motivo_fallo: telemetria.motivoFallo ?? '',
      latencia_ms: telemetria.latenciaMs,
      modelo: telemetria.modelo,
    });
  }

  const archivo = join(dir, `predicciones-${proveedor}.csv`);
  const columnas = Object.keys(filas[0] ?? {}) as (keyof (typeof filas)[number])[];
  writeFileSync(archivo, toCsv(columnas, filas));
  log(`Predicciones guardadas en ${archivo} (${filas.length} frases).`);

  const respaldos = filas.filter((f) => f.fuente === 'reglas').length;
  if (proveedor !== 'reglas' && respaldos > 0) {
    log(
      `AVISO: ${respaldos} frases las respondió el respaldo por reglas (columna motivo_fallo), no "${proveedor}".`,
    );
  }

  const rutaHoja = join(dir, 'etiquetas-experto.csv');
  const hoja = leerHojaExperto(readFileSync(rutaHoja, 'utf8'), frases);
  if (!hoja.completa) {
    if (hoja.faltantes.length > 0) {
      log(
        `Faltan etiquetas del experto en ${hoja.faltantes.length} de ${frases.length} frases. Completa ${rutaHoja}.`,
      );
    }
    for (const problema of hoja.invalidas) log(`Hoja del experto: ${problema}`);
    log('No se calcula la precisión.');
    return { predicciones: filas, metricas: null };
  }

  const metricas = calcularMetricas(filas, hoja.etiquetas);
  const texto = informe(metricas, { proveedor, modelo: llm.model, respaldos });
  writeFileSync(join(dir, `resultados-${proveedor}.md`), texto);
  log(`\n${texto}`);
  return { predicciones: filas, metricas };
}

async function main(): Promise<void> {
  const envFile = join(ROOT, '.env');
  // No pisa las variables ya definidas en la terminal.
  if (existsSync(envFile)) process.loadEnvFile(envFile);
  const { values } = parseArgs({ options: { proveedor: { type: 'string' } } });
  const proveedor = PROVEEDORES.find((p) => p === values.proveedor);
  if (!proveedor) {
    throw new Error(`Uso: npm run eval:precision -- --proveedor ${PROVEEDORES.join('|')}`);
  }
  await evaluar({ proveedor });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
