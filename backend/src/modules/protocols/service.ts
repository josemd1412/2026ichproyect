/**
 * Acceso al catálogo de protocolos en la base (BE5). BE6 (triage) usa `findProtocol` para el RAG
 * ligero: filtra por tipo y activos, y elige por palabras clave con `pickBestProtocol`.
 */
import { Protocol, type RiskType } from '@safemine/shared';
import { getPrisma, type PrismaClient } from '../../db/client';
import { genericProtocol, pickBestProtocol } from './catalog';

type ProtocolRow = Awaited<ReturnType<PrismaClient['protocol']['findFirstOrThrow']>>;

/** Fila de Prisma → entidad de la API (valida `tipo` y `pasosInmediatos`, que se guardan como texto/Json). */
export function toProtocol(row: ProtocolRow): Protocol {
  return Protocol.parse({
    id: row.id,
    codigo: row.codigo,
    tipo: row.tipo,
    titulo: row.titulo,
    pasosInmediatos: row.pasosInmediatos,
    detalle: row.detalle,
    activo: row.activo,
  });
}

export interface ProtocolFilter {
  tipo?: RiskType;
  activo?: boolean;
}

export async function listProtocols(
  filter: ProtocolFilter = {},
  prisma: PrismaClient = getPrisma(),
): Promise<Protocol[]> {
  const rows = await prisma.protocol.findMany({
    where: { tipo: filter.tipo, activo: filter.activo },
    orderBy: { codigo: 'asc' },
  });
  return rows.map(toProtocol);
}

export async function getProtocolById(
  id: string,
  prisma: PrismaClient = getPrisma(),
): Promise<Protocol | null> {
  const row = await prisma.protocol.findUnique({ where: { id } });
  return row ? toProtocol(row) : null;
}

/**
 * Recupera el protocolo activo más pertinente para el tipo de riesgo y la transcripción.
 * Si el catálogo no tiene ninguno, devuelve el protocolo genérico `P-GEN-00` (HU-05, criterio 2).
 * Nunca devuelve un protocolo fuera del catálogo, salvo ese genérico.
 */
export async function findProtocol(
  tipo: RiskType,
  texto?: string,
  prisma: PrismaClient = getPrisma(),
): Promise<Protocol> {
  const candidates = await listProtocols({ tipo, activo: true }, prisma);
  return pickBestProtocol(candidates, texto) ?? genericProtocol(tipo);
}
