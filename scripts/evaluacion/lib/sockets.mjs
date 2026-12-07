// @ts-check
/** Clientes Socket.IO autenticados para las pruebas (mismo protocolo que la PWA). */
import { io } from 'socket.io-client';

export async function conectar(base, sesion, { sala = true } = {}) {
  const socket = io(base, {
    auth: { token: sesion.token },
    transports: ['websocket'],
    reconnection: false,
    forceNew: true,
  });
  await new Promise((ok, mal) => {
    socket.once('connect', () => ok(undefined));
    socket.once('connect_error', mal);
  });
  if (sala && sesion.sala) {
    const ack = await socket
      .timeout(10_000)
      .emitWithAck('room:join', { zonaId: sesion.sala.zonaId, turnoId: sesion.sala.turnoId });
    if (!ack.ok) throw new Error(`room:join: ${ack.error}`);
  }
  return socket;
}

/** Espera el primer evento que cumpla el filtro; devuelve el instante de llegada o `null`. */
export function llegada(socket, evento, filtro, limiteMs) {
  return new Promise((ok) => {
    const fin = (valor) => {
      clearTimeout(reloj);
      socket.off(evento, escuchar);
      ok(valor);
    };
    const escuchar = (datos) => {
      if (filtro(datos)) fin(performance.now());
    };
    const reloj = setTimeout(() => fin(null), limiteMs);
    socket.on(evento, escuchar);
  });
}
