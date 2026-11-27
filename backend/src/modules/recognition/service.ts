/**
 * Servicio de reconocimiento (BE10; HU-13, HU-18, RF-18, CU-08): nivel reflexivo del diseño
 * emocional de Norman.
 *
 * Racha: **reportes válidos enviados en los últimos 7 días** (ventana móvil). Se eligió en lugar de
 * "días consecutivos" porque nunca se "rompe": si un operario no reporta, la cifra baja sola, sin
 * aviso ni pérdida visible (HU-13, criterio 4). Válido = ENVIADO, RECIBIDO, EN_ATENCION o CERRADO
 * (los anulados y las falsas alarmas no cuentan). Se guarda en `Profile.racha` al confirmar.
 *
 * Filas `Recognition` por tipo:
 * - `agradecimiento` (interna): el mensaje dado al confirmar; hace idempotente la respuesta de
 *   `confirm` y permite no repetir la variante anterior. No se lista en la API.
 * - `insignia`: una por insignia nueva (con el reporte que la desbloqueó).
 * - `supervisor`: botón "Reconocer" (una por supervisor y reporte).
 *
 * Las operaciones de un mismo usuario se serializan en memoria (monolito de un proceso, D1) para
 * no otorgar dos veces la misma insignia.
 */
import type {
  Badge,
  ConfirmResponse,
  Recognition,
  RecognitionsResponse,
  ShiftSummaryResponse,
} from '@safemine/shared';
import type { PrismaClient } from '../../db/client';
import type { Prisma, Recognition as DbRecognition } from '../../db/generated/client';
import { emitToUser } from '../realtime';
import {
  FIRST_REPORT,
  GUARDIAN_CLOSED_REPORTS,
  HAWK_EYE,
  HAWK_EYE_WEEKLY_REPORTS,
  TEAM_BACKING,
  TEAM_BACKING_RECOGNITIONS,
  badgeText,
  guardianBadgeId,
  GUARDIAN_PREFIX,
  readStoredBadges,
  type StoredBadge,
} from './badges';
import { firstName, pickThanks, shiftSummaryMessage, supervisorMessage } from './messages';

export const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
/** Sin turno en el perfil, el resumen cubre las últimas 12 h. */
export const DEFAULT_SHIFT_MS = 12 * 60 * 60 * 1000;
/** Hora local de la operación (Perú, UTC−5 sin horario de verano). */
export const SITE_UTC_OFFSET_MS = -5 * 60 * 60 * 1000;

/** Estados que cuentan como reporte válido. */
export const VALID_STATES = ['ENVIADO', 'RECIBIDO', 'EN_ATENCION', 'CERRADO'] as const;
/** Tipos que se muestran en la API (`agradecimiento` es interno). */
export const PUBLIC_TYPES = ['supervisor', 'racha', 'insignia'] as const;
const THANKS_TYPE = 'agradecimiento';

export type ConfirmRecognition = ConfirmResponse['reconocimiento'];

export interface RecognitionLogger {
  error: (obj: object, msg?: string) => void;
}

export interface RecognitionServiceOptions {
  prisma: PrismaClient;
  now?: () => Date;
  /** Azar para elegir la variante del mensaje (tests). */
  random?: () => number;
  log?: RecognitionLogger;
}

export class RecognitionError extends Error {
  constructor(
    readonly statusCode: number,
    readonly code: string,
    readonly userMessage: string,
  ) {
    super(userMessage);
    this.name = 'RecognitionError';
  }
}

export function toApiRecognition(row: DbRecognition): Recognition {
  return {
    id: row.id,
    userId: row.userId,
    tipo: row.tipo as Recognition['tipo'],
    deUserId: row.deUserId,
    mensaje: row.mensaje,
    en: row.en.toISOString(),
  };
}

/** Inicio del turno vigente (UTC) a partir de `HH:mm` en hora local del sitio. */
export function shiftStart(now: Date, horaInicio: string | null | undefined): Date {
  const match = horaInicio ? /^(\d{1,2}):(\d{2})$/.exec(horaInicio) : null;
  if (!match) return new Date(now.getTime() - DEFAULT_SHIFT_MS);
  const local = new Date(now.getTime() + SITE_UTC_OFFSET_MS);
  const startLocal = Date.UTC(
    local.getUTCFullYear(),
    local.getUTCMonth(),
    local.getUTCDate(),
    Number(match[1]),
    Number(match[2]),
  );
  const start = startLocal - SITE_UTC_OFFSET_MS;
  return new Date(start > now.getTime() ? start - 24 * 60 * 60 * 1000 : start);
}

export class RecognitionService {
  private readonly prisma: PrismaClient;
  private readonly now: () => Date;
  private readonly random: () => number;
  private readonly log: RecognitionLogger;
  /** Cola por usuario (serializa la evaluación de insignias). */
  private readonly userQueues = new Map<string, Promise<unknown>>();
  /** Reconocimiento al confirmar en curso, por reporte (el listener y el hook lo comparten). */
  private readonly inFlight = new Map<string, Promise<ConfirmRecognition>>();

  constructor(options: RecognitionServiceOptions) {
    this.prisma = options.prisma;
    this.now = options.now ?? (() => new Date());
    this.random = options.random ?? Math.random;
    this.log = options.log ?? {
      error: (obj, msg) => console.error(msg ?? 'Error en reconocimiento', obj),
    };
  }

  // ── Reconocimiento al confirmar (HU-13, criterio 1) ──────────────────────

  /**
   * Agradecimiento, racha e insignias nuevas para el reporte recién confirmado. Es idempotente por
   * reporte: si ya se calculó, devuelve el mismo mensaje sin crear nada.
   */
  buildRecognition(userId: string, reportId: string): Promise<ConfirmRecognition> {
    const running = this.inFlight.get(reportId);
    if (running) return running;
    const task = this.withUser(userId, () => this.buildUnlocked(userId, reportId)).finally(() => {
      this.inFlight.delete(reportId);
    });
    this.inFlight.set(reportId, task);
    return task;
  }

  private async buildUnlocked(userId: string, reportId: string): Promise<ConfirmRecognition> {
    const report = await this.prisma.report.findUnique({ where: { id: reportId } });
    if (!report || report.autorId !== userId) {
      throw new RecognitionError(404, 'reporte_no_encontrado', 'No encontramos ese reporte.');
    }

    const existing = await this.prisma.recognition.findFirst({
      where: { userId, reportId, tipo: THANKS_TYPE },
    });
    if (existing) {
      const badges = await this.prisma.recognition.findMany({
        where: { userId, reportId, tipo: 'insignia' },
        orderBy: { en: 'asc' },
      });
      return {
        mensaje: existing.mensaje ?? 'Enviado. Gracias por cuidar a tu equipo.',
        racha: await this.weeklyCount(userId),
        insigniasNuevas: this.badgeNames(badges),
      };
    }

    const semana = await this.weeklyCount(userId);
    const [autor, previous, supervisor] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: userId } }),
      this.prisma.recognition.findFirst({
        where: { userId, tipo: THANKS_TYPE },
        orderBy: [{ en: 'desc' }, { id: 'desc' }],
      }),
      report.roomId
        ? this.prisma.user.findFirst({
            where: { rol: 'supervisor', activo: true, roomId: report.roomId },
            orderBy: { creadoEn: 'asc' },
          })
        : Promise.resolve(null),
    ]);
    const { mensaje } = pickThanks(
      {
        nombre: firstName(autor?.nombre),
        supervisor: supervisor ? firstName(supervisor.nombre) || null : null,
        semana,
      },
      previous?.mensaje ?? null,
      this.random,
    );

    await this.prisma.profile.upsert({
      where: { userId },
      create: { userId, racha: semana },
      update: { racha: semana },
    });
    await this.prisma.recognition.create({
      data: { userId, tipo: THANKS_TYPE, reportId, mensaje, en: this.now() },
    });
    const nuevas = await this.evaluateUnlocked(userId, reportId);
    return { mensaje, racha: semana, insigniasNuevas: nuevas.map((b) => b.nombre) };
  }

  // ── Insignias (HU-13, criterio 2; HU-18, criterio 2) ─────────────────────

  /** Evalúa las insignias del usuario, guarda las nuevas y las emite. */
  evaluateBadges(userId: string, reportId: string | null): Promise<Badge[]> {
    return this.withUser(userId, () => this.evaluateUnlocked(userId, reportId));
  }

  private async evaluateUnlocked(userId: string, reportId: string | null): Promise<Badge[]> {
    const now = this.now();
    const profile = await this.prisma.profile.upsert({
      where: { userId },
      create: { userId },
      update: {},
    });
    const stored = readStoredBadges(profile.insignias, now);
    const owned = new Set(stored.map((b) => b.id));

    const [total, semana, closedByZone, supervisorCount] = await Promise.all([
      this.prisma.report.count({ where: { autorId: userId, estado: { in: [...VALID_STATES] } } }),
      this.weeklyCount(userId),
      this.prisma.report.groupBy({
        by: ['zonaId'],
        where: { autorId: userId, estado: 'CERRADO', zonaId: { not: null } },
        _count: { _all: true },
      }),
      this.prisma.recognition.count({ where: { userId, tipo: 'supervisor' } }),
    ]);

    const earned: string[] = [];
    if (total >= 1) earned.push(FIRST_REPORT);
    if (semana >= HAWK_EYE_WEEKLY_REPORTS) earned.push(HAWK_EYE);
    for (const group of closedByZone) {
      if (group.zonaId && group._count._all >= GUARDIAN_CLOSED_REPORTS) {
        earned.push(guardianBadgeId(group.zonaId));
      }
    }
    if (supervisorCount >= TEAM_BACKING_RECOGNITIONS) earned.push(TEAM_BACKING);

    const fresh = earned.filter((id) => !owned.has(id));
    if (fresh.length === 0) return [];

    const en = now.toISOString();
    const next: StoredBadge[] = [...stored, ...fresh.map((id) => ({ id, en }))];
    await this.prisma.profile.update({
      where: { userId },
      data: { insignias: next as unknown as Prisma.InputJsonValue },
    });

    const zones = await this.zoneNames(fresh);
    const badges: Badge[] = [];
    for (const id of fresh) {
      const text = badgeText(id, zones.get(id));
      if (!text) continue;
      const row = await this.prisma.recognition.create({
        data: { userId, tipo: 'insignia', reportId, mensaje: text.mensaje, en: now },
      });
      this.emit(userId, row);
      badges.push({ id, nombre: text.nombre, descripcion: text.descripcion, en });
    }
    return badges;
  }

  // ── Botón "Reconocer" del supervisor (HU-18, CU-08) ──────────────────────

  /**
   * Crea el reconocimiento del supervisor (o HSE) para el autor del reporte, lo emite y evalúa las
   * insignias. Idempotente por par supervisor–reporte: la segunda vez devuelve el mismo y no emite.
   */
  async recognize(
    supervisorId: string,
    reportId: string,
    customMessage?: string,
  ): Promise<{ recognition: Recognition; repetido: boolean }> {
    const report = await this.prisma.report.findUnique({ where: { id: reportId } });
    if (!report) {
      throw new RecognitionError(404, 'reporte_no_encontrado', 'No encontramos ese reporte.');
    }
    if (report.estado === 'BORRADOR' || report.estado === 'ANULADO') {
      throw new RecognitionError(
        409,
        'reporte_no_reconocible',
        'Este reporte no está enviado; no se puede reconocer.',
      );
    }
    return this.withUser(report.autorId, async () => {
      const existing = await this.prisma.recognition.findFirst({
        where: { tipo: 'supervisor', deUserId: supervisorId, reportId },
      });
      if (existing) return { recognition: toApiRecognition(existing), repetido: true };

      const supervisor = await this.prisma.user.findUnique({ where: { id: supervisorId } });
      const mensaje = customMessage?.trim() || supervisorMessage(firstName(supervisor?.nombre));
      const row = await this.prisma.recognition.create({
        data: {
          userId: report.autorId,
          tipo: 'supervisor',
          deUserId: supervisorId,
          reportId,
          mensaje,
          en: this.now(),
        },
      });
      this.emit(report.autorId, row);
      await this.evaluateUnlocked(report.autorId, reportId);
      return { recognition: toApiRecognition(row), repetido: false };
    });
  }

  // ── Consultas (P09, S03 y resumen del turno) ─────────────────────────────

  /** Racha semanal, insignias y reconocimientos (sin los agradecimientos internos). */
  async listForUser(userId: string): Promise<RecognitionsResponse> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { perfil: true },
    });
    if (!user) {
      throw new RecognitionError(404, 'usuario_no_encontrado', 'No encontramos a esa persona.');
    }
    const now = this.now();
    const stored = readStoredBadges(user.perfil?.insignias, now);
    const zones = await this.zoneNames(stored.map((b) => b.id));
    const insignias = stored.flatMap((b): Badge[] => {
      const text = badgeText(b.id, zones.get(b.id));
      return text
        ? [
            {
              id: b.id,
              nombre: text.nombre,
              descripcion: text.descripcion,
              en: new Date(b.en).toISOString(),
            },
          ]
        : [];
    });
    const rows = await this.prisma.recognition.findMany({
      where: { userId, tipo: { in: [...PUBLIC_TYPES] } },
      orderBy: { en: 'desc' },
      take: 50,
    });
    return {
      racha: await this.weeklyCount(userId),
      insignias,
      reconocimientos: rows.map(toApiRecognition),
    };
  }

  /** Resumen reflexivo del turno vigente (HU-13, criterio 3). */
  async shiftSummary(userId: string): Promise<ShiftSummaryResponse> {
    const now = this.now();
    const profile = await this.prisma.profile.findUnique({
      where: { userId },
      include: { turno: true },
    });
    const desde = shiftStart(now, profile?.turno?.horaInicio);
    const where = {
      autorId: userId,
      estado: { in: [...VALID_STATES] },
      enviadoEn: { gte: desde, lte: now },
    };
    const [reportes, cerrados, reconocimientos, racha] = await Promise.all([
      this.prisma.report.count({ where }),
      this.prisma.report.count({ where: { ...where, estado: 'CERRADO' } }),
      this.prisma.recognition.count({
        where: { userId, tipo: { in: [...PUBLIC_TYPES] }, en: { gte: desde, lte: now } },
      }),
      this.weeklyCount(userId),
    ]);
    return {
      mensaje: shiftSummaryMessage(reportes, cerrados),
      desde: desde.toISOString(),
      reportes,
      cerrados,
      reconocimientos,
      racha,
    };
  }

  /** Reportes válidos enviados en los últimos 7 días (la racha semanal). */
  async weeklyCount(userId: string): Promise<number> {
    const now = this.now();
    return this.prisma.report.count({
      where: {
        autorId: userId,
        estado: { in: [...VALID_STATES] },
        enviadoEn: { gte: new Date(now.getTime() - WEEK_MS), lte: now },
      },
    });
  }

  // ── Auxiliares ───────────────────────────────────────────────────────────

  private async withUser<T>(userId: string, task: () => Promise<T>): Promise<T> {
    const previous = this.userQueues.get(userId) ?? Promise.resolve();
    const run = previous.catch(() => undefined).then(task);
    const tail = run.catch(() => undefined);
    this.userQueues.set(userId, tail);
    void tail.then(() => {
      if (this.userQueues.get(userId) === tail) this.userQueues.delete(userId);
    });
    return run;
  }

  /** Nombre de la zona de cada insignia de guardián (id de insignia → nombre de zona). */
  private async zoneNames(badgeIds: string[]): Promise<Map<string, string>> {
    const zoneIds = badgeIds
      .filter((id) => id.startsWith(GUARDIAN_PREFIX))
      .map((id) => id.slice(GUARDIAN_PREFIX.length));
    if (zoneIds.length === 0) return new Map();
    const zones = await this.prisma.zone.findMany({ where: { id: { in: zoneIds } } });
    return new Map(zones.map((z) => [guardianBadgeId(z.id), z.nombre]));
  }

  /** Nombres de las insignias otorgadas en las filas `insignia` dadas (para la respuesta de confirm). */
  private badgeNames(rows: DbRecognition[]): string[] {
    return rows.flatMap((row) => {
      const match = /^Nueva insignia: (.+?)\. /.exec(row.mensaje ?? '');
      return match ? [match[1]!] : [];
    });
  }

  private emit(userId: string, row: DbRecognition): void {
    try {
      emitToUser(userId, 'recognition:new', { recognition: toApiRecognition(row) });
    } catch (err) {
      this.log.error({ err, userId }, 'No se pudo emitir recognition:new.');
    }
  }
}
