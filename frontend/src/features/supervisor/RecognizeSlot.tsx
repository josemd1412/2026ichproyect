import type { Report } from '@safemine/shared';
import { canRecognize, RecognizeButton } from './RecognizeButton';
import './recognize.css';

/**
 * Espacio de S03 para el botón "Reconocer" (HU-18, CU-08), implementado por FE7 con
 * `POST /api/reports/:id/recognize` (BE10). Solo aparece en reportes enviados o posteriores
 * (no en borradores ni anulados).
 */
export function RecognizeSlot({ report }: { report: Report }) {
  if (!canRecognize(report)) return null;
  return <RecognizeButton report={report} />;
}
