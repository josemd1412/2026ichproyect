import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useReportFlow } from './reportFlow';
import type { FlowPhase } from './reportFlow';

/** Rutas del reporte por voz (FE3). */
export const REPORT_PATHS = {
  main: '/operario',
  semaphore: '/operario/semaforo',
  clarify: '/operario/aclaracion',
  sent: '/operario/enviado',
} as const;

/** Rutas que completan otros nodos (los botones de P02 ya navegan a ellas). */
export const EXTERNAL_PATHS = {
  /** P06 Emergencia (FE5). */
  emergency: '/operario/emergencia',
  /** P08 Ayuda contextual (FE7). */
  help: '/operario/ayuda',
  /** P07 Mis reportes (FE5). */
  myReports: '/operario/reportes',
} as const;

/**
 * Ruta de cada fase. EVF.2: una emergencia ya enviada (la detectó el triage, confirmación
 * `ninguna`) va directo a P06 con las instrucciones, el acuse y "Fue falsa alarma" (informe §10.2,
 * `P03 → P06`), no a P05. P06 la adopta con `adoptEmergency` sin volver a llamar al servidor.
 */
export function pathForPhase(phase: FlowPhase, emergencia = false): string {
  switch (phase) {
    case 'inactivo':
    case 'procesando':
      return REPORT_PATHS.main;
    case 'semaforo':
    case 'enviando':
      return REPORT_PATHS.semaphore;
    case 'aclaracion':
      return REPORT_PATHS.clarify;
    case 'enviado':
      return emergencia ? EXTERNAL_PATHS.emergency : REPORT_PATHS.sent;
  }
}

/** Lleva a la pantalla que corresponde a la fase del reporte en curso. */
export function useFlowRoute(): FlowPhase {
  const phase = useReportFlow((s) => s.phase);
  const emergencia = useReportFlow((s) => s.emergencia);
  const location = useLocation();
  const navigate = useNavigate();
  const target = pathForPhase(phase, emergencia);

  useEffect(() => {
    if (location.pathname !== target) navigate(target, { replace: true });
  }, [location.pathname, navigate, target]);

  return phase;
}
