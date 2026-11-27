/**
 * Catálogo de *microcopy* del asistente (guía de voz §7). Organización:
 *
 * - `backchannel.ts`: frases mientras procesa y `createVariantPicker` (sin repetir la anterior).
 * - `catalog.ts`: frases por intención con ≥ 3 variantes, `pickPhrase` y `fillTemplate`.
 * - `help.ts`: P08 – ayuda contextual (3 ejemplos por pantalla y las 6 tarjetas de riesgo).
 * - `recognition.ts`: reconocimiento (P05, P09 y el botón "Reconocer" de S03).
 * - `audit.ts`: reglas de RNF-10 que `audit.test.ts` aplica a todas las frases de la app.
 *
 * Las frases propias de cada pantalla de FE3 y FE5 siguen en `features/operario/reportCopy.ts` y
 * `emergencyCopy.ts` (las que se repiten toman su texto de aquí) y también se auditan.
 */
export { BACKCHANNEL_VARIANTS, createVariantPicker, pickBackchannel } from './backchannel';
export type { BackchannelPhrase } from './backchannel';
export { PHRASE_CATALOG, fillTemplate, pickPhrase } from './catalog';
export type { PhraseIntent, TemplateVars } from './catalog';
export * from './help';
export * from './recognition';
export { auditPhrase, collectStrings, splitSentences, countWords } from './audit';
