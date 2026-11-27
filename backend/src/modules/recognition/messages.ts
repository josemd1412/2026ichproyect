/**
 * Mensajes de reconocimiento (BE10; HU-13 criterio 1; guía de voz §3.3 y §7).
 *
 * Reglas de estilo que cumplen todas las variantes:
 * - ≤ 12 palabras, tono cálido y adulto (sin "¡Muy bien!" infantiles ni MAYÚSCULAS).
 * - El nombre del operario aparece como mucho 1 vez (solo en la variante `nombre`).
 * - Nunca hay culpa ni comparación con otros: no se menciona lo que "faltó".
 * - Se elige una al azar sin repetir la anterior del mismo usuario.
 */

export interface ThanksContext {
  /** Primer nombre del operario (vacío si no se conoce). */
  nombre: string;
  /** Primer nombre del supervisor de la sala (null si la sala no tiene supervisor). */
  supervisor: string | null;
  /** Reportes válidos en los últimos 7 días, incluido este. */
  semana: number;
}

export interface ThanksVariant {
  key: string;
  template: string;
  /** La variante solo se usa si el contexto tiene los datos que necesita. */
  available: (ctx: ThanksContext) => boolean;
}

/** Variantes de "Enviado + reconocimiento" (guía de voz §7) más dos propias del mismo tono. */
export const THANKS_VARIANTS: readonly ThanksVariant[] = [
  {
    key: 'equipo',
    template: 'Enviado. Gracias por cuidar a tu equipo.',
    available: () => true,
  },
  {
    key: 'supervisor',
    template: 'Listo, ya le llegó a {supervisor}.',
    available: (ctx) => Boolean(ctx.supervisor),
  },
  {
    key: 'semana',
    template: 'Enviado. Es tu {n}.º reporte esta semana.',
    available: (ctx) => ctx.semana >= 2,
  },
  {
    key: 'nombre',
    template: 'Gracias, {nombre}. Tu aviso ya está en camino.',
    available: (ctx) => Boolean(ctx.nombre),
  },
  {
    key: 'cuadrilla',
    template: 'Recibido. Tu mirada ayuda a cuidar a la cuadrilla.',
    available: () => true,
  },
];

export function renderThanks(variant: ThanksVariant, ctx: ThanksContext): string {
  return variant.template
    .replace('{nombre}', ctx.nombre)
    .replace('{supervisor}', ctx.supervisor ?? '')
    .replace('{n}', String(ctx.semana));
}

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Reconoce qué variante produjo un mensaje guardado (los marcadores aceptan cualquier valor). */
export function variantOf(message: string | null | undefined): string | null {
  if (!message) return null;
  for (const variant of THANKS_VARIANTS) {
    const pattern = variant.template
      .split(/\{[a-z]+\}/)
      .map(escapeRegExp)
      .join('.+?');
    if (new RegExp(`^${pattern}$`).test(message)) return variant.key;
  }
  return null;
}

/**
 * Elige una variante disponible distinta de la anterior (si hay alternativa) y la redacta.
 * `random` devuelve un número en [0, 1) (inyectable en tests).
 */
export function pickThanks(
  ctx: ThanksContext,
  previousMessage: string | null,
  random: () => number = Math.random,
): { key: string; mensaje: string } {
  const available = THANKS_VARIANTS.filter((v) => v.available(ctx));
  const previous = variantOf(previousMessage);
  const fresh = available.filter((v) => v.key !== previous);
  const pool = fresh.length > 0 ? fresh : available;
  const index = Math.min(pool.length - 1, Math.floor(random() * pool.length));
  const variant = pool[index]!;
  return { key: variant.key, mensaje: renderThanks(variant, ctx) };
}

/** Mensaje del botón "Reconocer" (HU-18, criterio 1). */
export function supervisorMessage(supervisor: string): string {
  return supervisor
    ? `${supervisor} reconoció tu reporte. ¡Gracias por cuidar a tu equipo!`
    : 'Tu supervisión reconoció tu reporte. ¡Gracias por cuidar a tu equipo!';
}

/**
 * Resumen reflexivo del turno (HU-13, criterio 3). Sin reportes, el mensaje agradece la atención
 * y no reprocha nada (HU-13, criterio 4).
 */
export function shiftSummaryMessage(reportes: number, cerrados: number): string {
  if (reportes === 0) return 'Turno tranquilo. Gracias por estar atento a tu equipo.';
  const riesgos = cerrados === 1 ? '1 riesgo' : `${cerrados} riesgos`;
  if (cerrados > 0) {
    return reportes === 1
      ? `Hoy tu reporte ayudó a cerrar ${riesgos}.`
      : `Hoy tus ${reportes} reportes ayudaron a cerrar ${riesgos}.`;
  }
  return reportes === 1
    ? 'Hoy hiciste 1 reporte. Ya está en manos de supervisión.'
    : `Hoy hiciste ${reportes} reportes. Ya están en manos de supervisión.`;
}

/** Primer nombre ("Rosa Huamán" → "Rosa"). */
export function firstName(nombre: string | null | undefined): string {
  return nombre?.trim().split(/\s+/)[0] ?? '';
}
