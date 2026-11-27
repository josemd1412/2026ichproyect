/**
 * Adaptador `mock`: determinista y sin red (demo, tests y CI).
 * Usa palabras clave simples propias (no depende del clasificador por reglas de BE4).
 */
import type { MissingField, RiskType, TriageResult } from '@safemine/shared';
import type { CompleteJsonInput, LlmProvider } from './LlmProvider';

/** Respuesta fija: un valor, un `Error` que se lanza, o una función que la calcula. */
export type MockResponse = unknown;

export interface MockProviderOptions {
  /**
   * Respuestas inyectadas para los tests, en orden. Si un elemento es un `Error`, se lanza;
   * si es una función, se llama con la entrada. Cuando se agotan, se usa la heurística por palabras clave.
   */
  responses?: MockResponse[];
  /** Resultado de `health()` (por defecto `true`). */
  healthy?: boolean;
}

/** Palabras clave por tipo, en orden de prioridad (lo más grave primero). */
const KEYWORDS: [RiskType, string[]][] = [
  ['persona_herida', ['herido', 'herida', 'sangra', 'inconsciente', 'accidentado', 'lesionado']],
  ['incendio', ['fuego', 'incendio', 'humo', 'llamas', 'quema']],
  ['gas', ['gas', 'olor', 'asfixia']],
  ['derrumbe', ['derrumbe', 'colapso', 'desprendimiento', 'planchon']],
  ['electrico', ['cable', 'electric', 'chispa', 'tablero', 'corriente']],
  ['caida_objetos', ['cayo', 'caida', 'caer', 'cae ']],
  ['derrame', ['derrame', 'aceite', 'charco', 'combustible', 'fuga']],
  ['epp_faltante', ['casco', 'arnes', 'guantes', 'lentes', 'epp', 'chaleco']],
  ['acto_inseguro', ['sin permiso', 'corriendo', 'jugando', 'distraido']],
  ['condicion_insegura', ['baranda', 'piso', 'resbaloso', 'roto', 'oscuro', 'suelto']],
];

const RED_TYPES: RiskType[] = ['persona_herida', 'incendio', 'gas', 'derrumbe'];
const AMBER_TYPES: RiskType[] = ['electrico', 'caida_objetos', 'derrame'];
const EMERGENCY_WORDS = ['emergencia', 'auxilio', 'ayuda', 'urgente'];

function normalize(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

/** Heurística determinista con forma de `TriageResult` (arquitectura §5). */
export function mockTriage(userText: string): TriageResult {
  const text = normalize(userText);
  const tipo = KEYWORDS.find(([, words]) => words.some((w) => text.includes(w)))?.[0] ?? 'otro';
  const emergencyWord = EMERGENCY_WORDS.some((w) => text.includes(w));
  const severidad =
    RED_TYPES.includes(tipo) || emergencyWord
      ? 'rojo'
      : AMBER_TYPES.includes(tipo)
        ? 'ambar'
        : 'verde';
  const zonaMatch = /\b(?:zona|nivel|tajo|frente|area|sector|galeria)\s+[a-z0-9-]+/.exec(text);
  const zona = zonaMatch ? zonaMatch[0] : null;
  const personas = /\b(\d+)\s+(?:personas|trabajadores|companeros|heridos)/.exec(text);
  const faltantes: MissingField[] = [];
  if (!zona) faltantes.push('zona');
  if (tipo === 'otro') faltantes.push('tipo');
  if (text.trim().length < 5) faltantes.push('descripcion');
  return {
    tipo,
    zona,
    ubicacion: null,
    descripcion: userText.trim().slice(0, 500),
    personasAfectadas: personas ? Number(personas[1]) : null,
    severidad,
    esEmergencia: tipo === 'persona_herida' || emergencyWord,
    confianza: tipo === 'otro' ? 0.4 : zona ? 0.85 : 0.7,
    emocionInferida: emergencyWord || severidad === 'rojo' ? 'apuro' : 'calma',
    faltantes,
  };
}

export class MockProvider implements LlmProvider {
  readonly name = 'mock' as const;
  readonly model = '';
  /** Entradas recibidas, para inspeccionarlas en los tests. */
  readonly calls: CompleteJsonInput[] = [];
  private readonly queue: MockResponse[];
  private readonly healthy: boolean;

  constructor(options: MockProviderOptions = {}) {
    this.queue = [...(options.responses ?? [])];
    this.healthy = options.healthy ?? true;
  }

  async completeJson(input: CompleteJsonInput): Promise<unknown> {
    this.calls.push(input);
    if (this.queue.length > 0) {
      const next = this.queue.shift();
      if (next instanceof Error) throw next;
      return typeof next === 'function' ? (next as (i: CompleteJsonInput) => unknown)(input) : next;
    }
    return mockTriage(input.user);
  }

  async health(): Promise<boolean> {
    return this.healthy;
  }
}
