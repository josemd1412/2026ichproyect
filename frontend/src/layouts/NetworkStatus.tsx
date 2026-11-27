import { useOnlineStatus } from './useOnlineStatus';

/**
 * Estado de red con símbolo + texto, nunca solo color (RNF-02).
 * Sin señal (HU-10, criterio 1), los reportes se guardan en la cola local y se envían al volver
 * la conexión (FE6, `core/offline`).
 */
export function NetworkStatus() {
  const online = useOnlineStatus();
  return (
    <p
      className={`sm-network sm-network--${online ? 'online' : 'offline'}`}
      role="status"
      aria-live="polite"
    >
      <span aria-hidden="true">{online ? '●' : '▲'}</span>
      {online ? 'En línea' : 'Sin señal'}
    </p>
  );
}
