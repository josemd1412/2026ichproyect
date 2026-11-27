/**
 * Telemetría conversacional de ejemplo (BE12; D14, HU-26, RNF-19, RNF-20), para que el resumen de
 * telemetría no esté vacío en la demo.
 *
 * Sin datos personales (RNF-09): solo sesiones anónimas aleatorias, sin `userId`. Cada diálogo del
 * cliente tiene 1–3 turnos con eventos `asr`, `llm` y `logica` (latencia, confianza y, a veces, un
 * fallo o una interrupción del TTS). Se agregan los triages del servidor (`servidor:…`, incluido el
 * respaldo por reglas) y muestras de WER de una auditoría de acentos y géneros (`asr_wer`).
 *
 * Reproducible e idempotente: generador con semilla fija e ids `seed-t0001`… con `upsert`.
 */
import { createRng, planSeedReports, seedReferenceDate } from './40-reports';
import { demoModule } from './demo';
import type { SeedModule } from './types';

export const SEED_TELEMETRY_RNG = 2026451;
export const SEED_TELEMETRY_DIALOGS = 40;

/** Grupos de la auditoría de equidad (acento × género declarados, RNF-20). */
const AUDIT_GROUPS = [
  'andino-femenino',
  'andino-masculino',
  'costeño-femenino',
  'costeño-masculino',
];

export interface PlannedTelemetry {
  id: string;
  sesionAnonima: string;
  reportId: string | null;
  etapa: string;
  fallo: boolean;
  latenciaMs: number | null;
  turno: number | null;
  confianza: number | null;
  bargeIn: boolean | null;
  grupoAuditoria: string | null;
  en: Date;
}

/** Planifica los eventos (función pura y determinista para una fecha de referencia). */
export function planSeedTelemetry(referencia: Date): PlannedTelemetry[] {
  const rng = createRng(SEED_TELEMETRY_RNG);
  const between = (min: number, max: number) => min + rng() * (max - min);
  const int = (min: number, max: number) => Math.round(between(min, max));
  const hex = () =>
    Math.floor(rng() * 0xffffffff)
      .toString(16)
      .padStart(8, '0');

  // Los diálogos se enlazan con los primeros reportes no emergencia (ya existen en 40-reports).
  const reports = planSeedReports(referencia).filter((r) => !r.emergencia);
  const rows: PlannedTelemetry[] = [];
  const push = (row: Omit<PlannedTelemetry, 'id'>) =>
    rows.push({ id: `seed-t${String(rows.length + 1).padStart(4, '0')}`, ...row });

  for (let d = 0; d < SEED_TELEMETRY_DIALOGS; d++) {
    const report = reports[d % reports.length]!;
    const sesion = `demo-${hex()}`;
    const turnos = rng() < 0.55 ? 1 : rng() < 0.75 ? 2 : 3;
    let t = report.creadoEn.getTime() - turnos * 9000;
    for (let turno = 1; turno <= turnos; turno++) {
      const base = {
        sesionAnonima: sesion,
        reportId: report.id,
        turno,
        grupoAuditoria: null,
        bargeIn: null,
      };
      const asrFalla = rng() < 0.08;
      push({
        ...base,
        etapa: 'asr',
        fallo: asrFalla,
        latenciaMs: int(350, 1400),
        confianza: asrFalla ? between(0.3, 0.55) : between(0.75, 0.97),
        en: new Date((t += 1500)),
      });
      const llmFalla = rng() < 0.06;
      push({
        ...base,
        etapa: 'llm',
        fallo: llmFalla,
        latenciaMs: int(900, 3800),
        confianza: report.confianza,
        en: new Date((t += 2500)),
      });
      push({
        ...base,
        etapa: 'logica',
        fallo: rng() < 0.03,
        latenciaMs: int(20, 140),
        confianza: null,
        en: new Date((t += 200)),
      });
      // A veces el operario interrumpe al asistente (barge-in, RF-28).
      if (rng() < 0.15) {
        push({
          ...base,
          etapa: 'asr',
          fallo: false,
          latenciaMs: int(150, 450),
          confianza: null,
          bargeIn: true,
          en: new Date((t += 800)),
        });
      }
      t += 4000;
    }
    // Triage del servidor para el mismo reporte (el respaldo por reglas cuenta como fallo del LLM).
    push({
      sesionAnonima: `servidor:${hex()}`,
      reportId: report.id,
      turno: null,
      grupoAuditoria: null,
      bargeIn: null,
      etapa: 'llm',
      fallo: report.provisional,
      latenciaMs: report.provisional ? 8000 : int(800, 3500),
      confianza: report.confianza,
      en: report.creadoEn,
    });
  }

  // Auditoría de equidad del reconocimiento de voz: 6 muestras de WER por grupo.
  const auditoria = new Date(referencia.getTime() - 5 * 24 * 3600_000 + 15 * 3600_000).getTime();
  AUDIT_GROUPS.forEach((grupo, g) => {
    const sesion = `auditoria-${hex()}`;
    for (let n = 0; n < 6; n++) {
      push({
        sesionAnonima: sesion,
        reportId: null,
        turno: null,
        grupoAuditoria: grupo,
        bargeIn: null,
        etapa: 'asr_wer',
        fallo: false,
        latenciaMs: null,
        confianza: Math.round(between(0.06, 0.14) * 1000) / 1000,
        en: new Date(auditoria + g * 3600_000 + n * 60_000),
      });
    }
  });
  return rows;
}

const seedTelemetry: SeedModule = async ({ prisma, log }) => {
  const plan = planSeedTelemetry(seedReferenceDate());
  const existentes = new Set(
    (
      await prisma.report.findMany({
        where: { id: { startsWith: 'seed-r' } },
        select: { id: true },
      })
    ).map((r) => r.id),
  );
  for (const row of plan) {
    const { id, ...data } = row;
    await prisma.telemetryEvent.upsert({
      where: { id },
      update: {},
      create: {
        id,
        ...data,
        reportId: data.reportId && existentes.has(data.reportId) ? data.reportId : null,
      },
    });
  }
  log(`telemetría: ${plan.length} eventos anónimos (${SEED_TELEMETRY_DIALOGS} diálogos)`);
};

export default demoModule(seedTelemetry);
