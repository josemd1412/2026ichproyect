import { LOGIN_TO_SEND_MESSAGE, PENDING_LABEL, pendingCountLabel } from './copy';
import { useOfflineQueue } from './useOfflineQueue';
import './offline.css';

/**
 * Contador discreto "N reportes pendientes" para la cabecera del celular (FE6). Símbolo + texto,
 * nunca solo color (RNF-02). Sin pendientes no ocupa espacio.
 */
export function PendingReports() {
  const { pendientes, syncing, needsLogin } = useOfflineQueue();
  if (pendientes === 0) return null;
  return (
    <p className="sm-pending" role="status" aria-live="polite" data-testid="pending-reports">
      <span aria-hidden="true">⏳</span>
      {pendingCountLabel(pendientes)}
      {syncing ? <span className="sm-pending__detail"> · enviando…</span> : null}
      {needsLogin ? <span className="sm-pending__detail"> · {LOGIN_TO_SEND_MESSAGE}</span> : null}
    </p>
  );
}

/** Etiqueta "Pendiente de envío ⏳" de P04 (informe §10.3, Flujo 3 paso 2). */
export function PendingTag({ className = 'sm-tag sm-tag--pending' }: { className?: string }) {
  return (
    <span className={className} data-testid="pending-tag">
      {PENDING_LABEL}
    </span>
  );
}
