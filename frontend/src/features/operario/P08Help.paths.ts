import { HELP_CONTEXTS } from '../../content/microcopy/help';
import type { HelpContext } from '../../content/microcopy/help';
import { EXTERNAL_PATHS } from './useFlowRoute';

/**
 * Cómo se llega a P08: la pantalla de origen va en la *query* (`?desde=P04`, sobrevive a una
 * recarga) y el motivo en el estado de navegación.
 */
export interface HelpLocationState {
  /** Se abrió sola tras 2 fallos seguidos (HU-14, criterio 3). */
  auto?: boolean;
  /** Preguntar "¿Quieres que avise a tu supervisor?" (HU-14, criterio 4). */
  offer?: boolean;
}

/** `/operario/ayuda?desde=P04`. */
export function helpPath(context: HelpContext = 'P02'): string {
  return `${EXTERNAL_PATHS.help}?desde=${context}`;
}

/** Pantalla de origen a partir de la *query*. Sin ella (botón "?" de P02), P02. */
export function helpContextFrom(search: string): HelpContext {
  const value = new URLSearchParams(search).get('desde');
  return (HELP_CONTEXTS as readonly string[]).includes(value ?? '')
    ? (value as HelpContext)
    : 'P02';
}
