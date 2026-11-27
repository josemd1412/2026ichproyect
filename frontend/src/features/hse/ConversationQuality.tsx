import { TELEMETRY_STAGES, type TelemetrySummaryResponse } from '@safemine/shared';
import { BarChart } from './charts/BarChart';
import { DataTable } from './charts/ChartFigure';
import {
  formatDecimal,
  formatInt,
  formatMs,
  formatPercent,
  NO_VALUE,
  STAGE_LABELS,
} from './format';
import type { Loadable } from './useHseData';

/** Diferencia máxima de WER entre grupos, en puntos porcentuales (RNF-20, HU-26 criterio 3). */
export const WER_GAP_THRESHOLD_PP = 5;

export interface WerEquity {
  /** Diferencia entre el grupo con más WER y el de menos, en puntos porcentuales. */
  gapPp: number | null;
  meets: boolean | null;
  worst: string | null;
  best: string | null;
}

/**
 * Equidad del ASR (plan de evaluación §3, auditoría de sesgo): misma regla que el backend (BE13),
 * la brecha entre el WER más alto y el más bajo no debe superar 5 pp. Con menos de dos grupos no
 * se puede comparar.
 */
export function werEquity(groups: TelemetrySummaryResponse['werPorGrupo']): WerEquity {
  if (groups.length < 2) return { gapPp: null, meets: null, worst: null, best: null };
  const worst = groups.reduce((a, b) => (b.wer > a.wer ? b : a));
  const best = groups.reduce((a, b) => (b.wer < a.wer ? b : a));
  const gapPp = Math.round((worst.wer - best.wer) * 10000) / 100;
  return { gapPp, meets: gapPp <= WER_GAP_THRESHOLD_PP, worst: worst.grupo, best: best.grupo };
}

function EquityIndicator({ equity }: { equity: WerEquity }) {
  if (equity.gapPp === null) {
    return (
      <p className="sm-hse-equity" data-equity="sin-datos">
        <strong>Equidad del reconocimiento:</strong> se necesitan al menos dos grupos de la
        auditoría para compararlos.
      </p>
    );
  }
  const gap = `${formatDecimal(equity.gapPp)} pp`;
  return equity.meets ? (
    <p className="sm-hse-equity sm-hse-equity--ok" data-equity="cumple">
      <span aria-hidden="true">✓ </span>
      <strong>Equidad del reconocimiento: cumple.</strong> La diferencia de WER entre grupos es de{' '}
      {gap} (máximo {WER_GAP_THRESHOLD_PP} pp).
    </p>
  ) : (
    <p className="sm-hse-equity sm-hse-equity--fail" data-equity="no-cumple">
      <span aria-hidden="true">✕ </span>
      <strong>Equidad del reconocimiento: no cumple.</strong> El grupo «{equity.worst}» tiene {gap}{' '}
      más de WER que «{equity.best}» (máximo {WER_GAP_THRESHOLD_PP} pp). Registrar como problema a
      corregir (RNF-20).
    </p>
  );
}

/**
 * Sección "Calidad de la conversación" de H01 (HU-26 criterios 2 y 3, plan de evaluación §3):
 * fallos por etapa, latencia p90, turnos promedio por diálogo y WER por grupo con su equidad.
 */
export function ConversationQuality({ state }: { state: Loadable<TelemetrySummaryResponse> }) {
  const data = state.data;
  return (
    <section className="sm-hse-section" aria-labelledby="hse-conversacion">
      <h2 id="hse-conversacion">Calidad de la conversación</h2>
      {state.status === 'error' ? (
        <p role="status" className="sm-hse-notice">
          No pudimos cargar la calidad de la conversación. {state.message}
        </p>
      ) : null}
      {!data ? (
        state.status === 'loading' ? (
          <p className="sm-hse-notice">Cargando la calidad de la conversación…</p>
        ) : null
      ) : (
        <ConversationContent data={data} />
      )}
    </section>
  );
}

function ConversationContent({ data }: { data: TelemetrySummaryResponse }) {
  const equity = werEquity(data.werPorGrupo);
  const failures = TELEMETRY_STAGES.map((etapa) => {
    const row = data.fallosPorEtapa.find((f) => f.etapa === etapa);
    return { etapa, fallos: row?.fallos ?? 0, total: row?.total ?? 0 };
  });
  const p90 = TELEMETRY_STAGES.map((etapa) => ({
    etapa,
    p90: data.latenciaP90Ms.find((l) => l.etapa === etapa)?.p90 ?? null,
  }));

  return (
    <>
      <dl className="sm-hse-cards sm-hse-cards--small">
        <div className="sm-hse-card">
          <dt>Diálogos registrados</dt>
          <dd>{formatInt(data.totalDialogos)}</dd>
        </div>
        <div className="sm-hse-card">
          <dt>Turnos promedio por diálogo</dt>
          <dd>
            {data.turnosPromedioPorDialogo === null
              ? NO_VALUE
              : formatDecimal(data.turnosPromedioPorDialogo)}
          </dd>
        </div>
        <div className="sm-hse-card">
          <dt>Interrupciones de la voz (barge-in)</dt>
          <dd>{formatInt(data.bargeIns)}</dd>
        </div>
      </dl>

      <div className="sm-hse-grid">
        <BarChart
          title="Fallos por etapa"
          labelHeader="Etapa"
          valueHeader="Fallos"
          unit="fallos"
          items={failures.map((f) => ({
            key: f.etapa,
            label: STAGE_LABELS[f.etapa].replace(/ \(.*\)$/, ''),
            value: f.fallos,
          }))}
          format={formatInt}
        />
        <div className="sm-hse-chart">
          <h3>Latencia p90 por etapa</h3>
          <DataTable
            caption="Tiempo dentro del cual responde el 90 % de las interacciones, por etapa"
            columns={[
              { header: 'Etapa' },
              { header: 'Latencia p90', numeric: true },
              { header: 'Fallos / eventos', numeric: true },
            ]}
            rows={p90.map((l) => {
              const f = failures.find((x) => x.etapa === l.etapa)!;
              return [
                STAGE_LABELS[l.etapa],
                formatMs(l.p90),
                `${formatInt(f.fallos)} / ${formatInt(f.total)}`,
              ];
            })}
          />
        </div>
      </div>

      <div className="sm-hse-grid">
        <BarChart
          title="WER por grupo de hablantes"
          labelHeader="Grupo"
          valueHeader="WER"
          description={
            data.werPorGrupo.length === 0
              ? 'Sin muestras de la auditoría en el rango.'
              : `WER por grupo: ${data.werPorGrupo
                  .map((g) => `${g.grupo} ${formatPercent(g.wer * 100)}`)
                  .join('; ')}.`
          }
          items={data.werPorGrupo.map((g) => ({
            key: g.grupo,
            label: g.grupo,
            value: g.wer * 100,
          }))}
          format={(v) => formatPercent(v)}
        />
        <div className="sm-hse-chart">
          <h3>Auditoría de sesgo del reconocimiento</h3>
          <EquityIndicator equity={equity} />
          <DataTable
            caption="Muestras de la auditoría por grupo"
            columns={[{ header: 'Grupo' }, { header: 'Muestras', numeric: true }]}
            rows={data.werPorGrupo.map((g) => [g.grupo, formatInt(g.muestras)])}
          />
        </div>
      </div>
    </>
  );
}
