/**
 * Mensaje del asistente después del triage, con plantillas (sin un segundo LLM).
 *
 * Sigue la guía de voz: frases de ≤ 12 palabras, primero lo esencial (§3.3), confirmación según el
 * riesgo (§4), "Primero ponte a salvo" ante estrés o miedo (§6) y protocolo citado por su código
 * (§2.1, HU-05). Sin "error", "inválido" ni mayúsculas sostenidas (RNF-10).
 */
import type { ConfirmationMode, Emotion, RiskType, Severity, TriageResult } from '@safemine/shared';

/** Frase de seguridad que se antepone ante estrés o miedo (guía de voz §6, RF-17). */
export const SAFETY_FIRST = 'Primero ponte a salvo.';

/** Nombre hablado de cada tipo de riesgo. */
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

/** Nivel hablado de la severidad (el semáforo dice CONTROLADO, PRECAUCIÓN o PELIGRO). */
export const SEVERITY_LABELS: Readonly<Record<Severity, string>> = {
  verde: 'baja',
  ambar: 'media',
  rojo: 'alta',
};

export interface MessageParts {
  /** "Primero ponte a salvo." o `null`. */
  prefijo: string | null;
  /** "Derrame en zona 3, severidad media." */
  resumen: string;
  /** Cita del protocolo ("Según el protocolo P-DER-01: …") o la instrucción genérica. */
  protocolo: string;
  /** Pregunta o acción según el modo de confirmación. */
  pregunta: string;
}

export interface MessageInput {
  resultado: Pick<TriageResult, 'tipo' | 'zona' | 'severidad' | 'faltantes'>;
  modo: ConfirmationMode;
  /** Texto del protocolo ya formateado (cita o instrucción genérica). */
  protocolo: string;
  /** Emoción declarada o inferida. */
  emocion: Emotion | null;
  /** Zona donde está el operario, para proponerla si no dijo una (guía de voz §5). */
  zonaActual: string | null;
}

function question(input: MessageInput): string {
  const { resultado, modo, zonaActual } = input;
  switch (modo) {
    case 'ninguna':
      return 'Envío la alerta ahora.';
    case 'implicita':
      return 'Listo, lo envío.';
    case 'explicita':
      return resultado.severidad === 'rojo' ? '¿Envío la alerta?' : '¿Lo envío?';
    case 'aclaracion':
      if (resultado.faltantes.includes('zona')) {
        return zonaActual ? `¿Es en zona ${zonaActual}, donde estás?` : '¿En qué zona?';
      }
      if (resultado.faltantes.includes('tipo')) return '¿Qué tipo de riesgo es?';
      if (resultado.faltantes.includes('descripcion')) return '¿Qué pasó? Cuéntame un poco más.';
      return '¿Lo entendí bien?';
  }
}

export function buildMessageParts(input: MessageInput): MessageParts {
  const { tipo, zona, severidad } = input.resultado;
  const lugar = zona ? ` en zona ${zona}` : '';
  return {
    prefijo: input.emocion === 'estres' || input.emocion === 'miedo' ? SAFETY_FIRST : null,
    resumen: `${RISK_LABELS[tipo]}${lugar}, severidad ${SEVERITY_LABELS[severidad]}.`,
    protocolo: input.protocolo,
    pregunta: question(input),
  };
}

/** Une las partes en el orden de la guía: seguridad, resumen, protocolo y pregunta. */
export function joinMessage(parts: MessageParts): string {
  return [parts.prefijo, parts.resumen, parts.protocolo, parts.pregunta]
    .filter((p): p is string => Boolean(p))
    .join(' ');
}
