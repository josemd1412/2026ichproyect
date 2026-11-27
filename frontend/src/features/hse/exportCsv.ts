import { apiContract, type AnalyticsQuery } from '@safemine/shared';
import { ApiRequestError, NETWORK_MESSAGE, friendlyMessageForStatus } from '../../core/api';
import { getAuthToken } from '../../core/store/sessionStore';
import { toQueryString } from './filters';

/**
 * Descarga del CSV de reportes del rango (HU-19 criterio 2, CU-09): `GET /api/analytics/export.csv`
 * con los mismos filtros de la vista. El cliente tipado (`api.call`) espera JSON, así que aquí se
 * pide el texto directamente con el token de la sesión y se descarga como archivo.
 */

/** Nombre del archivo: el de `Content-Disposition` o uno con el rango. */
export function csvFileName(disposition: string | null, query: AnalyticsQuery): string {
  const match = disposition ? /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(disposition) : null;
  if (match?.[1]) return decodeURIComponent(match[1]);
  return `safemine-reportes_${query.from ?? 'inicio'}_${query.to ?? 'hoy'}.csv`;
}

export interface ExportCsvOptions {
  fetch?: typeof fetch;
  /** Dispara la descarga en el navegador (inyectable en tests). */
  download?: (blob: Blob, fileName: string) => void;
}

/** Descarga un `Blob` con un enlace temporal. */
export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/** Pide el CSV con los filtros y lo descarga. Devuelve el nombre del archivo. */
export async function exportCsv(
  query: AnalyticsQuery,
  options: ExportCsvOptions = {},
): Promise<string> {
  const qs = toQueryString(query);
  const url = `${apiContract.analyticsExportCsv.path}${qs ? `?${qs}` : ''}`;
  const headers: Record<string, string> = { Accept: 'text/csv' };
  const token = getAuthToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  const doFetch = options.fetch ?? globalThis.fetch;
  let response: Response;
  try {
    response = await doFetch(url, { method: 'GET', headers });
  } catch (cause) {
    throw new ApiRequestError({ status: 0, code: 'sin_conexion', mensaje: NETWORK_MESSAGE, cause });
  }
  if (!response.ok) {
    throw new ApiRequestError({
      status: response.status,
      code: `http_${response.status}`,
      mensaje: friendlyMessageForStatus(response.status),
    });
  }
  // `arrayBuffer` conserva los bytes tal cual, incluido el BOM UTF-8 que el backend pone para
  // que Excel muestre bien las tildes (`text()` lo quitaría).
  const bytes = await response.arrayBuffer();
  const fileName = csvFileName(response.headers.get('Content-Disposition'), query);
  const blob = new Blob([bytes], { type: 'text/csv;charset=utf-8' });
  (options.download ?? downloadBlob)(blob, fileName);
  return fileName;
}
