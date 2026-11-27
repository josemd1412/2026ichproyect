import type { RiskCard } from '../../content/microcopy/help';

/**
 * Íconos lineales de las tarjetas de P08: trazo grueso, sin color propio (toman el del tema) y
 * siempre acompañados de texto (RNF-02). Estética industrial, nada infantil (informe §8.3).
 */
const PATHS: Record<RiskCard['icon'], string[]> = {
  // Gota sobre un charco.
  derrame: ['M24 6 C24 6 13 19 13 26 a11 11 0 0 0 22 0 C35 19 24 6 24 6 Z', 'M8 42 H40'],
  // Llama.
  fuego: ['M24 4 C27 13 36 17 36 29 a12 12 0 0 1 -24 0 C12 22 17 18 19 12 C21 18 24 19 24 4 Z'],
  // Rocas que caen sobre una base.
  derrumbe: ['M6 42 H42', 'M10 42 L17 30 L25 34 L31 24 L38 42', 'M20 8 l5 3 l-2 5 l-5 -1 Z'],
  // Rayo.
  electrico: ['M27 4 L12 27 H23 L20 44 L36 19 H25 Z'],
  // Mano de alto.
  acto: [
    'M14 26 V12 a3 3 0 0 1 6 0 V24',
    'M20 22 V8 a3 3 0 0 1 6 0 V22',
    'M26 22 V10 a3 3 0 0 1 6 0 V26',
    'M32 24 V16 a3 3 0 0 1 6 0 V30 C38 38 32 44 24 44 C17 44 13 40 10 34 L7 28 a3 3 0 0 1 5 -3 L14 28',
  ],
  // Micrófono.
  hablar: [
    'M18 8 a6 6 0 0 1 12 0 V24 a6 6 0 0 1 -12 0 Z',
    'M11 22 a13 13 0 0 0 26 0',
    'M24 35 V43',
  ],
};

export function RiskCardIcon({ icon }: { icon: RiskCard['icon'] }) {
  return (
    <svg className="sm-p08__icon" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      {PATHS[icon].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}
