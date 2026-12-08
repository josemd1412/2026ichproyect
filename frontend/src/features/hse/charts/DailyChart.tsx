import { usePlatform } from '../../../app/AppShell';
import { formatDay, formatDecimal, formatInt, formatLongDay } from '../format';
import { ChartFigure } from './ChartFigure';

export interface DailyPoint {
  fecha: string;
  total: number;
}

/** Lienzo angosto en el celular para que las fechas no se encojan. */
const WIDTHS = { desktop: 960, mobile: 340 };
const HEIGHT = 220;
const LEFT = 40;
const RIGHT = 12;
const TOP = 16;
const BOTTOM = 32;

/** Resumen de la serie: total, promedio diario y el día con más reportes. */
export function describeSeries(points: readonly DailyPoint[]): string {
  const total = points.reduce((s, p) => s + p.total, 0);
  if (points.length === 0 || total === 0) return 'Sin reportes en el rango.';
  const peak = points.reduce((a, b) => (b.total > a.total ? b : a));
  const avg = total / points.length;
  return (
    `${points.length} días, ${formatInt(total)} reportes, ` +
    `promedio de ${formatDecimal(avg)} por día. ` +
    `Día con más reportes: ${formatLongDay(peak.fecha)} con ${formatInt(peak.total)}.`
  );
}

/** Cada cuántos días se rotula el eje X para que las etiquetas no se encimen. */
function tickStep(days: number): number {
  if (days <= 10) return 1;
  if (days <= 31) return 5;
  if (days <= 92) return 14;
  return 30;
}

/**
 * Serie diaria de reportes en columnas, SVG propio. Eje Y con el máximo y la mitad, eje X con
 * fechas espaciadas; la tabla alternativa lista todos los días.
 */
export function DailyChart({ points }: { points: readonly DailyPoint[] }) {
  const mobile = usePlatform() === 'mobile';
  const WIDTH = WIDTHS[mobile ? 'mobile' : 'desktop'];
  const max = Math.max(1, ...points.map((p) => p.total));
  const plotW = WIDTH - LEFT - RIGHT;
  const plotH = HEIGHT - TOP - BOTTOM;
  const slot = plotW / Math.max(1, points.length);
  const barW = Math.max(1, slot * 0.7);
  // En el celular caben menos fechas en el eje.
  const step = tickStep(points.length) * (mobile ? 2 : 1);
  const yTicks = [0, Math.round(max / 2), max].filter((v, i, a) => a.indexOf(v) === i);

  return (
    <ChartFigure
      title="Reportes por día"
      description={describeSeries(points)}
      className="sm-hse-chart--wide"
      table={{
        columns: [{ header: 'Fecha' }, { header: 'Reportes', numeric: true }],
        rows: points.map((p) => [formatLongDay(p.fecha), formatInt(p.total)]),
      }}
    >
      {({ titleId, descId }) => (
        <svg
          className="sm-hse-svg"
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          role="img"
          aria-labelledby={titleId}
          aria-describedby={descId}
        >
          <g aria-hidden="true">
            {yTicks.map((v) => {
              const y = TOP + plotH - (v / max) * plotH;
              return (
                <g key={v}>
                  <line x1={LEFT} x2={WIDTH - RIGHT} y1={y} y2={y} className="sm-hse-svg__grid" />
                  <text
                    x={LEFT - 6}
                    y={y}
                    textAnchor="end"
                    dominantBaseline="middle"
                    className="sm-hse-svg__value"
                  >
                    {v}
                  </text>
                </g>
              );
            })}
            {points.map((p, i) => {
              const h = (p.total / max) * plotH;
              const x = LEFT + i * slot + (slot - barW) / 2;
              return (
                <g key={p.fecha} data-day={p.fecha}>
                  <rect
                    x={x}
                    y={TOP + plotH - h}
                    width={barW}
                    height={h}
                    className="sm-hse-fill--accent"
                  />
                  {i % step === 0 || (!mobile && i === points.length - 1) ? (
                    <text
                      x={x + barW / 2}
                      y={HEIGHT - 10}
                      textAnchor="middle"
                      className="sm-hse-svg__label"
                    >
                      {formatDay(p.fecha)}
                    </text>
                  ) : null}
                </g>
              );
            })}
          </g>
        </svg>
      )}
    </ChartFigure>
  );
}
