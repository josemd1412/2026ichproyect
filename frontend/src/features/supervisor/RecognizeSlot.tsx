import type { Report } from '@safemine/shared';

/**
 * Espacio reservado en S03 para el botón "Reconocer" (HU-18, CU-08). Lo implementa FE7
 * (`features/supervisor/Recognize*`) con `POST /api/reports/:id/recognize` (BE10): basta con
 * reemplazar el contenido de este componente, que ya recibe el reporte mostrado.
 */
export function RecognizeSlot({ report }: { report: Report }) {
  return <div className="sm-s03__recognize" data-slot="reconocer" data-report-id={report.id} />;
}
