/**
 * Frases *backchannel* que dice el asistente mientras procesa (guía de voz §7).
 *
 * Se reproducen localmente al terminar de hablar, sin esperar al backend, para cumplir la
 * "primera respuesta audible ≤ 700 ms" (RNF-05, guía de voz §1.1).
 */
export const BACKCHANNEL_VARIANTS = [
  'Entendido, lo reviso…',
  'Ok, dame un segundo…',
  'Recibido, lo estoy ordenando…',
] as const;

export type BackchannelPhrase = (typeof BACKCHANNEL_VARIANTS)[number];

/**
 * Crea un selector que elige una variante al azar sin repetir la anterior
 * (variedad conversacional, guía de voz §7). Sirve para cualquier catálogo de frases.
 */
export function createVariantPicker<T>(
  variants: readonly T[],
  random: () => number = Math.random,
): () => T {
  if (variants.length === 0) throw new RangeError('El catálogo de frases está vacío.');
  let lastIndex = -1;
  return () => {
    if (variants.length === 1) return variants[0]!;
    // Se elige entre las demás variantes: nunca sale la misma dos veces seguidas.
    const candidates = variants.length - (lastIndex >= 0 ? 1 : 0);
    let index = Math.min(Math.floor(random() * candidates), candidates - 1);
    if (lastIndex >= 0 && index >= lastIndex) index += 1;
    lastIndex = index;
    return variants[index]!;
  };
}

/** Selector compartido de la app. */
export const pickBackchannel: () => BackchannelPhrase = createVariantPicker(BACKCHANNEL_VARIANTS);
