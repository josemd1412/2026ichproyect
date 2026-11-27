import { REPORT_STATES, SEVERITIES, type Report, type ReportState } from '@safemine/shared';
import { useSession } from '../../app/session';
import { STATUS_DEFINITIONS } from '../../design-system';
import { AlertCard } from './components/AlertCard';
import {
  connectedLabel,
  effectiveSeverity,
  SEVERITY_LABELS,
  SEVERITY_STATUS,
  STATE_LABELS,
} from './labels';
import { useSupervisorRealtime } from './SupervisorScreen';
import { useSupervisorStore } from './supervisorStore';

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
 * S01 compacto 📱 (HU-17 criterio 4, HU-15 criterios 3 y 4): encabezado con la sala y los
 * operarios conectados, contadores por severidad y estado, y la lista de alertas en el orden del
 * servidor (rojo → ámbar → verde y luego la más antigua). Se actualiza en vivo.
 * Los filtros avanzados y la vista completa son de la interfaz desktop (FE8).
 */
export function DashboardScreen() {
  const { sala } = useSession();
  const realtime = useSupervisorRealtime();
  const reports = useSupervisorStore((s) => s.reports);
  const status = useSupervisorStore((s) => s.status);
  const error = useSupervisorStore((s) => s.error);

  const operarios = realtime.presence.filter((p) => p.rol === 'operario').length;
  const open = reports.filter((r) => r.estado !== 'CERRADO');
  const bySeverity = countBy(open, effectiveSeverity);
  const byState = countBy(reports, (r) => r.estado);

  return (
    <section className="sm-s01" aria-labelledby="s01-titulo">
      <header className="sm-s01__header">
        <h1 id="s01-titulo">Alertas del turno</h1>
        {sala ? (
          <p className="sm-s01__room">
            {sala.zonaNombre} · turno {sala.turnoNombre}
          </p>
        ) : null}
        <p className="sm-s01__presence" aria-live="polite">
          {connectedLabel(operarios)}
        </p>
        <p className={`sm-live sm-live--${realtime.live ? 'on' : 'off'}`} role="status">
          {realtime.live ? 'En vivo' : (realtime.error ?? 'Conectando a las alertas en vivo…')}
        </p>
      </header>

      {!sala ? (
        <p className="sm-s01__empty">
          No tienes una sala asignada en este turno. Pide a soporte que revise tu zona y tu turno.
        </p>
      ) : (
        <>
          <section aria-label="Resumen del turno" className="sm-s01__counters">
            <dl className="sm-counters">
              {SEVERITIES.toReversed().map((sev) => {
                const def = STATUS_DEFINITIONS[SEVERITY_STATUS[sev]];
                return (
                  <div key={sev} className={`sm-counter sm-counter--${sev}`}>
                    <dt>
                      <span aria-hidden="true">{def.glyph} </span>
                      {SEVERITY_LABELS[sev]}
                    </dt>
                    <dd>{bySeverity.get(sev) ?? 0}</dd>
                  </div>
                );
              })}
            </dl>
            <dl className="sm-counters sm-counters--states">
              {COUNTED_STATES.map((st) => (
                <div key={st} className="sm-counter">
                  <dt>{STATE_LABELS[st]}</dt>
                  <dd>{byState.get(st) ?? 0}</dd>
                </div>
              ))}
            </dl>
          </section>

          {status === 'loading' ? <p role="status">Cargando las alertas de tu sala…</p> : null}
          {error ? (
            <p className="sm-s01__message" role="status">
              {error}
            </p>
          ) : null}
          {status === 'ready' && reports.length === 0 ? (
            <p className="sm-s01__empty">
              No hay alertas abiertas en tu sala. Todo en orden por ahora.
            </p>
          ) : null}

          {reports.length > 0 ? (
            <ol className="sm-alert-list" aria-label="Alertas de la sala">
              {reports.map((r) => (
                <li key={r.id}>
                  <AlertCard report={r} sala={sala} presence={realtime.presence} />
                </li>
              ))}
            </ol>
          ) : null}
        </>
      )}
    </section>
  );
}
