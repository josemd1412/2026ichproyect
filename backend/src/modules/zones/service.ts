/**
 * Catálogo de zonas y turnos (FE5). El cliente solo conoce la zona de su sala; para corregir
 * "la zona es 4" o mostrar la zona en "Mis reportes" (P07) necesita el catálogo del área.
 */
import type { ZonesResponse } from '@safemine/shared';
import { getPrisma, type PrismaClient } from '../../db/client';

export interface ZoneCatalogViewer {
  id: string;
}

/**
 * Zonas del área pedida (o del área del usuario; si no tiene área, todas), todos los turnos y el
 * supervisor de la sala actual del usuario, para nombrarlo en los acuses ("Lucía recibió…").
 */
export async function getZoneCatalog(
  viewer: ZoneCatalogViewer,
  areaId: string | undefined,
  prisma: PrismaClient = getPrisma(),
): Promise<ZonesResponse> {
  const user = await prisma.user.findUnique({
    where: { id: viewer.id },
    select: { areaId: true, roomId: true },
  });
  const area = areaId ?? user?.areaId ?? undefined;

  const [zonas, turnos, supervisor] = await Promise.all([
    prisma.zone.findMany({
      where: area ? { areaId: area } : {},
      orderBy: { nombre: 'asc' },
      select: { id: true, nombre: true, areaId: true },
    }),
    prisma.shift.findMany({
      orderBy: { horaInicio: 'asc' },
      select: { id: true, nombre: true, horaInicio: true, horaFin: true },
    }),
    user?.roomId
      ? prisma.user.findFirst({
          where: { roomId: user.roomId, rol: 'supervisor', activo: true },
          orderBy: { nombre: 'asc' },
          select: { id: true, nombre: true },
        })
      : Promise.resolve(null),
  ]);

  return { zonas, turnos, supervisor: supervisor ?? null };
}
