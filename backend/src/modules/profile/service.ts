/**
 * Servicio del perfil (RF-02, HU-24, RNF-09): lee y actualiza las preferencias del usuario y
 * convierte las filas de Prisma al formato de la API de `@safemine/shared`.
 *
 * También resuelve la sala asignada (zona habitual × turno → `Room`, RF-13), que usa el login (auth).
 * La personalización continua (velocidad medida, vocabulario, horario de uso) es de BE9 y vivirá en
 * `profile/personalization/`.
 */
import {
  EmotionRecord,
  TTS_RATE_MAX,
  TTS_RATE_MIN,
  type AssignedRoom,
  type Consents,
  type Profile,
  type ProfilePatchRequest,
  type User,
} from '@safemine/shared';
import type { PrismaClient } from '../../db/client';
import type { Prisma, Profile as DbProfile, User as DbUser } from '../../db/generated/client';

/** Error de negocio con código HTTP y mensaje amable para la persona usuaria. */
export class ProfileServiceError extends Error {
  constructor(
    readonly statusCode: number,
    readonly code: string,
    readonly userMessage: string,
  ) {
    super(userMessage);
    this.name = 'ProfileServiceError';
  }
}

// ── Conversión Prisma → API ────────────────────────────────────────────────

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Lee los consentimientos guardados (Json). Lo que falte cuenta como "no aceptado". */
export function readConsents(value: unknown): Consents {
  const stored = isRecord(value) ? value : {};
  return {
    voz: stored['voz'] === true,
    emociones: stored['emociones'] === true,
    vocabulario: stored['vocabulario'] === true,
  };
}

/** Insignias: el seed guarda `[{ id, en }]`; la API solo expone los identificadores. */
function readBadges(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item): string[] => {
    if (typeof item === 'string') return [item];
    if (isRecord(item) && typeof item['id'] === 'string') return [item['id']];
    return [];
  });
}

/** Emociones registradas; acepta `origen` o `fuente` y descarta las entradas inválidas. */
function readEmotions(value: unknown): EmotionRecord[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item): EmotionRecord[] => {
    if (!isRecord(item)) return [];
    const parsed = EmotionRecord.safeParse({ ...item, origen: item['origen'] ?? item['fuente'] });
    return parsed.success ? [parsed.data] : [];
  });
}

export function toApiUser(user: DbUser): User {
  return { id: user.id, nombre: user.nombre, rol: user.rol, areaId: user.areaId };
}

export function toApiProfile(profile: DbProfile): Profile {
  return {
    userId: profile.userId,
    ttsRate: clamp(profile.ttsRate, TTS_RATE_MIN, TTS_RATE_MAX),
    ttsVolume: clamp(profile.ttsVolume, 0, 1),
    tema: profile.tema,
    modoSilencio: profile.modoSilencio,
    adaptarEmocion: profile.adaptarEmocion,
    anonimoPorDefecto: profile.anonimoPorDefecto,
    zonaHabitualId: profile.zonaHabitualId,
    turnoId: profile.turnoId,
    consentimientos: readConsents(profile.consentimientos),
    palabrasPorMinuto: profile.palabrasPorMinuto,
    racha: profile.racha,
    insignias: readBadges(profile.insignias),
    emociones: readEmotions(profile.emociones),
  };
}

// ── Consultas ──────────────────────────────────────────────────────────────

/** Usuario activo con su perfil (lo crea con valores por defecto si aún no existe). */
export async function getActiveUserWithProfile(
  prisma: PrismaClient,
  userId: string,
): Promise<{ user: DbUser; profile: DbProfile } | null> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || !user.activo) return null;
  const profile = await prisma.profile.upsert({
    where: { userId },
    update: {},
    create: { userId },
  });
  return { user, profile };
}

/**
 * Sala asignada: la de la zona habitual × turno del perfil (RF-13). Si el perfil no tiene ambos
 * datos, se usa la sala guardada en el usuario; si tampoco hay, `null` (HSE, brigada, admin).
 */
export async function resolveAssignedRoom(
  prisma: PrismaClient,
  user: DbUser,
  profile: DbProfile,
): Promise<AssignedRoom | null> {
  const include = { zona: true, turno: true } as const;
  const room =
    profile.zonaHabitualId && profile.turnoId
      ? await prisma.room.findUnique({
          where: { zonaId_turnoId: { zonaId: profile.zonaHabitualId, turnoId: profile.turnoId } },
          include,
        })
      : user.roomId
        ? await prisma.room.findUnique({ where: { id: user.roomId }, include })
        : null;
  if (!room) return null;
  return {
    id: room.id,
    slug: room.slug,
    zonaId: room.zonaId,
    zonaNombre: room.zona.nombre,
    turnoId: room.turnoId,
    turnoNombre: room.turno.nombre,
  };
}

// ── Actualización (PATCH /me/profile) ──────────────────────────────────────

/** Aplica un PATCH parcial. Los consentimientos se combinan uno a uno con los guardados. */
export async function updateProfile(
  prisma: PrismaClient,
  userId: string,
  patch: ProfilePatchRequest,
): Promise<DbProfile> {
  const current = await prisma.profile.upsert({
    where: { userId },
    update: {},
    create: { userId },
  });
  const { consentimientos, borrarEmociones, zonaHabitualId, turnoId, ...simple } = patch;

  if (zonaHabitualId) {
    const zone = await prisma.zone.findUnique({ where: { id: zonaHabitualId } });
    if (!zone) {
      throw new ProfileServiceError(
        400,
        'zona_desconocida',
        'No encontramos esa zona. Elige una de la lista o dila de nuevo.',
      );
    }
  }
  if (turnoId) {
    const shift = await prisma.shift.findUnique({ where: { id: turnoId } });
    if (!shift) {
      throw new ProfileServiceError(
        400,
        'turno_desconocido',
        'No encontramos ese turno. Elige uno de la lista.',
      );
    }
  }

  const data: Prisma.ProfileUncheckedUpdateInput = { ...simple };
  if (zonaHabitualId !== undefined) data.zonaHabitualId = zonaHabitualId;
  if (turnoId !== undefined) data.turnoId = turnoId;
  if (consentimientos) {
    const merged: Consents = { ...readConsents(current.consentimientos), ...consentimientos };
    data.consentimientos = merged;
    // Retirar el consentimiento de emociones borra las ya registradas (RNF-09).
    if (merged.emociones === false) data.emociones = [];
  }
  if (borrarEmociones) data.emociones = [];

  const updated = await prisma.profile.update({ where: { userId }, data });

  // Si cambió la zona o el turno habitual, el usuario pasa a la sala correspondiente (RF-13).
  if (zonaHabitualId !== undefined || turnoId !== undefined) {
    const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
    const room = await resolveAssignedRoom(prisma, { ...user, roomId: null }, updated);
    await prisma.user.update({ where: { id: userId }, data: { roomId: room?.id ?? null } });
  }

  return updated;
}
