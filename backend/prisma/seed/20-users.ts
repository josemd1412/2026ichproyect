/**
 * Usuarios de demostración (BE12, HU-22 criterio 1, RF-21). Se suman a los 4 de `00-base.ts` y a
 * BRI001 de `05-brigada.ts` para llegar a 19 usuarios repartidos en las 3 zonas y los 2 turnos.
 *
 * Todos los nombres son **ficticios** (nombres y apellidos peruanos comunes combinados al azar); no
 * corresponden a personas reales. Rubén, Lucía y Jorge son las personas del informe PC2 §2.4.
 *
 * Los perfiles son variados a propósito (tema, velocidad y volumen de la voz, modo silencio,
 * anonimato por defecto, consentimientos, racha e insignias) para que la demo muestre la
 * personalización (HU-11, HU-24) sin configurar nada a mano.
 *
 * Idempotente: `upsert` por `codigo` sin cambiar nada si el usuario ya existe (ni el PIN).
 */
import type { Role, Theme } from '../../src/db/client';
import type { Prisma } from '../../src/db/generated/client';
import { hashPin } from '../../src/db/pin';
import type { SEED_ZONES } from './00-base';
import { roomSlug, SEED_AREA, SEED_SHIFTS } from './00-base';
import { demoModule } from './demo';
import type { SeedModule } from './types';

type ZoneName = (typeof SEED_ZONES)[number];
type ShiftSlug = (typeof SEED_SHIFTS)[number]['slug'];

export interface SeedDemoUser {
  codigo: string;
  nombre: string;
  rol: Role;
  /** PIN público de demostración (solo datos simulados). */
  pin: string;
  /** Descripción corta para el README y los mensajes del simulador. */
  puesto: string;
  /** Zona y turno habituales; sin ellos el usuario no tiene sala fija (HSE, brigada). */
  zona?: ZoneName;
  turno?: ShiftSlug;
  perfil?: {
    tema?: Theme;
    ttsRate?: number;
    ttsVolume?: number;
    modoSilencio?: boolean;
    adaptarEmocion?: boolean;
    anonimoPorDefecto?: boolean;
    palabrasPorMinuto?: number;
    racha?: number;
    insignias?: string[];
    consentimientos?: { voz: boolean; emociones: boolean; vocabulario: boolean };
    horasUso?: Record<string, number>;
    /** Vocabulario personal aprendido (RF-16): término → tipo de riesgo o forma normalizada. */
    vocab?: { termino: string; normalizado: string; frecuencia: number }[];
  };
}

const TODO = { voz: true, emociones: true, vocabulario: true };
const SOLO_VOZ = { voz: true, emociones: false, vocabulario: false };

export const SEED_DEMO_USERS: readonly SeedDemoUser[] = [
  // ── Operarios ──────────────────────────────────────────────────────────────
  {
    codigo: 'OP002',
    nombre: 'Rubén Condori Mamani',
    rol: 'operario',
    pin: '1002',
    puesto: 'Operador de scoop, interior mina (persona 1 del informe)',
    zona: 'Zona 3',
    turno: 'dia',
    perfil: {
      tema: 'oscuro',
      // Leve hipoacusia en el oído izquierdo: voz algo más lenta y volumen al máximo (§2.3).
      ttsRate: 0.9,
      ttsVolume: 1,
      palabrasPorMinuto: 118,
      racha: 5,
      insignias: ['primer-aviso', 'ojo-de-halcon', 'respaldo-del-equipo'],
      consentimientos: TODO,
      horasUso: { '08': 3, '10': 6, '11': 4, '15': 2 },
      vocab: [
        { termino: 'planchón', normalizado: 'derrumbe', frecuencia: 4 },
        { termino: 'chute', normalizado: 'chute', frecuencia: 3 },
        { termino: 'escup', normalizado: 'scoop', frecuencia: 2 },
      ],
    },
  },
  {
    codigo: 'OP003',
    nombre: 'Wilmer Ccahuana Huillca',
    rol: 'operario',
    pin: '1003',
    puesto: 'Perforista de jumbo',
    zona: 'Zona 2',
    turno: 'dia',
    perfil: {
      tema: 'sol',
      ttsRate: 1.2,
      palabrasPorMinuto: 152,
      racha: 2,
      insignias: ['primer-aviso'],
      consentimientos: SOLO_VOZ,
      horasUso: { '09': 2, '13': 3 },
    },
  },
  {
    codigo: 'OP004',
    nombre: 'Edith Apaza Quispe',
    rol: 'operario',
    pin: '1004',
    puesto: 'Operadora de shotcrete',
    zona: 'Zona 1',
    turno: 'noche',
    perfil: {
      tema: 'claro',
      ttsRate: 1,
      palabrasPorMinuto: 134,
      racha: 3,
      insignias: ['primer-aviso'],
      consentimientos: TODO,
      horasUso: { '21': 2, '23': 3, '02': 1 },
    },
  },
  {
    codigo: 'OP005',
    nombre: 'Percy Huanca Laura',
    rol: 'operario',
    pin: '1005',
    puesto: 'Ayudante de winche',
    zona: 'Zona 2',
    turno: 'noche',
    perfil: {
      tema: 'oscuro',
      // Trabaja junto al winche: prefiere solo pantalla y vibración.
      modoSilencio: true,
      ttsRate: 1.1,
      consentimientos: SOLO_VOZ,
      horasUso: { '20': 1, '01': 2 },
    },
  },
  {
    codigo: 'OP006',
    nombre: 'Maribel Yupanqui Soto',
    rol: 'operario',
    pin: '1006',
    puesto: 'Operaria de cargador frontal',
    zona: 'Zona 3',
    turno: 'noche',
    perfil: {
      tema: 'oscuro',
      ttsRate: 0.8,
      ttsVolume: 0.8,
      anonimoPorDefecto: true,
      adaptarEmocion: false,
      palabrasPorMinuto: 109,
      consentimientos: { voz: true, emociones: false, vocabulario: true },
      horasUso: { '22': 2, '04': 1 },
    },
  },
  {
    codigo: 'OP007',
    nombre: 'Freddy Choque Ramos',
    rol: 'operario',
    pin: '1007',
    puesto: 'Maestro de obra, andamios y encofrado',
    zona: 'Zona 1',
    turno: 'dia',
    perfil: {
      tema: 'sol',
      ttsRate: 1.3,
      palabrasPorMinuto: 161,
      racha: 1,
      insignias: ['primer-aviso'],
      consentimientos: TODO,
      horasUso: { '07': 1, '12': 4 },
    },
  },
  {
    codigo: 'OP008',
    nombre: 'Yeny Mamani Cutipa',
    rol: 'operario',
    pin: '1008',
    puesto: 'Operadora de chancadora',
    zona: 'Zona 2',
    turno: 'dia',
    perfil: {
      tema: 'claro',
      ttsRate: 1,
      consentimientos: SOLO_VOZ,
      horasUso: { '10': 1 },
    },
  },
  // ── Supervisores (uno por sala que no cubre SUP001) ───────────────────────
  {
    codigo: 'SUP002',
    nombre: 'Lucía Paredes Rojas',
    rol: 'supervisor',
    pin: '2002',
    puesto: 'Supervisora de turno (persona 2 del informe)',
    zona: 'Zona 3',
    turno: 'dia',
    perfil: { tema: 'claro', ttsRate: 1.1, consentimientos: SOLO_VOZ },
  },
  {
    codigo: 'SUP003',
    nombre: 'Hernán Villca Pari',
    rol: 'supervisor',
    pin: '2003',
    puesto: 'Supervisor de perforación y voladura',
    zona: 'Zona 2',
    turno: 'dia',
    perfil: { tema: 'sol', consentimientos: SOLO_VOZ },
  },
  {
    codigo: 'SUP004',
    nombre: 'Gladys Ticona Flores',
    rol: 'supervisor',
    pin: '2004',
    puesto: 'Supervisora de sostenimiento',
    zona: 'Zona 1',
    turno: 'noche',
    perfil: { tema: 'oscuro', consentimientos: SOLO_VOZ },
  },
  {
    codigo: 'SUP005',
    nombre: 'Teodoro Arce Vilca',
    rol: 'supervisor',
    pin: '2005',
    puesto: 'Supervisor de izaje y servicios',
    zona: 'Zona 2',
    turno: 'noche',
    perfil: { tema: 'oscuro', ttsRate: 0.9, consentimientos: SOLO_VOZ },
  },
  {
    codigo: 'SUP006',
    nombre: 'Milagros Ccopa Luna',
    rol: 'supervisor',
    pin: '2006',
    puesto: 'Supervisora de acarreo',
    zona: 'Zona 3',
    turno: 'noche',
    perfil: { tema: 'oscuro', consentimientos: SOLO_VOZ },
  },
  // ── HSE y brigada ─────────────────────────────────────────────────────────
  {
    codigo: 'HSE002',
    nombre: 'Jorge Salazar Cáceres',
    rol: 'hse',
    pin: '3002',
    puesto: 'Ingeniero de Seguridad HSE (persona 3 del informe)',
    perfil: { tema: 'claro', consentimientos: SOLO_VOZ },
  },
  {
    codigo: 'BRI002',
    nombre: 'Nelly Cusi Mayta',
    rol: 'brigada',
    pin: '5002',
    puesto: 'Brigadista de rescate',
    perfil: { tema: 'oscuro', consentimientos: SOLO_VOZ },
  },
];

const seedUsers: SeedModule = async ({ prisma, log }) => {
  const area = await prisma.area.findUniqueOrThrow({ where: { nombre: SEED_AREA } });
  const zonas = await prisma.zone.findMany({ where: { areaId: area.id } });
  const turnos = await prisma.shift.findMany();
  const rooms = await prisma.room.findMany();

  for (const u of SEED_DEMO_USERS) {
    const shift = SEED_SHIFTS.find((s) => s.slug === u.turno);
    const zona = zonas.find((z) => z.nombre === u.zona) ?? null;
    const turno = turnos.find((t) => t.nombre === shift?.nombre) ?? null;
    const sala =
      u.zona && u.turno
        ? (rooms.find((r) => r.slug === roomSlug(u.zona!, u.turno!)) ?? null)
        : null;
    const p = u.perfil ?? {};
    // Insignias con fecha fija relativa al usuario, en el formato `[{ id, en }]` del esquema.
    const insignias = (p.insignias ?? []).map((id, i) => ({
      id,
      en: new Date(Date.UTC(2026, 10, 2 + i * 6, 15)).toISOString(),
    }));
    const perfil: Prisma.ProfileCreateWithoutUserInput = {
      ttsRate: p.ttsRate ?? 1,
      ttsVolume: p.ttsVolume ?? 1,
      modoSilencio: p.modoSilencio ?? false,
      tema: p.tema ?? 'oscuro',
      adaptarEmocion: p.adaptarEmocion ?? true,
      anonimoPorDefecto: p.anonimoPorDefecto ?? false,
      palabrasPorMinuto: p.palabrasPorMinuto ?? null,
      racha: p.racha ?? 0,
      insignias,
      horasUso: p.horasUso ?? {},
      consentimientos: p.consentimientos ?? {},
      ...(zona ? { zonaHabitual: { connect: { id: zona.id } } } : {}),
      ...(turno ? { turno: { connect: { id: turno.id } } } : {}),
      ...(p.vocab?.length ? { vocab: { create: p.vocab } } : {}),
    };
    await prisma.user.upsert({
      where: { codigo: u.codigo },
      update: {},
      create: {
        codigo: u.codigo,
        nombre: u.nombre,
        rol: u.rol,
        pinHash: await hashPin(u.pin),
        qrToken: `qr-${u.codigo.toLowerCase()}`,
        area: { connect: { id: area.id } },
        ...(sala ? { sala: { connect: { id: sala.id } } } : {}),
        perfil: { create: perfil },
      },
    });
  }
  log(`usuarios: ${SEED_DEMO_USERS.length} de demostración`);
};

export default demoModule(seedUsers);
