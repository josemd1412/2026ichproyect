/**
 * Temas de color de SafeMine (informe §2.3 y §8.3, RNF-02 y RNF-03).
 *
 * Esta es la fuente única de los colores: el `ThemeProvider` los vuelca como variables CSS
 * (`--color-*`) y el test de contraste los lee para verificar que cada par texto/fondo
 * cumple ≥ 7:1 (WCAG AAA).
 *
 * Semáforo con paleta segura para deuteranopía y protanopía (basada en Okabe-Ito):
 * - controlado: verde azulado claro con texto negro;
 * - precaución: ámbar con texto negro;
 * - peligro: rojo oscuro con texto blanco.
 * Además del tono, los tres estados se separan por luminosidad (claro, medio, oscuro) y por
 * forma + texto (`StatusShape`), así que el color nunca es el único canal.
 */

// Mismos valores que el enum de temas de @safemine/shared (B2): oscuro | claro | sol.
export const THEME_NAMES = ['oscuro', 'claro', 'sol'] as const;
export type ThemeName = (typeof THEME_NAMES)[number];

export const DEFAULT_THEME: ThemeName = 'claro';

export interface ThemeColors {
  /** Fondo de la página. */
  bg: string;
  /** Fondo de tarjetas, cabeceras y paneles. */
  surface: string;
  /** Texto principal. */
  text: string;
  /** Texto secundario (en `sol` (sol directo) es igual a `text`: sin grises intermedios). */
  textMuted: string;
  /** Bordes y separadores. */
  border: string;
  /** Amarillo de seguridad (botón principal, foco). */
  accent: string;
  /** Texto sobre `accent`. */
  onAccent: string;
  /** Texto de acento sobre `bg` (títulos destacados). */
  accentText: string;
  /** Anillo de foco visible. */
  focus: string;
  /** Micrófono abierto: azul, distinto del semáforo y seguro para daltonismo. */
  escuchando: string;
  onEscuchando: string;
  controlado: string;
  onControlado: string;
  precaucion: string;
  onPrecaucion: string;
  peligro: string;
  onPeligro: string;
}

const SEMAFORO = {
  escuchando: '#5CD0FF',
  onEscuchando: '#000000',
  controlado: '#2EC4A0',
  onControlado: '#000000',
  precaucion: '#FFB000',
  onPrecaucion: '#000000',
  peligro: '#A8001C',
  onPeligro: '#FFFFFF',
} as const;

const SAFETY_YELLOW = '#FFD500';

export const THEMES: Record<ThemeName, ThemeColors> = {
  /** Opcional (perfil): alto contraste para interior mina y poca luz. */
  oscuro: {
    bg: '#0C0E11',
    surface: '#1B2027',
    text: '#F7F7F2',
    textMuted: '#CDD2D8',
    border: '#66707C',
    accent: SAFETY_YELLOW,
    onAccent: '#000000',
    accentText: SAFETY_YELLOW,
    focus: SAFETY_YELLOW,
    ...SEMAFORO,
  },
  /** Por defecto. */
  claro: {
    bg: '#FFFFFF',
    surface: '#EFEDE6',
    text: '#111111',
    textMuted: '#3D3D3D',
    border: '#6B6B6B',
    accent: SAFETY_YELLOW,
    onAccent: '#000000',
    accentText: '#000000',
    focus: '#000000',
    ...SEMAFORO,
  },
  /** Sol directo (tajo, obra): máximo brillo, solo blanco y negro puros, sin grises. */
  sol: {
    bg: '#FFFFFF',
    surface: '#FFFFFF',
    text: '#000000',
    textMuted: '#000000',
    border: '#000000',
    accent: SAFETY_YELLOW,
    onAccent: '#000000',
    accentText: '#000000',
    focus: '#000000',
    ...SEMAFORO,
  },
};

/** Etiquetas visibles en español (selector de tema del perfil, P09). */
export const THEME_LABELS: Record<ThemeName, string> = {
  oscuro: 'Oscuro',
  claro: 'Claro',
  sol: 'Sol directo',
};

/** Pares [texto, fondo] que deben cumplir contraste ≥ 7:1 en cada tema. */
export const TEXT_BACKGROUND_PAIRS: ReadonlyArray<
  readonly [foreground: keyof ThemeColors, background: keyof ThemeColors]
> = [
  ['text', 'bg'],
  ['text', 'surface'],
  ['textMuted', 'bg'],
  ['textMuted', 'surface'],
  ['accentText', 'bg'],
  ['onEscuchando', 'escuchando'],
  ['onAccent', 'accent'],
  ['onControlado', 'controlado'],
  ['onPrecaucion', 'precaucion'],
  ['onPeligro', 'peligro'],
];

export function isThemeName(value: unknown): value is ThemeName {
  return typeof value === 'string' && (THEME_NAMES as readonly string[]).includes(value);
}

/** Convierte `textMuted` en `--color-text-muted`. */
function toCssVarName(key: string): string {
  return `--color-${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;
}

/** Variables CSS de un tema, listas para `style.setProperty`. */
export function themeCssVariables(theme: ThemeName): Record<string, string> {
  return Object.fromEntries(
    Object.entries(THEMES[theme]).map(([key, value]) => [toCssVarName(key), value]),
  );
}
