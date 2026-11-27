import { BACKCHANNEL_VARIANTS, createVariantPicker } from './backchannel';

/**
 * Catálogo de frases del asistente por intención (guía de voz §7, NLG de la etapa 6).
 *
 * Cada intención de la guía tiene ≥ 3 variantes; el asistente elige una al azar sin repetir la
 * anterior (variedad conversacional, Lección 11). Las frases son plantillas con marcadores
 * `{supervisor}`, `{insignia}`, `{n}` o `{nombre}` que se completan con `fillTemplate`.
 *
 * Reglas (guía de voz §3.3, RNF-10): ≤ 12 palabras por oración, tuteo, tono adulto y calmado,
 * sin culpas, sin MAYÚSCULAS y sin "error", "inválido" ni "fatal". Las verifica `audit.test.ts`.
 *
 * Algunas intenciones las dice el servidor (agradecimiento al enviar, resumen del turno): se
 * listan aquí igual para auditarlas y para tener todo el tono del asistente en un solo lugar.
 */
export const PHRASE_CATALOG = {
  /** Mientras procesa (≤ 700 ms, sin esperar al backend). */
  backchannel: BACKCHANNEL_VARIANTS,
  /** Enviado + reconocimiento (lo elige BE10 al confirmar; HU-13 criterio 1). */
  enviado: [
    'Enviado. Gracias por cuidar a tu equipo.',
    'Listo, ya le llegó a {supervisor}.',
    'Enviado. Es tu {n}.º reporte esta semana.',
  ],
  /** No entendió (1.ª vez). */
  noEntendio: [
    'No logré entender la zona. ¿Me la repites?',
    'Se cortó un poco. ¿Lo dices otra vez?',
    'No te escuché bien. ¿Qué zona es?',
  ],
  /** No entendió (2.ª vez): abre P08 (HU-14, criterio 3). */
  noEntendioOtraVez: [
    'Te muestro unas opciones.',
    'Mejor te muestro unas opciones.',
    'Veamos unas opciones en pantalla.',
  ],
  /** Emergencia enviada (sin confirmación). */
  emergencia: [
    'Alerta enviada. Primero ponte a salvo.',
    'Ayuda en camino. Aléjate del peligro.',
    'Ya avisé a {supervisor} y a la brigada.',
  ],
  /** Sin señal (FE6). */
  sinSenal: [
    'Sin señal. Lo guardé y lo envío apenas haya conexión.',
    'No hay conexión; tu reporte está a salvo en el celular.',
    'Lo envío en cuanto vuelva la señal.',
  ],
  /** Acuse del supervisor (FE5). */
  acuseSupervisor: [
    '{supervisor} recibió tu reporte.',
    '{supervisor} ya está en eso.',
    '{supervisor} asignó la limpieza.',
  ],
  /** Botón "Reconocer" del supervisor (HU-18 criterio 1; si el evento no trae mensaje). */
  reconocimientoSupervisor: [
    '{supervisor} reconoció tu reporte.',
    '{supervisor} reconoció tu reporte. Gracias por avisar.',
    '{supervisor} destacó tu reporte. Gracias por cuidar al equipo.',
  ],
  /** Insignia nueva en P05 (HU-13 criterio 2). Sobria: sin "¡Felicidades!" infantiles. */
  insigniaNueva: [
    'Nueva insignia: {insignia}.',
    'Sumaste la insignia {insignia}.',
    'Ganaste la insignia {insignia}. Gracias por tu constancia.',
  ],
  /** Derivación a una persona (HU-14 criterio 4, RF-19). La pregunta es fija. */
  derivacionPregunta: ['¿Quieres que avise a tu supervisor?'],
  derivacionHecha: [
    'Listo, le avisé a {supervisor}.',
    'Ya le avisé a {supervisor}.',
    'Aviso enviado a {supervisor}.',
  ],
  derivacionRechazada: [
    'Está bien. Sigo aquí si me necesitas.',
    'De acuerdo. Di ayuda cuando quieras.',
    'Entendido. Puedes tocar una tarjeta cuando quieras.',
  ],
  derivacionFallida: [
    'No pude avisarle ahora. Usa la radio, por favor.',
    'El aviso no salió. Busca a tu supervisor o usa la radio.',
    'No logré enviar el aviso. Usa la radio, por favor.',
  ],
  /** Resumen del turno al cerrar sesión (lo redacta BE10; HU-13 criterio 3). */
  resumenTurno: [
    'Hoy tus {n} reportes ayudaron a cerrar 1 riesgo.',
    'Hoy hiciste {n} reportes. Ya están en manos de supervisión.',
    'Turno tranquilo. Gracias por estar atento a tu equipo.',
  ],
} as const satisfies Record<string, readonly string[]>;

export type PhraseIntent = keyof typeof PHRASE_CATALOG;

/** Valores para los marcadores de las plantillas. */
export type TemplateVars = Partial<Record<'supervisor' | 'insignia' | 'n' | 'nombre', string>>;

/** Reemplaza `{marcador}` por su valor. Un marcador sin valor se deja vacío y se limpian espacios. */
export function fillTemplate(template: string, vars: TemplateVars = {}): string {
  return template
    .replace(/\{(\w+)\}/g, (_, key: string) => vars[key as keyof TemplateVars] ?? '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/** Plantillas que solo se pueden usar si están todos sus marcadores. */
function usable(template: string, vars: TemplateVars): boolean {
  const keys = template.match(/\{(\w+)\}/g) ?? [];
  return keys.every((k) => Boolean(vars[k.slice(1, -1) as keyof TemplateVars]));
}

const pickers = new Map<string, () => string>();

/**
 * Elige una variante de la intención (sin repetir la anterior) y la completa. Solo considera las
 * variantes cuyos marcadores tienen valor; si ninguna sirve, usa la primera.
 */
export function pickPhrase(
  intent: PhraseIntent,
  vars: TemplateVars = {},
  random: () => number = Math.random,
): string {
  const variants = PHRASE_CATALOG[intent].filter((t) => usable(t, vars));
  const pool = variants.length > 0 ? variants : [PHRASE_CATALOG[intent][0]];
  const key = `${intent}:${pool.join('|')}`;
  let pick = pickers.get(key);
  if (!pick || random !== Math.random) {
    pick = createVariantPicker(pool, random);
    if (random === Math.random) pickers.set(key, pick);
  }
  return fillTemplate(pick(), vars);
}
