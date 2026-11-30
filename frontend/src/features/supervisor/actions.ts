import { ReportResponse, type Protocol, type Report, type Severity } from '@safemine/shared';
import { api, ApiRequestError, friendlyMessageForStatus, NETWORK_MESSAGE } from '../../core/api';
import { getAuthToken } from '../../core/store';
import { useSupervisorStore } from './supervisorStore';

/**
 * Acciones del supervisor sobre un reporte (CU-07, HU-16). Cada una llama a la ruta de BE8,
 * guarda el reporte devuelto en el *store* y lo devuelve. Los errores son `ApiRequestError` con
 * un `mensaje` amable.
 */

function save(report: Report): Report {
  const store = useSupervisorStore.getState();
  if (report.estado === 'ANULADO') store.remove(report.id);
  else store.upsert(report);
  return report;
}

/** "Recibido": ENVIADO → RECIBIDO (acuse al operario). */
export async function ackReport(reportId: string, severidadFinal?: Severity): Promise<Report> {
  const { report } = await api.call('ackReport', {
    params: { id: reportId },
    body: severidadFinal ? { severidadFinal } : {},
  });
  return save(report);
}

/** "Asignar": responsable y acción correctiva → EN_ATENCION. */
export async function assignReport(
  reportId: string,
  input: { responsable: string; accion: string; severidadFinal?: Severity },
): Promise<Report> {
  const { report } = await api.call('assignReport', {
    params: { id: reportId },
    body: {
      responsable: input.responsable,
      accion: input.accion,
      ...(input.severidadFinal ? { severidadFinal: input.severidadFinal } : {}),
    },
  });
  return save(report);
}

/** "Cerrar": EN_ATENCION → CERRADO, con nota opcional. */
export async function closeReport(
  reportId: string,
  input: { nota?: string; severidadFinal?: Severity } = {},
): Promise<Report> {
  const nota = input.nota?.trim();
  const { report } = await api.call('closeReport', {
    params: { id: reportId },
    body: {
      ...(nota ? { nota } : {}),
      ...(input.severidadFinal ? { severidadFinal: input.severidadFinal } : {}),
    },
  });
  return save(report);
}

/**
 * Cambio de severidad al instante (EVF.6; HU-16 criterio 2, RNF-11): guarda la severidad final
 * sin cambiar el estado. La original de la IA se conserva en `severidadIA`.
 */
export async function changeSeverity(reportId: string, severidadFinal: Severity): Promise<Report> {
  const { report } = await api.call('changeSeverity', {
    params: { id: reportId },
    body: { severidadFinal },
  });
  return save(report);
}

/** "Anular": falsa alarma o duplicado → ANULADO (no se borra, RNF-08, HU-16 criterio 4). */
export async function voidReport(
  reportId: string,
  input: { motivo: 'falsa_alarma' | 'duplicado'; nota?: string },
): Promise<Report> {
  const nota = input.nota?.trim();
  const { report } = await api.call('voidReport', {
    params: { id: reportId },
    body: { motivo: input.motivo, ...(nota ? { nota } : {}) },
  });
  return save(report);
}

/** Protocolo citado por el reporte (`GET /api/protocols/:id`), con caché en el *store*. */
export async function loadProtocol(protocolId: string): Promise<Protocol> {
  const cached = useSupervisorStore.getState().protocols[protocolId];
  if (cached) return cached;
  const { protocol } = await api.call('getProtocol', { params: { id: protocolId } });
  useSupervisorStore.getState().rememberProtocol(protocol);
  return protocol;
}

/**
 * Un reporte por id (`GET /api/reports/:id`, BE8), para abrir S03 desde un enlace cuando aún no
 * está en la lista de la sala. La ruta existe en el backend pero todavía no figura en
 * `apiContract`, por eso se llama con `fetch` y se valida con el esquema compartido.
 */
export async function fetchReport(reportId: string): Promise<Report> {
  const token = getAuthToken();
  let response: Response;
  try {
    response = await fetch(`/api/reports/${encodeURIComponent(reportId)}`, {
      headers: {
        Accept: 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
  } catch (cause) {
    throw new ApiRequestError({ status: 0, code: 'sin_conexion', mensaje: NETWORK_MESSAGE, cause });
  }
  const data: unknown = await response.json().catch(() => undefined);
  const parsed = ReportResponse.safeParse(data);
  if (!response.ok || !parsed.success) {
    throw new ApiRequestError({
      status: response.status,
      code: `http_${response.status}`,
      mensaje: friendlyMessageForStatus(response.status),
    });
  }
  return parsed.data.report;
}
