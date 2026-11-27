/**
 * Roles y plataformas (arquitectura §4.2, informe §4.1 y RNF-13).
 *
 * Una sola PWA con dos interfaces, mobile-first:
 * - 📱 `mobile` (prioritaria): operario siempre; supervisor en campo.
 * - 💻 `desktop` (≥ 1280 px): supervisor en la caseta e ingeniero HSE.
 *
 * Nota: el tipo `Role` es local mientras B2 publica los tipos compartidos en `@safemine/shared`;
 * cuando existan, este archivo debe reexportarlos en lugar de definirlos.
 */

export const ROLES = ['operario', 'supervisor', 'hse'] as const;
export type Role = (typeof ROLES)[number];

export const PLATFORMS = ['mobile', 'desktop'] as const;
export type Platform = (typeof PLATFORMS)[number];

/** Ancho mínimo (px) de la interfaz desktop. */
export const DESKTOP_MIN_WIDTH = 1280;

export const ROLE_LABELS: Record<Role, string> = {
  operario: 'Operario',
  supervisor: 'Supervisor',
  hse: 'Ingeniero HSE',
};

/**
 * Elige la interfaz según el rol y el ancho de la ventana.
 * El operario siempre usa la interfaz celular, aunque abra la app en una pantalla grande.
 */
export function selectPlatform(role: Role, viewportWidth: number): Platform {
  if (role === 'operario') return 'mobile';
  return viewportWidth >= DESKTOP_MIN_WIDTH ? 'desktop' : 'mobile';
}
