import type { RiskStatus } from '../../../design-system';
import { usePlatform } from '../../../app/AppShell';
import { ChartFigure } from './ChartFigure';
import { SHAPE_NAMES, SHAPE_PATHS } from './SeverityMark';

export interface BarItem {
  key: string;
  label: string;
  value: number;
  /** Estado del semáforo: la barra lleva su forma (círculo, triángulo u octágono) y su color. */
  status?: RiskStatus;
}

export interface BarChartProps {
  title: string;
  items: readonly BarItem[];
  /** Encabezado de la columna de etiquetas en la tabla alternativa. */
  labelHeader: string;
  /** Encabezado de la columna de valores. */
  valueHeader?: string;
  /** Formato del valor (por defecto, el número tal cual). */
  format?: (value: number) => string;
  /** Unidad para la descripción ("reportes", "fallos"…). */
  unit?: string;
  /** Descripción para el lector de pantalla; por defecto, total y categoría mayor. */
  description?: string;
}

/** Medidas del dibujo: en el celular el lienzo es angosto para que el texto no se encoja. */
const SIZES = {
  desktop: { width: 480, labelW: 176, valueW: 64 },
  mobile: { width: 330, labelW: 162, valueW: 46 },
};
const ROW = 36;
const BAR = 22;

/** Resumen textual del gráfico: total y categoría mayor (empates incluidos). */
export function describeBars(items: readonly BarItem[], unit: string, fmt: (v: number) => string) {
  const total = items.reduce((s, i) => s + i.value, 0);
  if (items.length === 0 || total === 0) return `Sin ${unit} en el rango.`;
  const max = Math.max(...items.map((i) => i.value));
  const top = items.filter((i) => i.value === max).map((i) => i.label);
  return (
    `${items.length} categorías, ${fmt(total)} ${unit} en total. ` +
    `Mayor: ${top.join(' y ')} con ${fmt(max)}.`
  );
}

/**
 * Barras horizontales en SVG propio (sin librerías). Cada barra lleva su etiqueta escrita y su
 * valor; las de severidad suman la forma del semáforo, así el color nunca es el único canal
 * (RNF-02, daltonismo). El SVG escala con `viewBox` y no provoca desplazamiento horizontal.
 */
export function BarChart({
  title,
  items,
  labelHeader,
  valueHeader = 'Reportes',
  format = String,
  unit = 'reportes',
  description,
}: BarChartProps) {
  const { width: WIDTH, labelW: LABEL_W, valueW: VALUE_W } = SIZES[usePlatform()];
  const max = Math.max(1, ...items.map((i) => i.value));
  const barSpace = WIDTH - LABEL_W - VALUE_W;
  const height = Math.max(1, items.length) * ROW + 8;
  return (
    <ChartFigure
      title={title}
      description={description ?? describeBars(items, unit, format)}
      table={{
        columns: [{ header: labelHeader }, { header: valueHeader, numeric: true }],
        rows: items.map((i) => [
          i.status ? `${i.label} (${SHAPE_NAMES[i.status]})` : i.label,
          format(i.value),
        ]),
      }}
    >
      {({ titleId, descId }) => (
        <svg
          className="sm-hse-svg"
          viewBox={`0 0 ${WIDTH} ${height}`}
          role="img"
          aria-labelledby={titleId}
          aria-describedby={descId}
          preserveAspectRatio="xMinYMin meet"
        >
          {items.map((item, index) => {
            const y = 4 + index * ROW;
            const w = Math.max(item.value > 0 ? 2 : 0, (item.value / max) * barSpace);
            const shapeX = LABEL_W - 26;
            return (
              <g key={item.key} data-bar={item.key} aria-hidden="true">
                <text
                  x={item.status ? shapeX - 6 : LABEL_W - 8}
                  y={y + ROW / 2}
                  className="sm-hse-svg__label"
                  textAnchor="end"
                  dominantBaseline="middle"
                >
                  {item.label}
                </text>
                {item.status ? (
                  <path
                    d={SHAPE_PATHS[item.status]}
                    transform={`translate(${shapeX} ${y + (ROW - 20) / 2}) scale(0.2)`}
                    className={`sm-hse-fill--${item.status} sm-hse-svg__shape`}
                  />
                ) : null}
                <rect
                  x={LABEL_W}
                  y={y + (ROW - BAR) / 2}
                  width={w}
                  height={BAR}
                  rx={3}
                  className={item.status ? `sm-hse-fill--${item.status}` : 'sm-hse-fill--accent'}
                />
                <text
                  x={LABEL_W + w + 6}
                  y={y + ROW / 2}
                  className="sm-hse-svg__value"
                  dominantBaseline="middle"
                >
                  {format(item.value)}
                </text>
              </g>
            );
          })}
        </svg>
      )}
    </ChartFigure>
  );
}
