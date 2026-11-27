import './components.css';

export type RiskStatus = 'controlado' | 'precaucion' | 'peligro';
export type StatusShapeKind = 'circle' | 'triangle' | 'octagon';

interface StatusDefinition {
  shape: StatusShapeKind;
  glyph: string;
  label: string;
  /** Descripción para lectores de pantalla: estado + forma. */
  ariaLabel: string;
}

/**
 * Cada estado del semáforo combina color + forma + símbolo + texto (RNF-02, informe §2.3):
 * se reconoce aunque no se distinga el color (daltonismo) o no se pueda leer el texto.
 */
export const STATUS_DEFINITIONS: Record<RiskStatus, StatusDefinition> = {
  controlado: {
    shape: 'circle',
    glyph: '✓',
    label: 'CONTROLADO',
    ariaLabel: 'Estado: controlado (círculo con check)',
  },
  precaucion: {
    shape: 'triangle',
    glyph: '!',
    label: 'PRECAUCIÓN',
    ariaLabel: 'Estado: precaución (triángulo con signo de exclamación)',
  },
  peligro: {
    shape: 'octagon',
    glyph: '✕',
    label: 'PELIGRO',
    ariaLabel: 'Estado: peligro (octágono con aspa)',
  },
};

const SHAPE_PATHS: Record<StatusShapeKind, string> = {
  circle: 'M50 4a46 46 0 1 0 0.001 0Z',
  triangle: 'M50 4 96 92H4Z',
  octagon: 'M31 4h38l27 27v38L69 96H31L4 69V31Z',
};

/** Posición vertical del símbolo para que quede centrado en cada forma. */
const GLYPH_Y: Record<StatusShapeKind, number> = { circle: 52, triangle: 66, octagon: 52 };

export interface StatusShapeProps {
  status: RiskStatus;
  /** `full`: semáforo a pantalla completa (P04); `compact`: insignia en listas y tarjetas. */
  size?: 'full' | 'compact';
  className?: string;
}

export function StatusShape({ status, size = 'compact', className }: StatusShapeProps) {
  const def = STATUS_DEFINITIONS[status];
  const classes = ['sm-status', `sm-status--${status}`, `sm-status--${size}`, className]
    .filter(Boolean)
    .join(' ');
  return (
    <div
      className={classes}
      role="img"
      aria-label={def.ariaLabel}
      data-status={status}
      data-shape={def.shape}
    >
      <svg className="sm-status__shape" viewBox="0 0 100 100" aria-hidden="true">
        <path d={SHAPE_PATHS[def.shape]} fill="currentColor" />
        <text
          x="50"
          y={GLYPH_Y[def.shape]}
          textAnchor="middle"
          dominantBaseline="middle"
          className="sm-status__glyph"
        >
          {def.glyph}
        </text>
      </svg>
      <span className="sm-status__label" aria-hidden="true">
        {def.label}
      </span>
    </div>
  );
}
