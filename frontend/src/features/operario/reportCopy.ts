import type { Protocol, RiskType, Severity, TriageResult } from '@safemine/shared';
import { PHRASE_CATALOG } from '../../content/microcopy/catalog';
import type { RiskStatus } from '../../design-system';

/**
 * Textos del reporte por voz (P02–P05, P04b). Frases de la guía de voz §3.3, §4, §5 y §7:
 * ≤ 12 palabras, tuteo, sin "error" ni culpas (RNF-10).
 */

/** Etiqueta del botón principal (P02, HU-02). */
export const TALK_LABEL = 'Toca para hablar';
/** Mientras escucha, el mismo botón sirve para terminar. */
export const STOP_LABEL = 'Toca para terminar';
export const LISTENING_LABEL = 'Escuchando…';
export const PROCESSING_LABEL = 'Procesando…';
/** Aviso sobrio si el triage tarda (Ollama puede tardar hasta 15 s). */
export const STILL_PROCESSING_LABEL = 'Sigo ordenando tu reporte, un momento…';

export const DISCARDED_MESSAGE = 'Reporte descartado';
/** EVF.3: al deshacer un descarte, el borrador vuelve a P04 (guía de voz §8). */
export const DISCARD_RESTORED_MESSAGE = 'Recuperé tu reporte. ¿Lo envío?';
/** Plazo para deshacer un descarte (EVF.3), en segundos. */
export const DISCARD_UNDO_SECONDS = 10;

/** "Deshacer (8 s)" del aviso de P02 tras descartar (EVF.3). */
export function discardUndoLabel(seconds: number): string {
  return `Deshacer (${seconds} s)`;
}

/** EVF.1: cuenta regresiva del envío implícito con el TTS silenciado. */
export function autoSendCountdown(seconds: number): string {
  return `Se envía en ${seconds} s. Puedes corregir o cancelar.`;
}

/** EVF.4: corrección por toque en P04 (sin voz o con ruido extremo, Flujo 4). */
export const CORRECT_TYPE_LABEL = 'Cambiar tipo';
export const CORRECT_ZONE_LABEL = 'Cambiar zona';
export const CORRECT_PLACE_LABEL = 'Cambiar lugar';
export const CORRECT_TYPE_PROMPT = 'Toca el tipo de riesgo.';
export const CORRECT_PLACE_PROMPT = 'Escribe el lugar y guárdalo.';
export const PLACE_FIELD_LABEL = 'Lugar';
export const PLACE_SAVE_LABEL = 'Guardar lugar';
export const LEFT_AS_DRAFT_MESSAGE = 'Lo dejé como borrador. No se envió.';
/** Repregunta tras 15 s sin respuesta (HU-06, criterio 6). */
export const REPROMPT_MESSAGE = '¿Sigues ahí? ¿Lo envío? Di sí o cancelar.';
export const REPEAT_YES_MESSAGE = 'No te escuché bien. ¿Lo envío?';
export const NOT_UNDERSTOOD_MESSAGE = 'No te entendí. Di sí, corregir o cancelar.';
export const CORRECT_PROMPT = 'Dime qué corregir. Por ejemplo: la zona es 3.';
export const SEVERITY_BY_SUPERVISOR = 'La severidad la revisa tu supervisor. ¿Lo envío?';
export const TYPE_NOT_UNDERSTOOD = 'No reconocí ese tipo. Dilo de nuevo, por favor.';
export const NO_MORE_DETAILS = 'No hay más pasos. ¿Lo envío?';
export const FINISH_FIRST = 'Primero terminemos este reporte. ¿Lo envío?';
export const HELP_ON_SEMAPHORE = 'Puedes decir: sí, corregir la zona es 3, o cancelar.';
export const NO_REPORT_IN_PROGRESS = 'No hay un reporte en curso. Cuéntame el riesgo.';
export const SLOWER_MESSAGE = 'Listo, hablo más lento.';
export const FASTER_MESSAGE = 'Listo, hablo más rápido.';
export const SLOWEST_MESSAGE = 'Ya hablo lo más lento posible.';
export const FASTEST_MESSAGE = 'Ya hablo lo más rápido posible.';
export const ZONE_QUESTION = '¿En qué zona?';
export const ZONE_NOT_FOUND = 'No encontré esa zona. Elige una de la lista.';
export const SEND_FAILED_PREFIX = 'No pude enviarlo todavía.';
/** Primera variante de "Emergencia" del catálogo (guía de voz §7). */
export const EMERGENCY_SENT_MESSAGE: string = PHRASE_CATALOG.emergencia[0];

/** "¿Es en zona 3, donde estás?" (guía de voz §5, *default* inteligente). */
export function proposeCurrentZone(corto: string): string {
  return `¿Es en zona ${corto}, donde estás?`;
}

export function zoneChangedMessage(corto: string): string {
  return `Listo, zona ${corto}. ¿Lo envío?`;
}

/** Nombre visible de cada tipo de riesgo (el mismo que usa el mensaje del backend). */
export const RISK_LABELS: Readonly<Record<RiskType, string>> = {
  derrame: 'Derrame',
  caida_objetos: 'Caída de objetos',
  derrumbe: 'Derrumbe',
  incendio: 'Incendio',
  electrico: 'Riesgo eléctrico',
  gas: 'Presencia de gas',
  acto_inseguro: 'Acto inseguro',
  condicion_insegura: 'Condición insegura',
  epp_faltante: 'Falta de EPP',
  persona_herida: 'Persona herida',
  otro: 'Riesgo',
};

/** Semáforo: verde → CONTROLADO, ámbar → PRECAUCIÓN, rojo → PELIGRO (HU-04). */
export const SEVERITY_STATUS: Readonly<Record<Severity, RiskStatus>> = {
  verde: 'controlado',
  ambar: 'precaucion',
  rojo: 'peligro',
};

export const SEVERITY_LABELS: Readonly<Record<Severity, string>> = {
  verde: 'baja',
  ambar: 'media',
  rojo: 'alta',
};

/** Código del protocolo genérico del backend (no es un protocolo del catálogo). */
export const GENERIC_PROTOCOL_CODE = 'P-GEN-00';
export const GENERIC_INSTRUCTION = 'Aléjate del peligro y espera al supervisor.';
/** Máximo de pasos que se leen y muestran al inicio (HU-05, criterio 1). */
export const MAX_PROTOCOL_STEPS = 3;

function stripAccents(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
}

/** "derrame de aceite" → `derrame`; "caída de objetos" → `caida_objetos`. `null` si no se reconoce. */
export function resolveRiskType(value: string): RiskType | null {
  const text = stripAccents(value);
  if (!text) return null;
  for (const [tipo, label] of Object.entries(RISK_LABELS) as Array<[RiskType, string]>) {
    if (tipo === 'otro') continue;
    const name = stripAccents(label);
    if (text === name || text.startsWith(name) || text === tipo.replace('_', ' ')) return tipo;
  }
  const keywords: Array<[RegExp, RiskType]> = [
    [/derram|fuga de aceite/, 'derrame'],
    [/derrumb|desprendimiento|planchon/, 'derrumbe'],
    [/incendio|fuego|humo/, 'incendio'],
    [/electric|cable/, 'electrico'],
    [/\bgas\b/, 'gas'],
    [/herid|lesionad/, 'persona_herida'],
    [/casco|guantes|epp/, 'epp_faltante'],
    [/caida|cae/, 'caida_objetos'],
  ];
  return keywords.find(([pattern]) => pattern.test(text))?.[1] ?? null;
}

/** Resumen corto para la pantalla: "Derrame en zona 4, cerca del chute". */
export function buildSummary(
  triage: Pick<TriageResult, 'tipo' | 'zona' | 'ubicacion' | 'personasAfectadas'>,
): string {
  const parts = [RISK_LABELS[triage.tipo]];
  if (triage.zona) parts.push(`en zona ${triage.zona}`);
  let text = parts.join(' ');
  if (triage.ubicacion) text += `, ${triage.ubicacion}`;
  if (triage.personasAfectadas) {
    const n = triage.personasAfectadas;
    text += `, ${n} ${n === 1 ? 'persona afectada' : 'personas afectadas'}`;
  }
  return text;
}

export function isGenericProtocol(protocolo: Pick<Protocol, 'codigo'> | null): boolean {
  return !protocolo || protocolo.codigo === GENERIC_PROTOCOL_CODE;
}

/** Pasos que quedan tras los 3 primeros, más el detalle ("más detalles", HU-05 criterio 3). */
export function moreDetailsText(protocolo: Protocol | null): string | null {
  if (!protocolo) return null;
  const rest = protocolo.pasosInmediatos.slice(MAX_PROTOCOL_STEPS);
  const parts = [...rest];
  if (protocolo.detalle.trim()) parts.push(protocolo.detalle.trim());
  if (parts.length === 0) return null;
  const cita = isGenericProtocol(protocolo) ? '' : `Según el protocolo ${protocolo.codigo}: `;
  return `${cita}${parts.join(' ')}`;
}

export const VOICE_OFF_MESSAGE =
  'El permiso de voz está apagado. Actívalo en Mi perfil o toca Ayuda para reportar.';
