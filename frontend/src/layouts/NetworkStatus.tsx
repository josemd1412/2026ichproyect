import { useOnlineStatus } from './useOnlineStatus';

/**
 * Estado de red con símbolo + texto, nunca solo color (RNF-02).
 * Sin conexión, los reportes se guardan en la cola local y se envían al volver la señal (FE6).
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
      {online ? 'En línea' : 'Sin conexión'}
    </p>
  );
}
