import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../../design-system';
import type { PushToTalkResult } from '../../core/voice';
import { BadgeReveal } from './BadgeReveal';
import { MicIndicator } from './components/MicIndicator';
import { TalkButton } from './components/TalkButton';
import { UNDO_NOTHING } from './emergencyCopy';
import { buildSummary, EMERGENCY_SENT_MESSAGE, SEVERITY_LABELS } from './reportCopy';
import { finishReport, getReportFlowDeps, registerUndoHandler, useReportFlow } from './reportFlow';
import { resetUndo, undoSentReport, useUndo } from './undo';
import { EXTERNAL_PATHS, useFlowRoute } from './useFlowRoute';
import { useReportTalk } from './useReportTalk';
import './emergency.css';
import './report.css';

/** P05 vuelve sola a P02 al terminar el plazo de deshacer, y nunca antes de este mínimo. */
export const AUTO_RETURN_MIN_MS = 5000;
/** Margen tras el fin del plazo de deshacer antes de volver a P02. */
export const AUTO_RETURN_MARGIN_MS = 1000;

function secondsLeft(until: string | null): number {
  if (!until) return 0;
  const ms = Date.parse(until) - Date.now();
  return Number.isFinite(ms) ? Math.max(0, Math.ceil(ms / 1000)) : 0;
}

/**
 * P05 – Enviado + reconocimiento (HU-06 criterios 2 y 3, RF-25; informe §10.1). 📱
 *
 * Check animado, mensaje de reconocimiento del `confirm` (BE10 lo enriquecerá con racha e
 * insignias) y el espacio de "Deshacer (10 s)" con su cuenta regresiva hasta `deshacerHasta`. La
 * acción la conecta FE5 con `registerUndoHandler`. La doble vibración la da `confirmReport`.
 */
export function SentScreen() {
  useFlowRoute();
  const navigate = useNavigate();
  const undoMessage = useUndo((s) => s.message);
  const undoBusy = useUndo((s) => s.busy);
  const sent = useReportFlow((s) => s.sent);
  const draft = useReportFlow((s) => s.draft);
  const emergencia = useReportFlow((s) => s.emergencia);
  const undoHandler = useReportFlow((s) => s.undoHandler);
  const until = sent?.deshacerHasta ?? null;
  const [left, setLeft] = useState(() => secondsLeft(until));

  useEffect(() => {
    setLeft(secondsLeft(until));
    const tick = setInterval(() => setLeft(secondsLeft(until)), 250);
    const remaining = until ? Math.max(0, Date.parse(until) - Date.now()) : 0;
    const back = setTimeout(
      () => finishReport(),
      Math.max(AUTO_RETURN_MIN_MS, remaining + AUTO_RETURN_MARGIN_MS),
    );
    return () => {
      clearInterval(tick);
      clearTimeout(back);
    };
  }, [until]);

  // FE5: "Deshacer" llama a `POST /api/reports/:id/undo` (HU-08).
  useEffect(() => {
    resetUndo();
    return registerUndoHandler((reportId) => undoSentReport(reportId).then(() => undefined));
  }, []);

  // "cancelar" por voz también deshace (HU-08, criterio 1); el servidor decide si aún se puede.
  const ptt = useReportTalk({
    disabled: undoBusy,
    onResult: ({ comando }: PushToTalkResult) => {
      const current = useReportFlow.getState().sent;
      const output = getReportFlowDeps().output();
      if (comando.intencion === 'cancelar' || comando.intencion === 'negar') {
        if (current && !useReportFlow.getState().emergencia) void undoSentReport(current.report.id);
        else void output.speak(UNDO_NOTHING);
        return;
      }
      if (comando.intencion === 'emergencia') {
        output.cancel();
        navigate(EXTERNAL_PATHS.emergency);
        return;
      }
      void output.speak('Puedes decir: cancelar, para deshacer el envío.');
    },
  });

  if (!sent) return null;

  const canUndo = left > 0 && !emergencia;

  return (
    <section className="sm-page sm-p05" aria-labelledby="titulo-p05" data-screen="P05">
      <div className="sm-p05__check" aria-hidden="true">
        <svg viewBox="0 0 100 100">
          <circle cx="50" cy="50" r="44" />
          <path d="M28 52 44 68 74 36" />
        </svg>
      </div>
      <h1 id="titulo-p05">{emergencia ? 'Alerta enviada' : 'Enviado'}</h1>
      <p className="sm-p05__message" role="status" aria-live="polite">
        {emergencia ? `${EMERGENCY_SENT_MESSAGE} ` : ''}
        {sent.reconocimiento.mensaje}
      </p>
      {/* EVF: lo enviado también como texto. Con la confirmación implícita y el TTS silenciado,
          P04 casi no se ve; así el operario puede revisar qué se envió antes de deshacer (RNF-02). */}
      {draft && !emergencia ? (
        <p className="sm-p05__summary" data-testid="sent-summary">
          {`Se envió: ${buildSummary(draft.triage)}. Severidad ${SEVERITY_LABELS[draft.triage.severidad]}.`}
        </p>
      ) : null}
      {sent.reconocimiento.racha > 0 ? (
        <p className="sm-page__lead">Racha: {sent.reconocimiento.racha}</p>
      ) : null}
      {/* FE7: insignia nueva con microanimación sobria y vibración doble (HU-13, criterio 2). */}
      <BadgeReveal names={sent.reconocimiento.insigniasNuevas} />

      {canUndo ? (
        // Hueco para FE5: sin acción registrada, el botón se ve pero espera.
        <Button
          variant="secondary"
          fullWidth
          data-slot="deshacer"
          disabled={!undoHandler || undoBusy}
          onClick={() => {
            if (undoHandler) void undoHandler(sent.report.id);
          }}
        >
          {`Deshacer (${left} s)`}
        </Button>
      ) : null}

      {undoMessage ? (
        <p className="sm-p05__undo-message" role="alert">
          {undoMessage}
        </p>
      ) : null}

      {emergencia ? (
        // Emergencia detectada por el triage: en P06 se ve el acuse y "falsa alarma" (HU-07, HU-08).
        <Button variant="danger" fullWidth onClick={() => navigate(EXTERNAL_PATHS.emergency)}>
          Ver la alerta
        </Button>
      ) : null}

      <Button variant="primary" fullWidth onClick={() => finishReport()}>
        Listo
      </Button>

      <MicIndicator active={ptt.state === 'escuchando'} hideWhenOff />
      <TalkButton state={ptt.state} bind={ptt.bind} size="compact" busy={undoBusy} />
    </section>
  );
}
