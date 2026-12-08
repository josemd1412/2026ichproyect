import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { Report } from '@safemine/shared';
import { Button, StatusShape } from '../../design-system';
import type { ParsedCommand, PushToTalkResult } from '../../core/voice';
import { MicIndicator } from './components/MicIndicator';
import { TalkButton } from './components/TalkButton';
import {
  LAST_STATUS_LABEL,
  MY_REPORTS_EMPTY,
  MY_REPORTS_LOADING,
  MY_REPORTS_TITLE,
  STATE_BADGES,
} from './emergencyCopy';
import type { VisibleReportState } from './emergencyCopy';
import { startEmergency } from './emergency';
import { loadMyReports, speakLastReportStatus, useMyReports } from './myReports';
import { RISK_LABELS, SEVERITY_LABELS, SEVERITY_STATUS } from './reportCopy';
import { getReportFlowDeps, knownZones } from './reportFlow';
import { useSpokenText } from './spokenText';
import { EXTERNAL_PATHS, REPORT_PATHS } from './useFlowRoute';
import { useOperatorAcks } from './useOperatorAcks';
import { useReportTalk } from './useReportTalk';
import { useZoneCatalogLoader } from './zoneCatalog';
import './emergency.css';
import './report.css';

/** Estado de navegación: P02 pide leer el estado al llegar ("¿qué pasó con mi reporte?"). */
export interface MyReportsLocationState {
  readStatus?: boolean;
}

const MY_REPORTS_HELP = 'Puedes decir: qué pasó con mi reporte, o emergencia.';

function zoneLabel(zonaId: string | null): string {
  if (!zonaId) return 'Sin zona';
  return knownZones().find((z) => z.id === zonaId)?.nombre ?? 'Zona';
}

function timeLabel(iso: string): string {
  const date = new Date(iso);
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${dd}/${month} · ${hh}:${mm}`;
}

function ReportCard({ report }: { report: Report }) {
  const severidad = report.severidadFinal ?? report.severidadIA;
  const estado = report.estado as VisibleReportState;
  const badge = STATE_BADGES[estado];
  return (
    <li
      className="sm-p07__card"
      data-testid="report-card"
      data-report-id={report.id}
      data-state={report.estado}
    >
      {/* Color + forma + texto: el color nunca es el único canal (RNF-02). */}
      <StatusShape status={SEVERITY_STATUS[severidad]} />
      <dl className="sm-p07__meta">
        <div>
          <dt>Tipo</dt>
          <dd>
            <strong>{RISK_LABELS[report.tipo]}</strong>
            {report.emergencia ? ' · emergencia' : ''}
          </dd>
        </div>
        <div>
          <dt>Zona</dt>
          <dd>{zoneLabel(report.zonaId)}</dd>
        </div>
        <div>
          <dt>Fecha</dt>
          <dd>
            <time dateTime={report.creadoEn}>{timeLabel(report.creadoEn)}</time>
          </dd>
        </div>
        <div>
          <dt>Severidad</dt>
          <dd>Severidad {SEVERITY_LABELS[severidad]}</dd>
        </div>
      </dl>
      <p className="sm-p07__state" data-testid="report-state">
        <span aria-hidden="true">{badge?.icon}</span>
        <span>
          <span className="sm-visually-hidden">Estado: </span>
          {badge?.label ?? report.estado}
        </span>
      </p>
    </li>
  );
}

/**
 * P07 – Mis reportes (HU-09, RF-15, CU-05; informe §10.1). 📱
 *
 * Tarjetas con color, forma, tipo, zona, hora y estado (enviado, recibido, en atención, cerrado
 * o anulado), que se actualizan con los acuses (socket + *polling*). "¿Qué pasó con mi reporte?"
 * (voz o botón) lee el estado del último.
 */
export function MyReportsScreen() {
  const navigate = useNavigate();
  const location = useLocation();
  const reports = useMyReports((s) => s.reports);
  const loaded = useMyReports((s) => s.loaded);
  const error = useMyReports((s) => s.error);
  const spoken = useSpokenText();
  const readOnArrival = useRef((location.state as MyReportsLocationState | null)?.readStatus);

  useZoneCatalogLoader();
  useOperatorAcks({ poll: true });

  useEffect(() => {
    if (readOnArrival.current) {
      readOnArrival.current = false;
      void loadMyReports().then(() => speakLastReportStatus());
    } else {
      void loadMyReports();
    }
  }, []);

  async function handleCommand(comando: ParsedCommand): Promise<void> {
    const output = getReportFlowDeps().output();
    switch (comando.intencion) {
      case 'estado_reporte':
        await speakLastReportStatus();
        return;
      case 'emergencia':
        output.cancel();
        void startEmergency({ texto: null });
        navigate(EXTERNAL_PATHS.emergency);
        return;
      case 'texto_libre':
        // Un riesgo nuevo se cuenta en la pantalla principal.
        output.cancel();
        navigate(REPORT_PATHS.main);
        return;
      default:
        void output.speak(MY_REPORTS_HELP);
    }
  }

  const ptt = useReportTalk({
    onResult: (result: PushToTalkResult) => void handleCommand(result.comando),
  });

  return (
    <section className="sm-page sm-p07" aria-labelledby="titulo-p07" data-screen="P07">
      <h1 id="titulo-p07">{MY_REPORTS_TITLE}</h1>

      {spoken ? (
        <p role="status" aria-live="polite" data-testid="assistant-text">
          {spoken.texto}
        </p>
      ) : null}

      {!loaded && !error ? <p>{MY_REPORTS_LOADING}</p> : null}
      {error && !loaded ? <p role="alert">{error}</p> : null}
      {loaded && reports.length === 0 ? <p>{MY_REPORTS_EMPTY}</p> : null}

      {reports.length > 0 ? (
        <ul className="sm-p07__list" aria-label={MY_REPORTS_TITLE}>
          {reports.map((report) => (
            <ReportCard key={report.id} report={report} />
          ))}
        </ul>
      ) : null}

      <div className="sm-p07__actions">
        <Button variant="primary" icon="?" fullWidth onClick={() => void speakLastReportStatus()}>
          {LAST_STATUS_LABEL}
        </Button>
        <MicIndicator active={ptt.state === 'escuchando'} hideWhenOff />
        <TalkButton state={ptt.state} bind={ptt.bind} size="compact" />
        <Button variant="secondary" fullWidth onClick={() => navigate(REPORT_PATHS.main)}>
          Volver
        </Button>
      </div>
    </section>
  );
}
