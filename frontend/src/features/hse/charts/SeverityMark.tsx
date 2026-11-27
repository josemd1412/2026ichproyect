import type { RiskStatus } from '../../../design-system';

/** Formas del semáforo en una caja de 100 × 100 (las mismas de `StatusShape`, RNF-02). */
export const SHAPE_PATHS: Record<RiskStatus, string> = {
  controlado: 'M50 4a46 46 0 1 0 0.001 0Z',
  precaucion: 'M50 4 96 92H4Z',
  peligro: 'M31 4h38l27 27v38L69 96H31L4 69V31Z',
};

export const SHAPE_NAMES: Record<RiskStatus, string> = {
  controlado: 'círculo',
  precaucion: 'triángulo',
  peligro: 'octágono',
};

/**
 * Forma pequeña del semáforo junto a un texto que ya nombra la severidad (por eso es decorativa,
 * `aria-hidden`). Forma + color + texto: se distingue sin ver el color.
 */
export function SeverityMark({ status }: { status: RiskStatus }) {
  return (
    <svg
      className={`sm-hse-mark sm-hse-fill--${status}`}
      viewBox="0 0 100 100"
      aria-hidden="true"
      data-shape={SHAPE_NAMES[status]}
    >
      <path d={SHAPE_PATHS[status]} />
    </svg>
  );
}
