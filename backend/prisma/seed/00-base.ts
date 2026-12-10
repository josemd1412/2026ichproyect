/**
 * Seed mínimo (B4): 1 área, 3 zonas, 2 turnos, las 6 salas zona × turno y 1 usuario por rol con
 * perfil. Es idempotente: usa claves naturales (`nombre`, `slug`, `codigo`) con `upsert`, así que
 * correrlo dos veces no duplica filas ni cambia los PIN ya creados.
 */
import { hashPin } from '../../src/db/pin';
import type { Role } from '../../src/db/client';
import type { SeedModule } from './types';

export const SEED_AREA = 'Mina Demo';

export const SEED_ZONES = ['Zona 1', 'Zona 2', 'Zona 3'] as const;

export const SEED_SHIFTS = [
  { nombre: 'día', slug: 'dia', horaInicio: '07:00', horaFin: '19:00' },
  { nombre: 'noche', slug: 'noche', horaInicio: '19:00', horaFin: '07:00' },
] as const;

/** Usuarios de demostración. Los PIN son públicos a propósito (solo datos simulados). */
export const SEED_USERS: ReadonlyArray<{ codigo: string; nombre: string; rol: Role; pin: string }> =
  [
    { codigo: 'OP001', nombre: 'Juan Quispe', rol: 'operario', pin: '1111' },
    { codigo: 'SUP001', nombre: 'Rosa Huamán', rol: 'supervisor', pin: '2222' },
    { codigo: 'HSE001', nombre: 'Carlos Mendoza', rol: 'hse', pin: '3333' },
    { codigo: 'ADM001', nombre: 'Lucía Torres', rol: 'admin', pin: '4444' },
  ];

/** `Zona 1` + `día` → `zona-1-dia` (canal de Socket.IO `room:zona-1-dia`). */
export function roomSlug(zona: string, turnoSlug: string): string {
  return `${zona.toLowerCase().replace(/\s+/g, '-')}-${turnoSlug}`;
}

const seedBase: SeedModule = async ({ prisma, log }) => {
  const area = await prisma.area.upsert({
    where: { nombre: SEED_AREA },
    update: {},
    create: { nombre: SEED_AREA },
  });

  const zonas = [];
  for (const nombre of SEED_ZONES) {
    zonas.push(
      await prisma.zone.upsert({
        where: { areaId_nombre: { areaId: area.id, nombre } },
        update: {},
        create: { nombre, areaId: area.id },
      }),
    );
  }

  const turnos = [];
  for (const { slug, ...data } of SEED_SHIFTS) {
    turnos.push({
      slug,
      ...(await prisma.shift.upsert({ where: { nombre: data.nombre }, update: {}, create: data })),
    });
  }

  for (const zona of zonas) {
    for (const turno of turnos) {
      const slug = roomSlug(zona.nombre, turno.slug);
      await prisma.room.upsert({
        where: { slug },
        update: {},
        create: { slug, zonaId: zona.id, turnoId: turno.id },
      });
    }
  }

  // Operario y supervisor trabajan en Zona 1, turno día; HSE y admin no tienen sala fija.
  const zona1 = zonas[0]!;
  const dia = turnos[0]!;
  const sala = await prisma.room.findUniqueOrThrow({
    where: { slug: roomSlug(zona1.nombre, dia.slug) },
  });

  for (const u of SEED_USERS) {
    const enCampo = u.rol === 'operario' || u.rol === 'supervisor';
    await prisma.user.upsert({
      where: { codigo: u.codigo },
      update: {},
      create: {
        codigo: u.codigo,
        nombre: u.nombre,
        rol: u.rol,
        pinHash: await hashPin(u.pin),
        qrToken: `qr-${u.codigo.toLowerCase()}`,
        areaId: area.id,
        roomId: enCampo ? sala.id : null,
        perfil: {
          create: {
            zonaHabitualId: enCampo ? zona1.id : null,
            turnoId: enCampo ? dia.id : null,
            // Cuentas de demostración: la voz ya está permitida (sin ese permiso el micrófono no abre).
            consentimientos: { voz: true, emociones: false, vocabulario: false },
          },
        },
      },
    });
  }

  log(
    `base: 1 área, ${zonas.length} zonas, ${turnos.length} turnos, ${zonas.length * turnos.length} salas, ${SEED_USERS.length} usuarios`,
  );
};

export default seedBase;
