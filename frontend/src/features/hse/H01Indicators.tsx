import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { SEVERITIES, type AnalyticsResponse } from '@safemine/shared';
import { toFriendlyMessage } from '../../core/api';
import { RISK_TYPE_LABELS, SEVERITY_LABELS, SEVERITY_STATUS } from '../supervisor/labels';
import { BarChart } from './charts/BarChart';
import { ConfusionMatrix } from './charts/ConfusionMatrix';
import { DailyChart } from './charts/DailyChart';
import { ConversationQuality } from './ConversationQuality';
import { exportCsv } from './exportCsv';
import {
  isValidRange,
  parseHseFilters,
  toAnalyticsQuery,
  withHseFilter,
  withoutHseFilters,
  type HseFilterKey,
  type HseFilters,
} from './filters';
import { formatInt, formatLongDay, formatMinutes, formatPercent, formatSeconds } from './format';
import { useHseData, useZoneCatalog } from './useHseData';
import './hse.css';

/** Mensaje de CU-09, flujo 3a. */
export const NO_DATA_MESSAGE = 'No hay reportes en estas fechas';

/**
 * H01 – Indicadores HSE 💻 (FE9; HU-19 criterios 1–3, HU-26, CU-09, RF-24). Para el ingeniero de
 * seguridad en la laptop: filtros en la URL, tarjetas de indicadores, gráficos SVG accesibles con
 * tabla alternativa, matriz de confusión IA × supervisor, exportación CSV y calidad de la
 * conversación. Diseñada para verse completa a 1280 px sin desplazamiento horizontal.
 */
export function H01Indicators() {
  const [params, setParams] = useSearchParams();
  const key = params.toString();
  const filters = useMemo(() => parseHseFilters(new URLSearchParams(key)), [key]);
  const validRange = isValidRange(filters);
  const [reloadKey, setReloadKey] = useState(0);
  const { analytics, telemetry } = useHseData(filters, reloadKey);
  const catalog = useZoneCatalog();

  const setFilter = (name: HseFilterKey, value: string) =>
    setParams(withHseFilter(params, name, value), { replace: true });

  const data = analytics.data;
  const empty = analytics.status === 'ready' && analytics.data.total === 0;

  return (
    <div className="sm-hse" data-view="h01">
      <header className="sm-hse__header">
        <div>
          <h1>Indicadores de seguridad</h1>
          <p className="sm-hse__range">
            Del {formatLongDay(filters.desde)} al {formatLongDay(filters.hasta)}
          </p>
        </div>
        <ExportButton filters={filters} disabled={!validRange} />
      </header>

      <FilterBar
        filters={filters}
        catalog={catalog}
        validRange={validRange}
        onChange={setFilter}
        onClear={() => setParams(withoutHseFilters(params), { replace: true })}
      />

      <div role="status" aria-live="polite" className="sm-hse__status">
        {validRange && analytics.status === 'loading' ? 'Cargando indicadores…' : null}
      </div>

      {validRange && analytics.status === 'error' ? (
        <div className="sm-hse-notice" role="alert">
          <p>No pudimos cargar los indicadores. {analytics.message}</p>
          <button
            type="button"
            className="sm-hse-button"
            onClick={() => setReloadKey((n) => n + 1)}
          >
            Reintentar
          </button>
        </div>
      ) : null}

      {validRange && empty ? (
        <section className="sm-hse-section sm-hse-empty" aria-labelledby="hse-sin-datos">
          <h2 id="hse-sin-datos">{NO_DATA_MESSAGE}</h2>
          <p>Amplía el rango de fechas o quita el filtro de zona o turno.</p>
        </section>
      ) : null}

      {validRange && data && !empty ? <Indicators data={data} /> : null}

      <ConversationQuality state={telemetry} />
    </div>
  );
}

interface FilterBarProps {
  filters: HseFilters;
  catalog: ReturnType<typeof useZoneCatalog>;
  validRange: boolean;
  onChange: (name: HseFilterKey, value: string) => void;
  onClear: () => void;
}

function FilterBar({ filters, catalog, validRange, onChange, onClear }: FilterBarProps) {
  // Si la URL trae una zona o un turno que no está en el catálogo, se muestra igual.
  const zonas = catalog.zonas.some((z) => z.id === filters.zona)
    ? catalog.zonas
    : filters.zona
      ? [...catalog.zonas, { id: filters.zona, nombre: filters.zona, areaId: '' }]
      : catalog.zonas;
  const turnos = catalog.turnos.some((t) => t.id === filters.turno)
    ? catalog.turnos
    : filters.turno
      ? [
          ...catalog.turnos,
          { id: filters.turno, nombre: filters.turno, horaInicio: '', horaFin: '' },
        ]
      : catalog.turnos;

  return (
    <section className="sm-hse-filters" aria-label="Filtros">
      <div className="sm-hse-filters__field">
        <label htmlFor="hse-desde">Desde</label>
        <input
          id="hse-desde"
          type="date"
          value={filters.desde}
          max={filters.hasta}
          onChange={(e) => e.target.value && onChange('desde', e.target.value)}
          aria-invalid={!validRange || undefined}
          aria-describedby={!validRange ? 'hse-rango-ayuda' : undefined}
        />
      </div>
      <div className="sm-hse-filters__field">
        <label htmlFor="hse-hasta">Hasta</label>
        <input
          id="hse-hasta"
          type="date"
          value={filters.hasta}
          min={filters.desde}
          onChange={(e) => e.target.value && onChange('hasta', e.target.value)}
          aria-invalid={!validRange || undefined}
          aria-describedby={!validRange ? 'hse-rango-ayuda' : undefined}
        />
      </div>
      <div className="sm-hse-filters__field">
        <label htmlFor="hse-zona">Zona</label>
        <select
          id="hse-zona"
          value={filters.zona ?? ''}
          onChange={(e) => onChange('zona', e.target.value)}
        >
          <option value="">Todas las zonas</option>
          {zonas.map((z) => (
            <option key={z.id} value={z.id}>
              {z.nombre}
            </option>
          ))}
        </select>
      </div>
      <div className="sm-hse-filters__field">
        <label htmlFor="hse-turno">Turno</label>
        <select
          id="hse-turno"
          value={filters.turno ?? ''}
          onChange={(e) => onChange('turno', e.target.value)}
        >
          <option value="">Todos los turnos</option>
          {turnos.map((t) => (
            <option key={t.id} value={t.id}>
              {t.nombre}
            </option>
          ))}
        </select>
      </div>
      <button type="button" className="sm-hse-button sm-hse-button--ghost" onClick={onClear}>
        Últimos 30 días, sin filtros
      </button>
      {!validRange ? (
        <p id="hse-rango-ayuda" className="sm-hse-filters__help" role="alert">
          La fecha «Desde» debe ser anterior o igual a «Hasta».
        </p>
      ) : null}
    </section>
  );
}

function ExportButton({ filters, disabled }: { filters: HseFilters; disabled: boolean }) {
  const [state, setState] = useState<
    | { kind: 'idle' }
    | { kind: 'busy' }
    | { kind: 'done'; file: string }
    | { kind: 'error'; message: string }
  >({ kind: 'idle' });

  const onExport = async () => {
    setState({ kind: 'busy' });
    try {
      const file = await exportCsv(toAnalyticsQuery(filters));
      setState({ kind: 'done', file });
    } catch (error) {
      setState({ kind: 'error', message: toFriendlyMessage(error) });
    }
  };

  return (
    <div className="sm-hse-export">
      <button
        type="button"
        className="sm-hse-button sm-hse-button--primary"
        onClick={() => void onExport()}
        disabled={disabled || state.kind === 'busy'}
        aria-describedby="hse-export-ayuda"
      >
        {state.kind === 'busy' ? 'Preparando CSV…' : 'Exportar CSV'}
      </button>
      <p id="hse-export-ayuda" className="sm-hse-export__help">
        Todos los campos y eventos de los reportes con los filtros actuales.
      </p>
      <p role="status" aria-live="polite" className="sm-hse-export__status">
        {state.kind === 'done' ? `Descargamos ${state.file}.` : null}
        {state.kind === 'error' ? `No pudimos exportar el CSV. ${state.message}` : null}
      </p>
    </div>
  );
}

function Indicators({ data }: { data: AnalyticsResponse }) {
  const severity = SEVERITIES.slice()
    .reverse()
    .map((s) => ({
      key: s,
      label: SEVERITY_LABELS[s],
      value: data.porSeveridad.find((x) => x.clave === s)?.total ?? 0,
      status: SEVERITY_STATUS[s],
    }));

  const ia = data.precisionIA;
  return (
    <>
      <section className="sm-hse-section" aria-labelledby="hse-resumen">
        <h2 id="hse-resumen">Resumen del periodo</h2>
        <dl className="sm-hse-cards">
          <Card label="Reportes" value={formatInt(data.total)} />
          <Card
            label="Emergencias"
            value={formatInt(data.emergencias)}
            note={
              data.total
                ? `${formatPercent((data.emergencias / data.total) * 100)} del total`
                : undefined
            }
          />
          <Card label="Tiempo medio de acuse" value={formatSeconds(data.tiempoMedioAcuseS)} />
          <Card
            label="Tiempo medio de cierre"
            value={formatMinutes(data.tiempoMedioCierreMin)}
            note={`${formatInt(data.cerrados)} reportes cerrados`}
          />
          <Card label="Mediana de cierre" value={formatMinutes(data.tiempoMedianaCierreMin)} />
          <Card
            label="Precisión de la IA"
            value={formatPercent(ia.porcentaje)}
            note={`${formatInt(ia.coincidencias)} de ${formatInt(ia.evaluados)} revisados por el supervisor`}
          />
          <Card
            label="Clasificados por reglas"
            value={formatPercent(data.porcentajeReglas)}
            note={`${formatInt(data.clasificadosPorReglas)} reportes sin la IA`}
          />
        </dl>
      </section>

      <section className="sm-hse-section" aria-labelledby="hse-graficos">
        <h2 id="hse-graficos">Reportes del periodo</h2>
        <div className="sm-hse-grid">
          <BarChart
            title="Reportes por zona"
            labelHeader="Zona"
            items={data.porZona.map((z) => ({ key: z.clave, label: z.clave, value: z.total }))}
            format={formatInt}
          />
          <BarChart
            title="Reportes por tipo de riesgo"
            labelHeader="Tipo de riesgo"
            items={data.porTipo.map((t) => ({
              key: t.clave,
              label: RISK_TYPE_LABELS[t.clave],
              value: t.total,
            }))}
            format={formatInt}
          />
          <BarChart
            title="Reportes por severidad"
            labelHeader="Severidad"
            items={severity}
            format={formatInt}
          />
          <ConfusionMatrix precision={ia} />
        </div>
        <DailyChart points={data.serieDiaria} />
      </section>
    </>
  );
}

function Card({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="sm-hse-card">
      <dt>{label}</dt>
      <dd>
        <span className="sm-hse-card__value">{value}</span>
        {note ? <span className="sm-hse-card__note">{note}</span> : null}
      </dd>
    </div>
  );
}
