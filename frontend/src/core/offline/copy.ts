import type { Protocol, RiskType } from '@safemine/shared';

/** Frases sin señal (guía de voz §7; informe §10.3, Flujo 3). ≤ 12 palabras, sin culpas. */
export const OFFLINE_SAVED_MESSAGE = 'Sin señal. Lo guardé y lo envío apenas haya conexión.';
/** CU-04 3a: emergencia sin conexión. */
export const OFFLINE_EMERGENCY_HINT = 'Busca a tu supervisor o usa la radio.';
export const PENDING_LABEL = 'Pendiente de envío ⏳';
export const SYNCED_ONE_MESSAGE = 'Tu reporte ya fue enviado.';
export const LOGIN_TO_SEND_MESSAGE = 'Inicia sesión para enviarlos.';

export function syncedMessage(n: number): string {
  return n === 1 ? SYNCED_ONE_MESSAGE : `Tus ${n} reportes ya fueron enviados.`;
}

export function pendingCountLabel(n: number): string {
  return n === 1 ? '1 reporte pendiente' : `${n} reportes pendientes`;
}

/** Código del protocolo genérico (el mismo del backend): P04 muestra solo su primer paso. */
const GENERIC_CODE = 'P-GEN-00';
export const OFFLINE_GENERIC_STEP = 'Aléjate del peligro y espera al supervisor.';

/**
 * Mini catálogo sin red: el primer paso más común por tipo. Los protocolos completos están en el
 * servidor (BE5); al sincronizar, el LLM y el catálogo real los reemplazan.
 */
const FIRST_STEP: Partial<Record<RiskType, string>> = {
  derrame: 'Señaliza el área y no pises el derrame.',
  caida_objetos: 'Sal de la zona de caída y señalízala.',
  derrumbe: 'Aléjate del frente y no vuelvas a entrar.',
  incendio: 'Aléjate del fuego y avisa por radio.',
  electrico: 'No toques el equipo ni los cables.',
  gas: 'Sal del área hacia aire fresco.',
  persona_herida: 'No muevas al herido y pide ayuda.',
  epp_faltante: 'No sigas sin tu equipo de protección.',
};

export function offlineProtocol(tipo: RiskType): Protocol {
  const first = FIRST_STEP[tipo];
  return {
    id: 'offline-generico',
    codigo: GENERIC_CODE,
    tipo,
    titulo: 'Instrucción sin señal',
    pasosInmediatos: first ? [first, OFFLINE_GENERIC_STEP] : [OFFLINE_GENERIC_STEP],
    detalle: '',
    activo: true,
  };
}
