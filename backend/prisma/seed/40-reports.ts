/**
 * Reportes históricos simulados de las últimas 4 semanas (BE12; HU-22 criterio 1, RF-21).
 *
 * Genera 64 reportes con tipos, severidades, zonas, turnos y estados variados, cada uno con su
 * bitácora (`ReportEvent`) coherente con la máquina de estados y los textos que escribe el backend
 * real (BE7 y BE8): BORRADOR → ENVIADO → RECIBIDO → EN_ATENCION → CERRADO, anulados por el autor
 * (deshacer) o por el supervisor (falsa alarma, duplicado) y 3 emergencias que pasan directo a
 * ENVIADO. Incluye acciones correctivas, severidades ajustadas por el supervisor (para medir la
 * precisión de la IA), reportes provisionales del respaldo por reglas, reportes anónimos y
 * reconocimientos.
 *
 * Reproducible: un generador pseudoaleatorio con semilla fija (`SEED_RNG`) decide todo, así que
 * `planSeedReports(referencia)` devuelve siempre los mismos datos para la misma fecha de referencia.
 * Las fechas son relativas a la medianoche de hoy (o a `SEED_FECHA_REFERENCIA`, ISO, si se define)
 * para que el dashboard y la analítica del HSE muestren datos recientes.
 *
 * Idempotente: ids fijos (`seed-r001`, `seed-r001-e1`…) con `upsert`; correrlo de nuevo no duplica
 * ni modifica filas ya creadas. No usa el módulo de reconocimiento (BE10): escribe con Prisma.
 */
import type { RiskType, Severity } from '@safemine/shared';
import type { ActionStatus, ReportStatus } from '../../src/db/client';
import { EMERGENCY_NOTE, UNDO_NOTE } from '../../src/modules/alerts';
import { joinNotes, severityChangeNote } from '../../src/modules/reports/supervisor';
import { roomSlug, SEED_SHIFTS, SEED_USERS } from './00-base';
import { SEED_DEMO_USERS } from './20-users';
import { demoModule } from './demo';
import type { SeedModule } from './types';

/** Semilla fija del generador (CC451 · 2026). */
export const SEED_RNG = 4512026;
export const SEED_REPORTS_COUNT = 64;
/** Índices que son emergencias (botón de emergencia, sin confirmación). */
const EMERGENCY_INDEXES = new Set([9, 31, 52]);

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

/** mulberry32: generador pequeño, rápido y determinista. */
export function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Template {
  tipo: RiskType;
  severidad: Severity;
  /** Lo que dicta el operario; `{z}` es el número de zona. */
  texto: string;
  descripcion: string;
  ubicacion: string;
  equipo?: string;
  personas?: number;
  responsable: string;
  accion: string;
}

const TEMPLATES: readonly Template[] = [
  {
    tipo: 'derrame',
    severidad: 'ambar',
    texto: 'Reporto derrame de aceite en zona {z}, cerca del chute, puede resbalar alguien.',
    descripcion: 'Derrame de aceite junto al chute; piso resbaloso',
    ubicacion: 'chute',
    responsable: 'Cuadrilla de limpieza',
    accion: 'Contener con kit antiderrame y limpiar la zona',
  },
  {
    tipo: 'derrame',
    severidad: 'ambar',
    texto: 'El scoop está botando petróleo en la rampa de la zona {z}, la manguera está reventada.',
    descripcion: 'Fuga de petróleo por manguera reventada del scoop',
    ubicacion: 'rampa',
    equipo: 'scoop',
    responsable: 'Mantenimiento mecánico',
    accion: 'Cambiar la manguera y limpiar la rampa',
  },
  {
    tipo: 'derrumbe',
    severidad: 'rojo',
    texto: 'Hay planchón suelto en el techo del tajo, zona {z}, falta desatar.',
    descripcion: 'Planchón suelto en el techo del tajo, pendiente de desatado',
    ubicacion: 'tajo',
    responsable: 'Cuadrilla de desatado',
    accion: 'Desatar el planchón y reforzar con shotcrete',
  },
  {
    tipo: 'derrumbe',
    severidad: 'ambar',
    texto: 'En la galería de la zona {z} se ve el hastial fracturado, caen piedritas.',
    descripcion: 'Hastial fracturado con caída de fragmentos pequeños',
    ubicacion: 'galería',
    responsable: 'Sostenimiento',
    accion: 'Instalar pernos y malla en el hastial',
  },
  {
    tipo: 'caida_objetos',
    severidad: 'ambar',
    texto: 'El andamio del módulo B en zona {z} no tiene rodapié, se pueden caer herramientas.',
    descripcion: 'Andamio sin rodapié; riesgo de caída de herramientas',
    ubicacion: 'andamio del módulo B',
    equipo: 'andamio',
    responsable: 'Cuadrilla de andamieros',
    accion: 'Colocar rodapiés y revisar la tarjeta del andamio',
  },
  {
    tipo: 'caida_objetos',
    severidad: 'rojo',
    texto: 'La grúa está pasando carga suspendida sobre la gente en zona {z}.',
    descripcion: 'Carga suspendida pasando sobre personal',
    ubicacion: 'patio de izaje',
    equipo: 'grúa',
    responsable: 'Rigger y operador de grúa',
    accion: 'Delimitar el radio de izaje y reinstruir al rigger',
  },
  {
    tipo: 'electrico',
    severidad: 'ambar',
    texto: 'Hay un cable pelado al lado del tablero eléctrico de la zona {z}.',
    descripcion: 'Cable pelado junto al tablero eléctrico',
    ubicacion: 'tablero eléctrico',
    responsable: 'Electricista de guardia',
    accion: 'Bloquear, etiquetar y reemplazar el cable',
  },
  {
    tipo: 'electrico',
    severidad: 'ambar',
    texto: 'La extensión de la mezcladora en zona {z} está en el agua empozada.',
    descripcion: 'Extensión eléctrica sumergida en agua empozada',
    ubicacion: 'zona de mezclado',
    equipo: 'mezcladora',
    responsable: 'Electricista de guardia',
    accion: 'Desenergizar y elevar la extensión con soportes',
  },
  {
    tipo: 'gas',
    severidad: 'rojo',
    texto:
      'Huele a humos de voladura en el crucero de la zona {z}, la ventilación no está jalando.',
    descripcion: 'Humos de voladura acumulados; ventilación deficiente',
    ubicacion: 'crucero',
    equipo: 'ventilador',
    responsable: 'Ventilación',
    accion: 'Revisar el ventilador y medir gases antes de reingresar',
  },
  {
    tipo: 'incendio',
    severidad: 'rojo',
    texto: 'Sale humo del motor del dumper en la bocamina de zona {z}.',
    descripcion: 'Humo saliendo del motor del dumper',
    ubicacion: 'bocamina',
    equipo: 'dumper',
    responsable: 'Mantenimiento mecánico',
    accion: 'Inspeccionar el sistema eléctrico del motor y recargar el extintor',
  },
  {
    tipo: 'incendio',
    severidad: 'ambar',
    texto: 'Están soldando cerca de los trapos con aceite en zona {z}, no hay extintor.',
    descripcion: 'Soldadura cerca de material combustible y sin extintor',
    ubicacion: 'taller',
    responsable: 'Supervisor de taller',
    accion: 'Retirar el material combustible y colocar extintor',
  },
  {
    tipo: 'epp_faltante',
    severidad: 'verde',
    texto: 'Un compañero de la contrata está trabajando sin lentes de seguridad en zona {z}.',
    descripcion: 'Trabajador sin lentes de seguridad',
    ubicacion: 'frente',
    responsable: 'Capataz de la contrata',
    accion: 'Entregar lentes y recordar el uso de EPP en la charla',
  },
  {
    tipo: 'epp_faltante',
    severidad: 'ambar',
    texto: 'En la losa del tercer piso, zona {z}, dos personas sin arnés.',
    descripcion: 'Dos trabajadores en altura sin arnés',
    ubicacion: 'losa del tercer piso',
    personas: 2,
    responsable: 'Capataz de obra',
    accion: 'Detener el trabajo y verificar arnés y línea de vida',
  },
  {
    tipo: 'acto_inseguro',
    severidad: 'ambar',
    texto: 'El volquete bajó con exceso de velocidad por la rampa de la zona {z}.',
    descripcion: 'Volquete con exceso de velocidad en la rampa',
    ubicacion: 'rampa',
    equipo: 'volquete',
    responsable: 'Jefe de guardia',
    accion: 'Conversar con el operador y revisar el registro de velocidad',
  },
  {
    tipo: 'acto_inseguro',
    severidad: 'verde',
    texto: 'Están entrando al tajo de la zona {z} sin llenar el IPERC.',
    descripcion: 'Ingreso al tajo sin IPERC llenado',
    ubicacion: 'tajo',
    responsable: 'Jefe de guardia',
    accion: 'Reforzar el llenado del IPERC antes de iniciar la tarea',
  },
  {
    tipo: 'condicion_insegura',
    severidad: 'verde',
    texto: 'La baranda de la escalera de acceso en zona {z} está suelta.',
    descripcion: 'Baranda suelta en la escalera de acceso',
    ubicacion: 'escalera de acceso',
    responsable: 'Mantenimiento civil',
    accion: 'Fijar la baranda y señalizar mientras tanto',
  },
  {
    tipo: 'condicion_insegura',
    severidad: 'ambar',
    texto: 'Hay una abertura en la losa sin tapar en zona {z}.',
    descripcion: 'Abertura en losa sin protección',
    ubicacion: 'losa',
    responsable: 'Capataz de obra',
    accion: 'Tapar la abertura con tablones fijados y señalizar',
  },
  {
    tipo: 'condicion_insegura',
    severidad: 'verde',
    texto: 'Se quemó la luminaria del buzón de la zona {z}, está muy oscuro.',
    descripcion: 'Buzón sin iluminación',
    ubicacion: 'buzón',
    responsable: 'Electricista de guardia',
    accion: 'Cambiar la luminaria',
  },
  {
    tipo: 'persona_herida',
    severidad: 'rojo',
    texto: 'Un compañero se golpeó la mano con la barretilla en zona {z}, está sangrando.',
    descripcion: 'Trabajador con herida en la mano por golpe de barretilla',
    ubicacion: 'frente',
    personas: 1,
    responsable: 'Tópico y brigada',
    accion: 'Atender en tópico y revisar el procedimiento de desatado',
  },
  {
    tipo: 'otro',
    severidad: 'verde',
    texto: 'El winche de la zona {z} hace un ruido raro, no sé si es normal.',
    descripcion: 'Ruido anormal en el winche',
    ubicacion: 'estación del winche',
    equipo: 'winche',
    responsable: 'Mantenimiento mecánico',
    accion: 'Inspeccionar el winche en la próxima parada',
  },
];

const EMERGENCIES: readonly Template[] = [
  {
    tipo: 'persona_herida',
    severidad: 'rojo',
    texto: 'Emergencia, un compañero quedó atrapado por el scoop en zona {z}.',
    descripcion: 'Trabajador atrapado por el scoop',
    ubicacion: 'cámara de carguío',
    equipo: 'scoop',
    personas: 1,
    responsable: 'Brigada de rescate',
    accion: 'Rescate, evacuación al tópico e investigación del incidente',
  },
  {
    tipo: 'derrumbe',
    severidad: 'rojo',
    texto: 'Emergencia, se cayó el techo en el tajo de la zona {z}.',
    descripcion: 'Caída de rocas en el tajo',
    ubicacion: 'tajo',
    responsable: 'Brigada de rescate',
    accion: 'Evacuar la labor, verificar personal y reforzar el sostenimiento',
  },
  {
    tipo: 'gas',
    severidad: 'rojo',
    texto: 'Emergencia, hay gaseado en la chimenea de la zona {z}, un compañero se mareó.',
    descripcion: 'Gaseado en la chimenea con un trabajador mareado',
    ubicacion: 'chimenea',
    personas: 1,
    responsable: 'Brigada de rescate',
    accion: 'Ventilar, evacuar y medir gases antes de reingresar',
  },
];

const EMOTIONS = ['calma', 'calma', 'calma', 'apuro', 'estres'] as const;
const SEVERITY_ORDER: readonly Severity[] = ['verde', 'ambar', 'rojo'];
const RECOGNITION_MESSAGES = [
  'Gracias por avisar a tiempo. Así cuidamos al equipo.',
  'Buen ojo. Tu reporte evitó un accidente.',
  'Gracias por reportar con detalle; lo atendimos rápido.',
];

export interface PlannedEvent {
  id: string;
  actorCodigo: string | null;
  deEstado: ReportStatus | null;
  aEstado: ReportStatus;
  nota: string | null;
  en: Date;
}

export interface PlannedReport {
  id: string;
  autorCodigo: string;
  salaSlug: string;
  zona: string;
  tipo: RiskType;
  ubicacion: string;
  descripcion: string;
  transcripcion: string;
  personasAfectadas: number | null;
  equipo: string | null;
  severidadIA: Severity;
  severidadFinal: Severity | null;
  confianza: number;
  fuenteTriage: 'llm' | 'reglas';
  emocionInferida: string | null;
  provisional: boolean;
  emergencia: boolean;
  anonimo: boolean;
  estado: ReportStatus;
  creadoEn: Date;
  enviadoEn: Date;
  cerradoEn: Date | null;
  actualizadoEn: Date;
  eventos: PlannedEvent[];
  accion: {
    id: string;
    responsable: string;
    accion: string;
    estado: ActionStatus;
    plazo: Date;
    asignadaPorCodigo: string;
    creadoEn: Date;
  } | null;
  reconocimiento: { id: string; deCodigo: string; mensaje: string; en: Date } | null;
}

interface FieldUser {
  codigo: string;
  zona: string;
  turno: string;
  anonimoPorDefecto: boolean;
}

/** Operarios y supervisores con sala fija (base + demostración). */
function fieldUsers(rol: 'operario' | 'supervisor'): FieldUser[] {
  const base = SEED_USERS.filter((u) => u.rol === rol).map((u) => ({
    codigo: u.codigo,
    zona: 'Zona 1',
    turno: 'dia',
    anonimoPorDefecto: false,
  }));
  const demo = SEED_DEMO_USERS.filter((u) => u.rol === rol && u.zona && u.turno).map((u) => ({
    codigo: u.codigo,
    zona: u.zona!,
    turno: u.turno!,
    anonimoPorDefecto: u.perfil?.anonimoPorDefecto ?? false,
  }));
  return [...base, ...demo];
}

/**
 * Planifica los reportes (función pura). `referencia` es el "ahora" de la simulación: todos los
 * reportes quedan antes de esa fecha y dentro de los 28 días previos.
 */
export function planSeedReports(referencia: Date): PlannedReport[] {
  const rng = createRng(SEED_RNG);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(rng() * list.length)]!;
  const between = (min: number, max: number) => min + rng() * (max - min);
  const chance = (p: number) => rng() < p;

  const operarios = fieldUsers('operario');
  const supervisores = fieldUsers('supervisor');
  const supervisorDe = (zona: string, turno: string) =>
    supervisores.find((s) => s.zona === zona && s.turno === turno)?.codigo ?? 'SUP001';

  const ref = referencia.getTime();
  const reports: PlannedReport[] = [];

  for (let i = 0; i < SEED_REPORTS_COUNT; i++) {
    const id = `seed-r${String(i + 1).padStart(3, '0')}`;
    const emergencia = EMERGENCY_INDEXES.has(i);
    const autor = pick(operarios);
    const plantilla = emergencia
      ? EMERGENCIES[[...EMERGENCY_INDEXES].indexOf(i)]!
      : pick(TEMPLATES);
    // A veces el operario reporta algo de una zona vecina en su mismo turno.
    const zona = chance(0.15) ? pick(['Zona 1', 'Zona 2', 'Zona 3']) : autor.zona;
    const salaSlug = roomSlug(zona, autor.turno);
    const supervisor = supervisorDe(zona, autor.turno);
    const numeroZona = zona.replace(/\D/g, '');

    // Fecha: los primeros reportes son los más recientes (pendientes del dashboard).
    const dias = i < 6 ? 1 + Math.floor(i / 3) : 1 + Math.floor(between(0, 27));
    const shift = SEED_SHIFTS.find((s) => s.slug === autor.turno)!;
    const horaInicio = Number(shift.horaInicio.slice(0, 2));
    let creado = ref - dias * DAY + horaInicio * HOUR + between(0.3, 11.5) * HOUR;
    if (creado >= ref) creado -= DAY;

    // Severidad de la IA: la típica del tipo, a veces un nivel arriba o abajo.
    let severidadIA = plantilla.severidad;
    if (!emergencia && chance(0.2)) {
      const idx = SEVERITY_ORDER.indexOf(severidadIA) + (chance(0.5) ? 1 : -1);
      severidadIA = SEVERITY_ORDER[Math.min(2, Math.max(0, idx))]!;
    }

    // Estado según la antigüedad.
    let estado: ReportStatus;
    if (emergencia) estado = 'CERRADO';
    else if (i < 2) estado = 'ENVIADO';
    else if (i < 4) estado = 'RECIBIDO';
    else if (i < 6) estado = 'EN_ATENCION';
    else if (i === 6 || i === 7) estado = 'ANULADO';
    else {
      const r = rng();
      if (dias <= 3) estado = r < 0.4 ? 'RECIBIDO' : r < 0.8 ? 'EN_ATENCION' : 'CERRADO';
      else
        estado = r < 0.1 ? 'ANULADO' : r < 0.22 ? 'EN_ATENCION' : r < 0.27 ? 'RECIBIDO' : 'CERRADO';
    }
    // Una alerta roja no queda días sin acuse.
    if (estado === 'ENVIADO' && severidadIA === 'rojo') severidadIA = 'ambar';

    const provisional = !emergencia && chance(0.12);
    const anonimo = !emergencia && (autor.anonimoPorDefecto || chance(0.12));
    const confianza = provisional ? between(0.45, 0.6) : between(0.72, 0.97);

    // El supervisor ajusta la severidad en ~25 % de los atendidos (precisión de la IA).
    const atendido = estado === 'RECIBIDO' || estado === 'EN_ATENCION' || estado === 'CERRADO';
    let severidadFinal: Severity | null = null;
    if (atendido) {
      severidadFinal = severidadIA;
      if (!emergencia && chance(provisional ? 0.5 : 0.22)) {
        const idx = SEVERITY_ORDER.indexOf(severidadIA) + (chance(0.5) ? 1 : -1);
        severidadFinal = SEVERITY_ORDER[idx < 0 ? 1 : idx > 2 ? 1 : idx]!;
      }
    }

    const eventos: PlannedEvent[] = [];
    const ev = (
      actorCodigo: string | null,
      deEstado: ReportStatus | null,
      aEstado: ReportStatus,
      nota: string | null,
      en: number,
    ) =>
      eventos.push({
        id: `${id}-e${eventos.length + 1}`,
        actorCodigo,
        deEstado,
        aEstado,
        nota,
        en: new Date(Math.round(en)),
      });

    let t = creado;
    let enviado: number;
    if (emergencia) {
      enviado = t;
      ev(autor.codigo, null, 'ENVIADO', EMERGENCY_NOTE, t);
    } else {
      ev(
        autor.codigo,
        null,
        'BORRADOR',
        JSON.stringify({
          accion: 'creado',
          fuente: provisional ? 'reglas' : 'llm',
          provisional,
        }),
        t,
      );
      t += between(15, 75) * 1000;
      enviado = t;
      ev(autor.codigo, 'BORRADOR', 'ENVIADO', null, t);
    }

    let cerradoEn: number | null = null;
    let accion: PlannedReport['accion'] = null;
    const rojo = (severidadFinal ?? severidadIA) === 'rojo' || emergencia;

    if (estado === 'ANULADO') {
      if (i === 6 || chance(0.5)) {
        // Deshacer dentro de los 10 s (RF-25).
        t += between(3, 9) * 1000;
        ev(autor.codigo, 'ENVIADO', 'ANULADO', UNDO_NOTE, t);
      } else {
        t += between(2, 15) * MIN;
        ev(supervisor, 'ENVIADO', 'RECIBIDO', null, t);
        t += between(5, 40) * MIN;
        const motivo = chance(0.5) ? 'falsa alarma' : 'duplicado';
        ev(supervisor, 'RECIBIDO', 'ANULADO', `Anulado: ${motivo}.`, t);
      }
    } else if (atendido) {
      t += rojo ? between(15, 140) * 1000 : between(1, 25) * MIN;
      const cambio = severityChangeNote(
        { severidadFinal: null, severidadIA, emergencia },
        severidadFinal ?? undefined,
      );
      ev(supervisor, 'ENVIADO', 'RECIBIDO', cambio, t);
      if (estado === 'EN_ATENCION' || estado === 'CERRADO') {
        t += between(rojo ? 2 : 5, rojo ? 15 : 90) * MIN;
        ev(
          supervisor,
          'RECIBIDO',
          'EN_ATENCION',
          joinNotes(`Asignado a ${plantilla.responsable}: ${plantilla.accion}.`),
          t,
        );
        accion = {
          id: `${id}-a1`,
          responsable: plantilla.responsable,
          accion: plantilla.accion,
          estado: estado === 'CERRADO' ? 'HECHA' : chance(0.5) ? 'EN_CURSO' : 'PENDIENTE',
          plazo: new Date(Math.round(t + (rojo ? 4 * HOUR : between(1, 3) * DAY))),
          asignadaPorCodigo: supervisor,
          creadoEn: new Date(Math.round(t)),
        };
      }
      if (estado === 'CERRADO') {
        t += rojo ? between(40, 240) * MIN : between(3, 40) * HOUR;
        if (t >= ref) t = ref - between(5, 60) * MIN;
        cerradoEn = t;
        ev(supervisor, 'EN_ATENCION', 'CERRADO', 'Acción correctiva completada y verificada.', t);
      }
    }

    const reconocimiento =
      estado === 'CERRADO' && (emergencia || chance(0.3))
        ? {
            id: `${id}-k1`,
            deCodigo: supervisor,
            mensaje: pick(RECOGNITION_MESSAGES),
            en: new Date(Math.round((cerradoEn ?? t) + 2 * MIN)),
          }
        : null;

    reports.push({
      id,
      autorCodigo: autor.codigo,
      salaSlug,
      zona,
      tipo: plantilla.tipo,
      ubicacion: plantilla.ubicacion,
      descripcion: plantilla.descripcion,
      transcripcion: plantilla.texto.replace('{z}', numeroZona),
      personasAfectadas: plantilla.personas ?? null,
      equipo: plantilla.equipo ?? null,
      severidadIA,
      severidadFinal,
      confianza: Math.round(confianza * 100) / 100,
      fuenteTriage: provisional ? 'reglas' : 'llm',
      emocionInferida: emergencia ? 'miedo' : pick(EMOTIONS),
      provisional,
      emergencia,
      anonimo,
      estado,
      creadoEn: new Date(Math.round(creado)),
      enviadoEn: new Date(Math.round(enviado)),
      cerradoEn: cerradoEn === null ? null : new Date(Math.round(cerradoEn)),
      actualizadoEn: eventos[eventos.length - 1]!.en,
      eventos,
      accion,
      reconocimiento,
    });
  }
  return reports;
}

/** Medianoche local de hoy, o `SEED_FECHA_REFERENCIA` (ISO) si está definida. */
export function seedReferenceDate(env: NodeJS.ProcessEnv = process.env): Date {
  const fixed = env['SEED_FECHA_REFERENCIA'];
  if (fixed) {
    const d = new Date(fixed);
    if (!Number.isNaN(d.getTime())) return d;
  }
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

const seedReports: SeedModule = async ({ prisma, log }) => {
  const plan = planSeedReports(seedReferenceDate());

  const users = await prisma.user.findMany({ select: { id: true, codigo: true } });
  const userId = new Map(users.map((u) => [u.codigo, u.id]));
  const idOf = (codigo: string): string => {
    const found = userId.get(codigo);
    if (!found) throw new Error(`El seed de reportes necesita al usuario ${codigo}.`);
    return found;
  };
  const rooms = await prisma.room.findMany({ include: { zona: true } });
  const protocols = await prisma.protocol.findMany({
    where: { activo: true },
    orderBy: { codigo: 'asc' },
  });

  for (const r of plan) {
    const sala = rooms.find((room) => room.slug === r.salaSlug);
    if (!sala) throw new Error(`No existe la sala ${r.salaSlug}.`);
    const protocolo = protocols.find((p) => p.tipo === r.tipo) ?? null;

    await prisma.report.upsert({
      where: { id: r.id },
      update: {},
      create: {
        id: r.id,
        clientId: r.id,
        autorId: idOf(r.autorCodigo),
        zonaId: sala.zonaId,
        roomId: sala.id,
        tipo: r.tipo,
        ubicacion: r.ubicacion,
        descripcion: r.descripcion,
        transcripcion: r.transcripcion,
        personasAfectadas: r.personasAfectadas,
        equipo: r.equipo,
        severidadIA: r.severidadIA,
        severidadFinal: r.severidadFinal,
        confianza: r.confianza,
        fuenteTriage: r.fuenteTriage,
        emocionInferida: r.emocionInferida,
        provisional: r.provisional,
        emergencia: r.emergencia,
        anonimo: r.anonimo,
        estado: r.estado,
        protocoloId: protocolo?.id ?? null,
        creadoEn: r.creadoEn,
        enviadoEn: r.enviadoEn,
        cerradoEn: r.cerradoEn,
        actualizadoEn: r.actualizadoEn,
      },
    });

    for (const e of r.eventos) {
      await prisma.reportEvent.upsert({
        where: { id: e.id },
        update: {},
        create: {
          id: e.id,
          reportId: r.id,
          actorId: e.actorCodigo ? idOf(e.actorCodigo) : null,
          deEstado: e.deEstado,
          aEstado: e.aEstado,
          nota: e.nota,
          en: e.en,
        },
      });
    }

    if (r.accion) {
      const a = r.accion;
      await prisma.correctiveAction.upsert({
        where: { id: a.id },
        update: {},
        create: {
          id: a.id,
          reportId: r.id,
          responsable: a.responsable,
          accion: a.accion,
          estado: a.estado,
          plazo: a.plazo,
          asignadaPorId: idOf(a.asignadaPorCodigo),
          creadoEn: a.creadoEn,
          actualizadoEn: r.actualizadoEn,
        },
      });
    }

    if (r.reconocimiento) {
      const k = r.reconocimiento;
      await prisma.recognition.upsert({
        where: { id: k.id },
        update: {},
        create: {
          id: k.id,
          userId: idOf(r.autorCodigo),
          tipo: 'supervisor',
          deUserId: idOf(k.deCodigo),
          reportId: r.id,
          mensaje: k.mensaje,
          en: k.en,
        },
      });
    }
  }

  // Reconocimientos del sistema para Rubén (racha e insignia, coherentes con su perfil).
  const ruben = userId.get('OP002');
  if (ruben) {
    const ref = seedReferenceDate().getTime();
    const sistema = [
      { id: 'seed-k-racha-op002', tipo: 'racha', mensaje: 'Cinco reportes válidos seguidos.' },
      { id: 'seed-k-insignia-op002', tipo: 'insignia', mensaje: 'Insignia "Ojo atento".' },
    ];
    for (const [n, k] of sistema.entries()) {
      await prisma.recognition.upsert({
        where: { id: k.id },
        update: {},
        create: { ...k, userId: ruben, en: new Date(ref - (n + 2) * DAY + 11 * HOUR) },
      });
    }
  }

  const porEstado = plan.reduce<Record<string, number>>((acc, r) => {
    acc[r.estado] = (acc[r.estado] ?? 0) + 1;
    return acc;
  }, {});
  log(
    `reportes: ${plan.length} históricos (${Object.entries(porEstado)
      .map(([k, v]) => `${k} ${v}`)
      .join(', ')})`,
  );
};

export default demoModule(seedReports);
