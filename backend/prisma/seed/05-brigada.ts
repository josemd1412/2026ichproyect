/**
 * Seed de la brigada de emergencia (BE1): un usuario BRI001 / PIN 5555 con rol `brigada`.
 * La brigada no tiene sala de zona fija: recibe las alertas rojas en `room:brigada` (RF-11).
 * Es idempotente: `upsert` por `codigo`, sin cambiar el PIN si el usuario ya existe.
 */
import { hashPin } from '../../src/db/pin';
import { SEED_AREA } from './00-base';
import type { SeedModule } from './types';

export const SEED_BRIGADA = { codigo: 'BRI001', nombre: 'Miguel Ccori', pin: '5555' } as const;

const seedBrigada: SeedModule = async ({ prisma, log }) => {
  const area = await prisma.area.findUnique({ where: { nombre: SEED_AREA } });
  await prisma.user.upsert({
    where: { codigo: SEED_BRIGADA.codigo },
    update: {},
    create: {
      codigo: SEED_BRIGADA.codigo,
      nombre: SEED_BRIGADA.nombre,
      rol: 'brigada',
      pinHash: await hashPin(SEED_BRIGADA.pin),
      qrToken: `qr-${SEED_BRIGADA.codigo.toLowerCase()}`,
      areaId: area?.id ?? null,
      perfil: { create: {} },
    },
  });
  log('brigada: 1 usuario (BRI001)');
};

export default seedBrigada;
