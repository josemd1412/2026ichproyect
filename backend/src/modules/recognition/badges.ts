/**
 * Catálogo de insignias (BE10; HU-13 criterio 2, HU-18 criterio 2; informe §8.3, nivel reflexivo).
 *
 * Cada insignia se obtiene una sola vez y nunca se pierde (HU-13, criterio 4: sin penalización).
 *
 * | id                     | Nombre                   | Regla                                                   |
 * | :--------------------- | :----------------------- | :------------------------------------------------------ |
 * | `primer-aviso`         | Primer aviso             | Primer reporte válido enviado                           |
 * | `ojo-de-halcon`        | Ojo de halcón            | 5 reportes válidos en los últimos 7 días                |
 * | `guardian-zona:{id}`   | Guardián de la zona N    | 3 reportes propios CERRADOS en la misma zona (una por zona) |
 * | `respaldo-del-equipo`  | Respaldo del equipo      | 3 reconocimientos de supervisión (botón "Reconocer")    |
 */

export const FIRST_REPORT = 'primer-aviso';
export const HAWK_EYE = 'ojo-de-halcon';
export const TEAM_BACKING = 'respaldo-del-equipo';
export const GUARDIAN_PREFIX = 'guardian-zona:';

/** Umbrales de las reglas. */
export const HAWK_EYE_WEEKLY_REPORTS = 5;
export const GUARDIAN_CLOSED_REPORTS = 3;
export const TEAM_BACKING_RECOGNITIONS = 3;

export interface BadgeText {
  nombre: string;
  descripcion: string;
  /** Mensaje del `recognition:new` (≤ 12 palabras). */
  mensaje: string;
}

export const guardianBadgeId = (zonaId: string) => `${GUARDIAN_PREFIX}${zonaId}`;

/** "Zona 1" → "zona 1" (para "Guardián de la zona 1"). */
function zoneLabel(zona: string | null | undefined): string {
  if (!zona) return 'tu zona';
  return zona.replace(/^Zona\b/, 'zona');
}

/**
 * Textos de una insignia por su id. `zoneName` resuelve el nombre de la zona de las insignias de
 * guardián. Devuelve null si el id no pertenece al catálogo.
 */
export function badgeText(id: string, zoneName?: string | null): BadgeText | null {
  switch (id) {
    case FIRST_REPORT:
      return {
        nombre: 'Primer aviso',
        descripcion: 'Enviaste tu primer reporte. Así empieza la cultura de seguridad.',
        mensaje: 'Nueva insignia: Primer aviso. Gracias por dar el primer paso.',
      };
    case HAWK_EYE:
      return {
        nombre: 'Ojo de halcón',
        descripcion: 'Cinco reportes en una semana. Tu atención protege a todos.',
        mensaje: 'Nueva insignia: Ojo de halcón. Cinco reportes esta semana.',
      };
    case TEAM_BACKING:
      return {
        nombre: 'Respaldo del equipo',
        descripcion: 'Tu supervisión reconoció tres de tus reportes.',
        mensaje: 'Nueva insignia: Respaldo del equipo. Tus reportes son valorados.',
      };
    default: {
      if (!id.startsWith(GUARDIAN_PREFIX)) return null;
      const zona = zoneLabel(zoneName);
      return {
        nombre: `Guardián de la ${zona}`,
        descripcion: `Tres riesgos cerrados en la ${zona} gracias a tus reportes.`,
        mensaje: `Nueva insignia: Guardián de la ${zona}. Tres riesgos cerrados ahí.`,
      };
    }
  }
}

/** Una entrada de `Profile.insignias` (`[{ "id": "...", "en": "ISO-8601" }]`). */
export interface StoredBadge {
  id: string;
  en: string;
}

/** Lee `Profile.insignias` tolerando cadenas sueltas y entradas inválidas. */
export function readStoredBadges(value: unknown, fallbackDate: Date): StoredBadge[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item): StoredBadge[] => {
    if (typeof item === 'string') return [{ id: item, en: fallbackDate.toISOString() }];
    if (item && typeof item === 'object' && typeof (item as { id?: unknown }).id === 'string') {
      const en = (item as { en?: unknown }).en;
      return [
        {
          id: (item as { id: string }).id,
          en:
            typeof en === 'string' && !Number.isNaN(Date.parse(en))
              ? en
              : fallbackDate.toISOString(),
        },
      ];
    }
    return [];
  });
}
