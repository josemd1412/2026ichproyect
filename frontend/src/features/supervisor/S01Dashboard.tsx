import {
  REPORT_STATES,
  SEVERITIES,
  type Report,
  type ReportState,
  type Severity,
} from '@safemine/shared';
import { useSession } from '../../app/session';
import { STATUS_DEFINITIONS } from '../../design-system';
import { useIsBrigade, useZoneLabel } from './brigade';
import { AlertCard } from './components/AlertCard';
import { FilterDropdowns } from './components/FilterDropdowns';
import {
  connectedLabel,
  effectiveSeverity,
  SEVERITY_LABELS,
  SEVERITY_STATUS,
  STATE_LABELS,
} from './labels';
import { useSupervisorRealtime } from './SupervisorScreen';
import { NO_FILTER, useSupervisorStore } from './supervisorStore';

/** Estados que se cuentan en S01 (la sala nunca ve borradores; los anulados salen de la lista). */
const COUNTED_STATES = REPORT_STATES.filter(
  (s): s is Exclude<ReportState, 'BORRADOR' | 'ANULADO'> => s !== 'BORRADOR' && s !== 'ANULADO',
);

function countBy<K extends string>(reports: readonly Report[], key: (r: Report) => K) {
  const counts = new Map<K, number>();
  for (const r of reports) counts.set(key(r), (counts.get(key(r)) ?? 0) + 1);
  return counts;
}

/**
 * S01 compacto 📱 (HU-17 criterio 4, HU-15 criterios 3 y 4): operarios conectados (la sala ya
 * está en la cabecera de la app), dos filtros desplegables (tipo y estado, con sus contadores) y
 * la lista de alertas en el orden del servidor (peligro primero y luego la más reciente). Se
 * actualiza en vivo. La brigada ve las de peligro de todas las zonas.
 * Los filtros avanzados y la vista completa son de la interfaz desktop (FE8).
 */
export function DashboardScreen() {
  const { sala } = useSession();
  const realtime = useSupervisorRealtime();
  const brigade = useIsBrigade();
  const zoneOf = useZoneLabel();
  // La brigada no se une a una sala: basta con el socket conectado.
  const live = brigade ? realtime.status === 'connected' : realtime.live;
  const reports = useSupervisorStore((s) => s.reports);
  const status = useSupervisorStore((s) => s.status);
  const error = useSupervisorStore((s) => s.error);
  const filter = useSupervisorStore((s) => s.filter);
  const setFilter = useSupervisorStore((s) => s.setFilter);

  const operarios = realtime.presence.filter((p) => p.rol === 'operario').length;
  // Sin elegir estado, filtrar por tipo muestra solo las abiertas (las cerradas ya están resueltas).
  const open = reports.filter((r) => r.estado !== 'CERRADO');
  const ofState = filter.estado ? reports.filter((r) => r.estado === filter.estado) : null;
  const ofSeverity = (list: readonly Report[]) =>
    filter.severidad ? list.filter((r) => effectiveSeverity(r) === filter.severidad) : list;
  const visible = ofSeverity(ofState ?? (filter.severidad ? open : reports));
  // Cada menú cuenta lo que quedaría al elegir la opción, respetando el otro filtro.
  const bySeverity = countBy(ofState ?? open, effectiveSeverity);
  const byState = countBy(ofSeverity(reports), (r) => r.estado);
  const filtering = filter.severidad !== null || filter.estado !== null;

  return (
    <section className="sm-s01" aria-labelledby="s01-titulo">
      <header className="sm-s01__header">
        <h1 id="s01-titulo">{brigade ? 'Alertas de la brigada' : 'Alertas del turno'}</h1>
        <p className="sm-s01__presence" aria-live="polite">
          {brigade ? 'Todas las zonas' : connectedLabel(operarios)}
        </p>
        <p className={`sm-live sm-live--${live ? 'on' : 'off'}`} role="status">
          {live ? 'En vivo' : (realtime.error ?? 'Conectando a las alertas en vivo…')}
        </p>
      </header>

      {!sala && !brigade ? (
        <p className="sm-s01__empty">
          No tienes una sala asignada en este turno. Pide a soporte que revise tu zona y tu turno.
        </p>
      ) : (
        <>
          <section aria-label="Filtrar alertas" className="sm-s01__filters">
            <FilterDropdowns
              groups={[
                // Todo lo de la brigada es peligro: el filtro por tipo no le sirve.
                ...(brigade
                  ? []
                  : [
                      {
                        name: 'Tipo',
                        value: filter.severidad ?? '',
                        options: SEVERITIES.toReversed().map((sev) => ({
                          value: sev,
                          label: SEVERITY_LABELS[sev],
                          glyph: STATUS_DEFINITIONS[SEVERITY_STATUS[sev]].glyph,
                          count: bySeverity.get(sev) ?? 0,
                        })),
                        onChange: (v: string) =>
                          setFilter({ ...filter, severidad: (v || null) as Severity | null }),
                      },
                    ]),
                {
                  name: 'Estado',
                  value: filter.estado ?? '',
                  options: COUNTED_STATES.map((st) => ({
                    value: st,
                    label: STATE_LABELS[st],
                    count: byState.get(st) ?? 0,
                  })),
                  onChange: (v) =>
                    setFilter({ ...filter, estado: (v || null) as ReportState | null }),
                },
              ]}
            />
            {filtering ? (
              <button type="button" className="sm-s01__clear" onClick={() => setFilter(NO_FILTER)}>
                Quitar filtros
              </button>
            ) : null}
          </section>

          {status === 'loading' ? <p role="status">Cargando las alertas de tu sala…</p> : null}
          {error ? (
            <p className="sm-s01__message" role="status">
              {error}
            </p>
          ) : null}
          {status === 'ready' && reports.length === 0 ? (
            <p className="sm-s01__empty">
              {brigade
                ? 'No hay alertas para la brigada por ahora.'
                : 'No hay alertas abiertas en tu sala. Todo en orden por ahora.'}
            </p>
          ) : null}

          {filtering && reports.length > 0 && visible.length === 0 ? (
            <p className="sm-s01__empty">No hay alertas con este filtro.</p>
          ) : null}

          {visible.length > 0 ? (
            <ol className="sm-alert-list" aria-label="Alertas de la sala">
              {visible.map((r) => (
                <li key={r.id}>
                  <AlertCard
                    report={r}
                    sala={sala}
                    presence={realtime.presence}
                    zoneName={zoneOf(r)}
                  />
                </li>
              ))}
            </ol>
          ) : null}
        </>
      )}
    </section>
  );
}
