/**
 * Vocabulario del área (BE12; RNF-12, RF-16, HU-11). Jerga de mina subterránea, tajo abierto y obra
 * de construcción en español peruano (informe PC2 §2.2), con el tipo de riesgo al que suele apuntar.
 *
 * Convención de `VocabTerm` (la misma que usa `profile/personalization`): `normalizado` guarda el
 * tipo de riesgo (`derrame`, `derrumbe`…) cuando el término lo indica; si no, la forma normalizada
 * del término (minúsculas y sin tildes). El triage solo pasa al LLM los que tienen tipo de riesgo;
 * los demás sirven de diccionario para reconocer equipos y lugares.
 *
 * Idempotente: `upsert` por `(areaId, termino)`; correrlo otra vez actualiza el tipo sin duplicar.
 */
import type { RiskType } from '@safemine/shared';
import { SEED_AREA } from './00-base';
import { demoModule } from './demo';
import type { SeedModule } from './types';

/** `[término, tipo de riesgo o null, frecuencia de uso en el área]`. */
type Term = readonly [termino: string, tipo: Exclude<RiskType, 'otro'> | null, frecuencia: number];

export const SEED_VOCAB: readonly Term[] = [
  // ── Labores y lugares de mina subterránea ─────────────────────────────────
  ['chute', null, 9],
  ['buzón', null, 6],
  ['tolva', null, 5],
  ['tajo', null, 8],
  ['galería', null, 7],
  ['crucero', null, 5],
  ['rampa', null, 8],
  ['chimenea', null, 4],
  ['frente', null, 7],
  ['labor', null, 6],
  ['bocamina', null, 4],
  ['socavón', null, 3],
  ['subnivel', null, 3],
  ['cámara de refugio', null, 2],
  ['echadero', null, 3],
  ['pique', null, 4],
  ['estocada', null, 2],
  ['cortada', null, 2],
  ['nivel', null, 6],
  ['by pass', null, 3],
  // ── Equipos de mina ───────────────────────────────────────────────────────
  ['scoop', null, 9],
  ['scooptram', null, 4],
  ['jumbo', null, 7],
  ['dumper', null, 5],
  ['volquete', null, 6],
  ['locomotora', null, 3],
  ['carro minero', null, 3],
  ['winche', null, 5],
  ['jackleg', null, 4],
  ['stoper', null, 3],
  ['perforadora', null, 5],
  ['empernador', null, 3],
  ['lanzador de shotcrete', null, 3],
  ['mixer', null, 4],
  ['compresora', null, 4],
  ['ventilador', null, 4],
  ['manga de ventilación', null, 3],
  ['chancadora', null, 5],
  ['faja transportadora', null, 5],
  ['cargador frontal', null, 4],
  ['camión cisterna', null, 2],
  ['grupo electrógeno', null, 3],
  // ── Sostenimiento y operación ─────────────────────────────────────────────
  ['shotcrete', null, 8],
  ['perno split set', null, 3],
  ['perno helicoidal', null, 3],
  ['malla electrosoldada', null, 3],
  ['cimbra', null, 3],
  ['cuadro de madera', null, 2],
  ['relleno', null, 5],
  ['relleno hidráulico', null, 2],
  ['desatado', null, 7],
  ['barretilla', null, 5],
  ['voladura', null, 6],
  ['disparo', null, 5],
  ['tiro cortado', 'acto_inseguro', 3],
  ['tiro soplado', 'condicion_insegura', 2],
  ['guardia', null, 4],
  ['carguío', null, 4],
  ['acarreo', null, 4],
  ['limpieza', null, 4],
  ['ventilación', null, 4],
  // ── Derrumbe y caída de rocas ─────────────────────────────────────────────
  ['planchón', 'derrumbe', 8],
  ['bancos sueltos', 'derrumbe', 4],
  ['roca suelta', 'derrumbe', 6],
  ['caída de rocas', 'derrumbe', 6],
  ['desprendimiento', 'derrumbe', 5],
  ['sobreexcavación', 'derrumbe', 2],
  ['techo fracturado', 'derrumbe', 3],
  ['hastial', 'derrumbe', 3],
  ['corona', 'derrumbe', 3],
  ['estallido de roca', 'derrumbe', 2],
  ['talud', 'derrumbe', 4],
  ['deslizamiento', 'derrumbe', 3],
  ['zanja sin entibar', 'derrumbe', 3],
  ['entibado', 'derrumbe', 2],
  // ── Caída de objetos y trabajo en altura ─────────────────────────────────
  ['andamio', 'caida_objetos', 8],
  ['plataforma', 'caida_objetos', 4],
  ['carga suspendida', 'caida_objetos', 4],
  ['izaje', 'caida_objetos', 5],
  ['grúa', 'caida_objetos', 4],
  ['grúa torre', 'caida_objetos', 3],
  ['eslinga', 'caida_objetos', 3],
  ['estrobo', 'caida_objetos', 2],
  ['rodapié', 'caida_objetos', 2],
  ['herramienta suelta', 'caida_objetos', 3],
  ['material en altura', 'caida_objetos', 3],
  // ── Construcción ─────────────────────────────────────────────────────────
  ['encofrado', 'condicion_insegura', 5],
  ['desencofrado', 'caida_objetos', 3],
  ['vaciado', null, 4],
  ['losa', null, 4],
  ['viga', null, 3],
  ['columna', null, 3],
  ['fierrero', null, 3],
  ['varilla', 'condicion_insegura', 3],
  ['puntal', 'condicion_insegura', 3],
  ['mezcladora', null, 3],
  ['trompo', null, 3],
  ['montacargas', null, 2],
  ['excavación', 'derrumbe', 4],
  ['baranda', 'condicion_insegura', 5],
  ['escalera', 'condicion_insegura', 4],
  ['abertura en losa', 'condicion_insegura', 3],
  ['piso resbaloso', 'condicion_insegura', 5],
  ['agua empozada', 'condicion_insegura', 3],
  ['soldadura', 'incendio', 4],
  ['amoladora', 'acto_inseguro', 3],
  // ── Derrames ─────────────────────────────────────────────────────────────
  ['petróleo', 'derrame', 6],
  ['diésel', 'derrame', 5],
  ['aceite hidráulico', 'derrame', 5],
  ['manguera reventada', 'derrame', 4],
  ['lodo', 'derrame', 3],
  ['relave', 'derrame', 3],
  ['ácido', 'derrame', 2],
  ['cianuro', 'derrame', 2],
  ['kit antiderrame', 'derrame', 3],
  // ── Eléctrico ────────────────────────────────────────────────────────────
  ['tablero eléctrico', 'electrico', 5],
  ['cable pelado', 'electrico', 6],
  ['extensión', 'electrico', 3],
  ['subestación', 'electrico', 2],
  ['bloqueo y etiquetado', 'electrico', 3],
  ['candado de bloqueo', 'electrico', 2],
  ['cortocircuito', 'electrico', 3],
  ['chispa', 'electrico', 4],
  // ── Gases y atmósfera ────────────────────────────────────────────────────
  ['gaseado', 'gas', 5],
  ['humos de voladura', 'gas', 4],
  ['monóxido', 'gas', 4],
  ['falta de oxígeno', 'gas', 3],
  ['detector de gases', 'gas', 3],
  ['anhídrido sulfuroso', 'gas', 2],
  ['olor a azufre', 'gas', 2],
  // ── Incendio ─────────────────────────────────────────────────────────────
  ['amago de incendio', 'incendio', 3],
  ['humo', 'incendio', 4],
  ['extintor', 'incendio', 4],
  ['cortocircuito con fuego', 'incendio', 2],
  // ── EPP ──────────────────────────────────────────────────────────────────
  ['casco', 'epp_faltante', 6],
  ['arnés', 'epp_faltante', 6],
  ['línea de vida', 'epp_faltante', 4],
  ['respirador', 'epp_faltante', 4],
  ['tapones', 'epp_faltante', 3],
  ['orejeras', 'epp_faltante', 2],
  ['lentes de seguridad', 'epp_faltante', 3],
  ['botas punta de acero', 'epp_faltante', 2],
  ['lámpara minera', 'epp_faltante', 3],
  ['autorrescatador', 'epp_faltante', 3],
  ['chaleco reflectivo', 'epp_faltante', 3],
  ['careta de soldar', 'epp_faltante', 2],
  // ── Actos inseguros y personas ───────────────────────────────────────────
  ['sin bloqueo', 'acto_inseguro', 3],
  ['sin permiso de trabajo', 'acto_inseguro', 3],
  ['debajo de carga', 'acto_inseguro', 3],
  ['exceso de velocidad', 'acto_inseguro', 4],
  ['atajo', 'acto_inseguro', 2],
  ['atrapado', 'persona_herida', 3],
  ['accidentado', 'persona_herida', 3],
  ['golpeado', 'persona_herida', 3],
  ['desmayado', 'persona_herida', 2],
  ['atropello', 'persona_herida', 2],
  // ── Documentos y gestión ─────────────────────────────────────────────────
  ['IPERC', null, 4],
  ['PETS', null, 3],
  ['PETAR', null, 3],
  ['ATS', null, 3],
  ['check list', null, 4],
  ['capataz', null, 5],
  ['jefe de guardia', null, 4],
  ['contrata', null, 3],
];

/** Minúsculas y sin tildes (la misma forma que usa el clasificador por reglas). */
export function normalizeTerm(termino: string): string {
  return termino.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
}

const seedVocab: SeedModule = async ({ prisma, log }) => {
  const area = await prisma.area.findUniqueOrThrow({ where: { nombre: SEED_AREA } });
  for (const [termino, tipo, frecuencia] of SEED_VOCAB) {
    const normalizado = tipo ?? normalizeTerm(termino);
    await prisma.vocabTerm.upsert({
      where: { areaId_termino: { areaId: area.id, termino } },
      update: { normalizado },
      create: { areaId: area.id, termino, normalizado, frecuencia },
    });
  }
  const conTipo = SEED_VOCAB.filter(([, tipo]) => tipo !== null).length;
  log(`vocabulario: ${SEED_VOCAB.length} términos del área (${conTipo} con tipo de riesgo)`);
};

export default demoModule(seedVocab);
