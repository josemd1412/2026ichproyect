import { SEVERITIES, type AnalyticsResponse, type Severity } from '@safemine/shared';
import { SEVERITY_LABELS, SEVERITY_STATUS } from '../../supervisor/labels';
import { formatInt, formatPercent } from '../format';
import { SeverityMark } from './SeverityMark';

type Precision = AnalyticsResponse['precisionIA'];

/** Celda de la matriz: el total del par (severidad de la IA, severidad final del supervisor). */
export function matrixCell(matrix: Precision['matriz'], ia: Severity, final: Severity): number {
  return matrix.find((c) => c.ia === ia && c.final === final)?.total ?? 0;
}

/**
 * Matriz de confusión IA × final (plan de evaluación §3, RF-06) como tabla de datos: filas = lo
 * que propuso la IA, columnas = lo que fijó el supervisor. Cada celda muestra el número y una
 * barra de intensidad proporcional al máximo; la diagonal (coincidencias) se marca con borde y
 * con texto, no solo con color. Al ser una tabla, es su propia alternativa accesible.
 */
export function ConfusionMatrix({ precision }: { precision: Precision }) {
  const max = Math.max(1, ...precision.matriz.map((c) => c.total));
  const summary =
    precision.evaluados === 0
      ? 'Todavía no hay reportes con severidad final del supervisor en el rango.'
      : `La IA acertó en ${formatInt(precision.coincidencias)} de ${formatInt(
          precision.evaluados,
        )} reportes revisados (${formatPercent(precision.porcentaje)}).`;

  return (
    <figure className="sm-hse-chart" aria-labelledby="hse-matriz-titulo">
      <h3 id="hse-matriz-titulo">Severidad de la IA frente a la del supervisor</h3>
      <p className="sm-hse-chart__note">{summary}</p>
      <table className="sm-hse-table sm-hse-matrix">
        <caption>
          Matriz de confusión: filas = severidad propuesta por la IA; columnas = severidad final del
          supervisor. La diagonal marcada son las coincidencias.
        </caption>
        <thead>
          <tr>
            <td />
            {SEVERITIES.map((final) => (
              <th key={final} scope="col">
                <span className="sm-hse-matrix__head">
                  <SeverityMark status={SEVERITY_STATUS[final]} />
                  Final: {SEVERITY_LABELS[final]}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {SEVERITIES.map((ia) => (
            <tr key={ia}>
              <th scope="row">
                <span className="sm-hse-matrix__head">
                  <SeverityMark status={SEVERITY_STATUS[ia]} />
                  IA: {SEVERITY_LABELS[ia]}
                </span>
              </th>
              {SEVERITIES.map((final) => {
                const total = matrixCell(precision.matriz, ia, final);
                const match = ia === final;
                return (
                  <td
                    key={final}
                    className={`sm-hse-num sm-hse-matrix__cell${match ? ' sm-hse-matrix__cell--match' : ''}`}
                    data-cell={`${ia}-${final}`}
                  >
                    <span className="sm-hse-matrix__value">{formatInt(total)}</span>
                    {match ? <span className="sm-hse-matrix__tag">coincide</span> : null}
                    <span className="sm-hse-matrix__bar" aria-hidden="true">
                      <span style={{ width: `${(total / max) * 100}%` }} />
                    </span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
