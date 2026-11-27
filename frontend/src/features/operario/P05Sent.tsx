import { useEffect, useState } from 'react';
import { Button } from '../../design-system';
import { EMERGENCY_SENT_MESSAGE } from './reportCopy';
import { finishReport, useReportFlow } from './reportFlow';
import { useFlowRoute } from './useFlowRoute';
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
  const sent = useReportFlow((s) => s.sent);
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
      {sent.reconocimiento.racha > 0 ? (
        <p className="sm-page__lead">Racha: {sent.reconocimiento.racha}</p>
      ) : null}

      {canUndo ? (
        // Hueco para FE5: sin acción registrada, el botón se ve pero espera.
        <Button
          variant="secondary"
          fullWidth
          data-slot="deshacer"
          disabled={!undoHandler}
          onClick={() => {
            if (undoHandler) void undoHandler(sent.report.id);
          }}
        >
          {`Deshacer (${left} s)`}
        </Button>
      ) : null}

      <Button variant="primary" fullWidth onClick={() => finishReport()}>
        Listo
      </Button>
    </section>
  );
}
