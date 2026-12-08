import { Link, type LinkProps, type To } from 'react-router-dom';
import type { AssignedRoom, PresenceUser, Report } from '@safemine/shared';
import { StatusShape } from '../../../design-system';
import {
  authorLabel,
  effectiveSeverity,
  formatDate,
  formatTime,
  RISK_TYPE_LABELS,
  SEVERITY_STATUS,
  STATE_LABELS,
  zoneLabel,
} from '../labels';

export const detailPath = (reportId: string) =>
  `/supervisor/reporte/${encodeURIComponent(reportId)}`;

interface AlertCardProps extends Omit<LinkProps, 'to' | 'className' | 'children'> {
  report: Report;
  sala: AssignedRoom | null;
  presence: readonly PresenceUser[];
  /** Destino del enlace. Por defecto, la pantalla S03; desktop (FE8) conserva los filtros. */
  to?: To;
  /** Nombre de la zona si se conoce por el catálogo (desktop agrupa por zona). */
  zoneName?: string;
  className?: string;
}

/**
 * Tarjeta de alerta del dashboard compacto (S01): forma + texto de severidad, tipo, zona, fecha,
 * hora, autor y estado. Toda la tarjeta es un enlace grande (≥ 76 px) al detalle S03.
 */
export function AlertCard({
  report,
  sala,
  presence,
  to,
  zoneName,
  className,
  ...linkProps
}: AlertCardProps) {
  const severity = effectiveSeverity(report);
  return (
    <Link
      {...linkProps}
      to={to ?? detailPath(report.id)}
      className={`sm-alert-card sm-alert-card--${severity}${className ? ` ${className}` : ''}`}
      data-report-id={report.id}
      data-severity={severity}
    >
      <StatusShape status={SEVERITY_STATUS[severity]} size="compact" />
      <span className="sm-alert-card__body">
        <span className="sm-alert-card__title">
          {RISK_TYPE_LABELS[report.tipo]}
          {report.emergencia ? <span className="sm-badge sm-badge--danger">Emergencia</span> : null}
        </span>
        <span className="sm-alert-card__meta">
          {zoneName ?? zoneLabel(report, sala)} · {formatDate(report.creadoEn)} ·{' '}
          {formatTime(report.creadoEn)}
        </span>
        <span className="sm-alert-card__meta">{authorLabel(report, presence)}</span>
        {report.accionBrigada ? (
          <strong>Asignado a la brigada: {report.accionBrigada}</strong>
        ) : null}
      </span>
      <span className={`sm-state sm-state--${report.estado.toLowerCase()}`}>
        {STATE_LABELS[report.estado]}
      </span>
    </Link>
  );
}
