import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { AssignedRoom, PresenceUser } from '@safemine/shared';
import { ApiRequestError, toFriendlyMessage } from '../../core/api';
import { stopVibration, vibrate } from '../../core/feedback';
import { Button, StatusShape } from '../../design-system';
import { ackReport } from './actions';
import { playAlertSound } from './alertSound';
import { useZoneLabel } from './brigade';
import { detailPath } from './components/AlertCard';
import {
  authorLabel,
  effectiveSeverity,
  formatTime,
  RISK_TYPE_LABELS,
  SEVERITY_LABELS,
  SEVERITY_STATUS,
} from './labels';
import { useSupervisorStore, type BlockingAlert, type Notice } from './supervisorStore';

/** Cada cuánto se repiten la alarma y la vibración larga mientras nadie toca "Recibido". */
export const ALARM_REPEAT_MS = 5000;
/** Tiempo que queda visible un aviso ámbar o verde si no se toca. */
export const NOTICE_TIMEOUT_MS = 12000;

interface LayerProps {
  sala: AssignedRoom | null;
  presence: readonly PresenceUser[];
}

/**
 * S02 – Alerta roja o de emergencia (HU-15 criterio 2, CU-07 1a): pantalla completa, bloqueante,
 * con vibración larga y alarma que se repiten. Solo se cierra con "Recibido", que hace el acuse
 * (`POST /reports/:id/ack`) y abre el detalle S03.
 */
export function BlockingAlertOverlay({
  alert,
  pending,
  presence,
}: LayerProps & { alert: BlockingAlert; pending: number }) {
  const { report } = alert;
  const zoneOf = useZoneLabel();
  const cachedProtocol = useSupervisorStore((s) =>
    report.protocoloId ? s.protocols[report.protocoloId] : undefined,
  );
  const protocolo = alert.protocolo ?? cachedProtocol ?? null;
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Sin desplazar: al abrir se debe leer el título de la alerta.
    dialogRef.current
      ?.querySelector<HTMLButtonElement>('.sm-s02__ack')
      ?.focus({ preventScroll: true });
    const ring = () => {
      vibrate('larga');
      playAlertSound('alarma');
    };
    ring();
    const timer = setInterval(ring, ALARM_REPEAT_MS);
    return () => {
      clearInterval(timer);
      stopVibration();
    };
  }, [report.id]);

  const received = async () => {
    setBusy(true);
    setMessage(null);
    const store = useSupervisorStore.getState();
    try {
      if (report.estado === 'ENVIADO') await ackReport(report.id);
      vibrate('doble');
      store.dismissBlocking(report.id);
      navigate(detailPath(report.id));
    } catch (error) {
      if (error instanceof ApiRequestError && error.status === 409) {
        // Otra persona (brigada u otro supervisor) ya dio el acuse: no hace falta repetirlo.
        store.dismissBlocking(report.id);
        navigate(detailPath(report.id));
        return;
      }
      setMessage(`${toFriendlyMessage(error)} Toca "Recibido" otra vez.`);
      setBusy(false);
    }
  };

  const severity = effectiveSeverity(report);
  return (
    <div
      className="sm-s02"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="s02-titulo"
      aria-describedby="s02-detalle"
      data-report-id={report.id}
      ref={dialogRef}
    >
      <p className="sm-s02__kicker">
        {report.accionBrigada
          ? 'Asignado a la brigada'
          : report.emergencia
            ? 'Emergencia'
            : `Alerta ${SEVERITY_LABELS[severity].toLowerCase()}`}
      </p>
      <StatusShape status={SEVERITY_STATUS[severity]} size="full" />
      <h2 id="s02-titulo" className="sm-s02__title">
        {RISK_TYPE_LABELS[report.tipo]} · {zoneOf(report)}
      </h2>
      <div id="s02-detalle" className="sm-s02__detail">
        {report.accionBrigada ? (
          <p>
            <strong>Acción pedida: {report.accionBrigada}</strong>
          </p>
        ) : null}
        {report.descripcion ? <p>{report.descripcion}</p> : null}
        <p>
          {formatTime(report.creadoEn)} · {authorLabel(report, presence)}
          {report.ubicacion ? ` · ${report.ubicacion}` : ''}
        </p>
        {protocolo ? (
          <div className="sm-s02__protocol">
            <p>
              <strong>Protocolo {protocolo.codigo}:</strong> {protocolo.titulo}
            </p>
            <ol>
              {protocolo.pasosInmediatos.map((paso) => (
                <li key={paso}>{paso}</li>
              ))}
            </ol>
          </div>
        ) : null}
        {pending > 0 ? (
          <p>
            {pending === 1
              ? 'Hay 1 alerta roja más en espera.'
              : `Hay ${pending} alertas rojas más en espera.`}
          </p>
        ) : null}
      </div>
      {message ? (
        <p className="sm-s02__message" role="status">
          {message}
        </p>
      ) : null}
      <Button
        className="sm-s02__ack"
        variant="primary"
        fullWidth
        disabled={busy}
        onClick={received}
      >
        {busy ? 'Enviando…' : 'Recibido'}
      </Button>
    </div>
  );
}

/** Aviso superior no bloqueante: ámbar o verde (sonido suave) o pedido de ayuda. */
function NoticeCard({ notice }: { notice: Notice }) {
  const zoneOf = useZoneLabel();
  const navigate = useNavigate();
  const dismiss = () => useSupervisorStore.getState().dismissNotice(notice.id);

  useEffect(() => {
    vibrate('corta');
    playAlertSound(notice.kind === 'help' ? 'ayuda' : 'suave');
    if (notice.kind !== 'report') return;
    const timer = setTimeout(
      () => useSupervisorStore.getState().dismissNotice(notice.id),
      NOTICE_TIMEOUT_MS,
    );
    return () => clearTimeout(timer);
  }, [notice.id, notice.kind]);

  if (notice.kind === 'help') {
    return (
      <article className="sm-sup-notice sm-sup-notice--help" aria-label="Pedido de ayuda">
        <p className="sm-sup-notice__title">{notice.operario.nombre} pide ayuda</p>
        {notice.mensaje ? <p className="sm-sup-notice__text">“{notice.mensaje}”</p> : null}
        <div className="sm-sup-notice__actions">
          <Button variant="primary" onClick={dismiss}>
            Entendido
          </Button>
        </div>
      </article>
    );
  }

  const { report } = notice;
  const severity = effectiveSeverity(report);
  return (
    <article className="sm-sup-notice" aria-label="Nuevo reporte" data-report-id={report.id}>
      <div className="sm-sup-notice__head">
        <StatusShape status={SEVERITY_STATUS[severity]} size="compact" />
        <p className="sm-sup-notice__title">
          Nuevo reporte: {RISK_TYPE_LABELS[report.tipo]}
          <span className="sm-sup-notice__text">
            {' '}
            · {zoneOf(report)} · {formatTime(report.creadoEn)}
          </span>
        </p>
      </div>
      <div className="sm-sup-notice__actions">
        <Button
          variant="primary"
          onClick={() => {
            dismiss();
            navigate(detailPath(report.id));
          }}
        >
          Ver
        </Button>
        <Button variant="secondary" onClick={dismiss}>
          Cerrar aviso
        </Button>
      </div>
    </article>
  );
}

/**
 * Capa de alertas del supervisor: el *overlay* bloqueante de la primera alerta roja pendiente y,
 * si no hay ninguna, los avisos no bloqueantes en la parte superior.
 */
export function AlertLayer({ sala, presence }: LayerProps) {
  const blocking = useSupervisorStore((s) => s.blocking);
  const notices = useSupervisorStore((s) => s.notices);
  const current = blocking[0];

  return (
    <>
      <div className="sm-sup-notices" role="region" aria-live="polite" aria-label="Avisos">
        {notices.map((n) => (
          <NoticeCard key={n.id} notice={n} />
        ))}
      </div>
      {current ? (
        <BlockingAlertOverlay
          key={current.report.id}
          alert={current}
          pending={blocking.length - 1}
          sala={sala}
          presence={presence}
        />
      ) : null}
    </>
  );
}
