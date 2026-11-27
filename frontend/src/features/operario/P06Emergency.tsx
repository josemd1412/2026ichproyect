import { useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { Button, StatusShape } from '../../design-system';
import type { ParsedCommand, PushToTalkResult } from '../../core/voice';
import { MicIndicator } from './components/MicIndicator';
import { TalkButton } from './components/TalkButton';
import {
  adoptEmergency,
  completeEmergency,
  markFalseAlarm,
  resetEmergency,
  retryEmergency,
  startEmergency,
  useEmergency,
} from './emergency';
import {
  BACK_HOME_LABEL,
  EMERGENCY_ALREADY_SENT,
  EMERGENCY_CANCEL_HINT,
  EMERGENCY_DETAILS_HINT,
  EMERGENCY_HEADING,
  EMERGENCY_HELP,
  EMERGENCY_OFFLINE,
  EMERGENCY_OFFLINE_HEADING,
  EMERGENCY_RETRYING,
  EMERGENCY_SELF_PROTECTION,
  EMERGENCY_SENDING,
  EMERGENCY_WAITING_ACK,
  FALSE_ALARM_CONFIRM,
  FALSE_ALARM_DONE,
  FALSE_ALARM_KEEP,
  FALSE_ALARM_LABEL,
  FALSE_ALARM_QUESTION,
} from './emergencyCopy';
import { speakLastReportStatus } from './myReports';
import { finishReport, getReportFlowDeps, useReportFlow } from './reportFlow';
import { useSpokenText } from './spokenText';
import { REPORT_PATHS } from './useFlowRoute';
import { useOperatorAcks } from './useOperatorAcks';
import { useReportTalk } from './useReportTalk';
import './emergency.css';

/**
 * Prepara P06 al entrar: adopta la emergencia que el triage ya envió (P05) o dispara la que se
 * pidió por voz en P04 ("emergencia" durante un reporte), y cierra el reporte en curso.
 */
function takeOverReportFlow(): void {
  const flow = useReportFlow.getState();
  if (useEmergency.getState().phase === 'inactiva') {
    if (flow.phase === 'enviado' && flow.emergencia && flow.sent) {
      adoptEmergency(flow.sent.report, flow.draft?.protocolo ?? null);
    } else if (flow.phase !== 'inactivo' && flow.phase !== 'enviado') {
      void startEmergency({ texto: flow.draft?.report.transcripcion ?? flow.transcript });
    }
  }
  if (flow.phase !== 'inactivo') finishReport();
}

/**
 * P06 – Emergencia (HU-07, HU-08 criterio 3, CU-04; informe §10.1 y §10.3 Flujo 2). 📱
 *
 * Pantalla roja con el octágono ✕ y "Ayuda en camino" (en mayúsculas por CSS), la instrucción de autoprotección y los
 * pasos del protocolo, el estado de recepción ("Lucía y la brigada recibieron la alerta"), un
 * botón para hablar y completar la descripción, y "Fue falsa alarma" con confirmación. Sin
 * conexión indica "Busca a tu supervisor o usa la radio" y reintenta solo.
 */
export function EmergencyScreen() {
  const navigate = useNavigate();
  const phase = useEmergency((s) => s.phase);
  const instrucciones = useEmergency((s) => s.instrucciones);
  const recibida = useEmergency((s) => s.recibida);
  const recibidaMensaje = useEmergency((s) => s.recibidaMensaje);
  const falsaAlarma = useEmergency((s) => s.falsaAlarma);
  const detalle = useEmergency((s) => s.detalle);
  const busy = useEmergency((s) => s.busy);
  const aviso = useEmergency((s) => s.aviso);
  // Hay un reporte en curso que P06 debe tomar (por eso aún no se redirige a P02).
  const pendingFlow = useReportFlow((s) => s.phase !== 'inactivo');
  const spoken = useSpokenText();
  const [askFalseAlarm, setAskFalseAlarm] = useState(false);

  useEffect(() => {
    takeOverReportFlow();
  }, []);

  // Acuses por socket y, mientras se espera el "Recibido", también por *polling*.
  useOperatorAcks({ poll: phase === 'enviada' && !recibida });

  async function handleCommand(comando: ParsedCommand): Promise<void> {
    const output = getReportFlowDeps().output();
    switch (comando.intencion) {
      case 'texto_libre':
        await completeEmergency(comando.texto);
        return;
      case 'emergencia':
        void output.speak(EMERGENCY_ALREADY_SENT);
        return;
      case 'cancelar':
      case 'negar':
        // Una alerta roja no se cancela con una palabra corta (guía de voz §8).
        void output.speak(EMERGENCY_CANCEL_HINT);
        return;
      case 'estado_reporte':
        await speakLastReportStatus();
        return;
      default:
        void output.speak(EMERGENCY_HELP);
    }
  }

  const ptt = useReportTalk({
    disabled: busy || phase !== 'enviada' || falsaAlarma,
    onResult: (result: PushToTalkResult) => void handleCommand(result.comando),
  });

  if (phase === 'inactiva') {
    return pendingFlow ? null : <Navigate to={REPORT_PATHS.main} replace />;
  }

  const offline = phase === 'sin_conexion';
  const sent = phase === 'enviada';

  function goHome() {
    resetEmergency();
    navigate(REPORT_PATHS.main, { replace: true });
  }

  return (
    <section className="sm-p06" aria-labelledby="titulo-p06" data-screen="P06" data-phase={phase}>
      <StatusShape status="peligro" size="full" />
      <h1 id="titulo-p06">{offline ? EMERGENCY_OFFLINE_HEADING : EMERGENCY_HEADING}</h1>

      {phase === 'enviando' ? (
        <p className="sm-p06__say" role="status" aria-live="assertive">
          {EMERGENCY_SENDING}
        </p>
      ) : null}

      {offline ? (
        <div role="alert">
          <p className="sm-p06__say">{EMERGENCY_OFFLINE}</p>
          <p>
            {aviso && aviso !== EMERGENCY_OFFLINE ? `${aviso} ` : ''}
            {EMERGENCY_RETRYING}
          </p>
        </div>
      ) : null}

      {sent ? (
        <>
          <p className="sm-p06__say">
            {falsaAlarma ? FALSE_ALARM_DONE : EMERGENCY_SELF_PROTECTION}
          </p>
          {!falsaAlarma ? (
            <ol className="sm-p06__steps" data-testid="instrucciones">
              {instrucciones.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          ) : null}
          <p
            className={`sm-p06__ack${recibida ? '' : ' sm-p06__ack--waiting'}`}
            role="status"
            aria-live="polite"
            data-testid="acuse"
          >
            <span aria-hidden="true">{recibida ? '✓ ' : '⏳ '}</span>
            {recibida ? recibidaMensaje : EMERGENCY_WAITING_ACK}
          </p>
          {detalle ? <p>Agregaste: “{detalle}”</p> : null}
          {/* Última frase del asistente como texto (hipoacusia, RNF-02). */}
          {spoken && !falsaAlarma && !spoken.texto.startsWith(EMERGENCY_SELF_PROTECTION) ? (
            <p aria-live="polite" data-testid="assistant-text">
              {spoken.texto}
            </p>
          ) : null}
        </>
      ) : null}

      <div className="sm-p06__actions">
        {offline ? (
          <Button variant="secondary" fullWidth onClick={() => void retryEmergency()}>
            Reintentar ahora
          </Button>
        ) : null}

        {sent && !falsaAlarma ? (
          <>
            <p>{EMERGENCY_DETAILS_HINT}</p>
            <MicIndicator active={ptt.state === 'escuchando'} hideWhenOff />
            <TalkButton state={ptt.state} bind={ptt.bind} size="compact" busy={busy} />
            {askFalseAlarm ? (
              <div role="group" aria-label={FALSE_ALARM_QUESTION} className="sm-p06__actions">
                <p className="sm-p06__say">{FALSE_ALARM_QUESTION}</p>
                <Button
                  variant="secondary"
                  fullWidth
                  disabled={busy}
                  onClick={() => {
                    setAskFalseAlarm(false);
                    void markFalseAlarm();
                  }}
                >
                  {FALSE_ALARM_CONFIRM}
                </Button>
                <Button variant="primary" fullWidth onClick={() => setAskFalseAlarm(false)}>
                  {FALSE_ALARM_KEEP}
                </Button>
              </div>
            ) : (
              <Button
                variant="secondary"
                icon="⊘"
                fullWidth
                disabled={busy}
                onClick={() => setAskFalseAlarm(true)}
              >
                {FALSE_ALARM_LABEL}
              </Button>
            )}
          </>
        ) : null}

        {(sent && (recibida || falsaAlarma)) || offline ? (
          <Button variant="primary" fullWidth onClick={goHome}>
            {BACK_HOME_LABEL}
          </Button>
        ) : null}
      </div>
    </section>
  );
}
