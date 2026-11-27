import type { AssignedRoom, User } from '@safemine/shared';

/** "Zona 3" → "3", para decir "zona 3" sin repetir la palabra. */
function zoneLabel(zonaNombre: string): string {
  return zonaNombre.replace(/^zona\s+/i, '').trim() || zonaNombre;
}

/**
 * Saludo del inicio de turno (HU-01, criterio 2; informe §10.3, Flujo 1, paso 1):
 * "Hola Juan, turno día, zona 3." Usa solo el primer nombre (guía de voz §3.3) y ≤ 12 palabras.
 */
export function buildGreeting(user: Pick<User, 'nombre'>, sala: AssignedRoom | null): string {
  const firstName = user.nombre.trim().split(/\s+/)[0] ?? user.nombre;
  if (!sala) return `Hola ${firstName}, ya puedes empezar.`;
  return `Hola ${firstName}, turno ${sala.turnoNombre}, zona ${zoneLabel(sala.zonaNombre)}.`;
}
