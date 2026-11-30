import { describe, expect, it } from 'vitest';
import * as offlineCopy from '../../core/offline/copy';
import { NO_SPEECH_MESSAGE, TOO_SHORT_MESSAGE } from '../../core/voice';
import * as emergencyCopy from '../../features/operario/emergencyCopy';
import * as reportCopy from '../../features/operario/reportCopy';
import { auditPhrase, collectStrings, countWords, splitSentences } from './audit';
import * as backchannel from './backchannel';
import * as catalog from './catalog';
import { PHRASE_CATALOG, fillTemplate, pickPhrase } from './catalog';
import * as help from './help';
import { HELP_CONTEXTS, helpSpeech } from './help';
import * as recognition from './recognition';

/**
 * Auditoría de *microcopy* (RNF-10, guía de voz §3.3): recorre todas las frases del asistente y
 * los textos de la interfaz del operario y falla ante palabras prohibidas, frases enteras en
 * MAYÚSCULAS u oraciones de más de 12 palabras.
 */

/** Valores que no son frases (códigos, íconos, claves). */
const NOT_PHRASES = [/CODE$/, /\.icon$/, /^HELP_CONTEXTS/, /^RECOGNIZABLE_STATES/, /\.tipo$/];

function phrasesOf(name: string, module: Record<string, unknown>): Array<[string, string]> {
  return collectStrings(module)
    .filter(([path]) => !NOT_PHRASES.some((p) => p.test(path)))
    .map(([path, text]) => [`${name}.${path}`, text]);
}

/** Frases que salen de funciones, con datos de ejemplo. */
function generated(): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  const add = (name: string, text: string | null) => {
    if (text) out.push([name, text]);
  };
  for (const ctx of HELP_CONTEXTS) add(`helpSpeech(${ctx})`, helpSpeech(ctx));
  for (const n of [0, 1, 4]) {
    add(`streakLabel(${n})`, recognition.streakLabel(n));
    add(`emotionsCountLabel(${n})`, recognition.emotionsCountLabel(n));
    add(`supervisorRecognitionsLabel(${n})`, recognition.supervisorRecognitionsLabel(n));
    add(`syncedMessage(${n})`, offlineCopy.syncedMessage(n));
    add(`pendingCountLabel(${n})`, offlineCopy.pendingCountLabel(n));
  }
  add('learnedDeleteLabel', recognition.learnedDeleteLabel('shotcrete'));
  add('learnedDeletedMessage', recognition.learnedDeletedMessage('shotcrete'));
  add('proposeCurrentZone', reportCopy.proposeCurrentZone('3'));
  add('zoneChangedMessage', reportCopy.zoneChangedMessage('4'));
  add('discardUndoLabel', reportCopy.discardUndoLabel(10));
  add('autoSendCountdown', reportCopy.autoSendCountdown(3));
  add('emergencyAckMessage', emergencyCopy.emergencyAckMessage('Rosa Huamán'));
  add('emergencyAckMessage(null)', emergencyCopy.emergencyAckMessage(null));
  for (const estado of ['ENVIADO', 'RECIBIDO', 'EN_ATENCION', 'CERRADO', 'ANULADO'] as const) {
    add(`ackMessage(${estado})`, emergencyCopy.ackMessage(estado, 'caida_objetos', 'Rosa Huamán'));
    add(
      `statusMessage(${estado})`,
      emergencyCopy.statusMessage(estado, 'caida_objetos', 'Rosa Huamán'),
    );
  }
  return out;
}

const ALL: Array<[string, string]> = [
  ...phrasesOf('backchannel', backchannel),
  ...phrasesOf('catalog', catalog),
  ...phrasesOf('help', help),
  ...phrasesOf('recognition', recognition),
  ...phrasesOf('reportCopy', reportCopy),
  ...phrasesOf('emergencyCopy', emergencyCopy),
  ...phrasesOf('offlineCopy', offlineCopy),
  ['voice.TOO_SHORT_MESSAGE', TOO_SHORT_MESSAGE],
  ['voice.NO_SPEECH_MESSAGE', NO_SPEECH_MESSAGE],
  ...generated(),
];

describe('auditoría de microcopy (RNF-10)', () => {
  it('recorre una cantidad razonable de frases', () => {
    expect(ALL.length).toBeGreaterThan(120);
  });

  it('ninguna frase usa "error", "inválido" ni "fatal", ni va entera en MAYÚSCULAS, ni pasa de 12 palabras por oración', () => {
    const failures = ALL.flatMap(([where, text]) =>
      auditPhrase(text).map((issue) => `${where}: ${issue}`),
    );
    expect(failures).toEqual([]);
  });

  it('el auditor detecta cada regla (para que la prueba anterior no pase en vacío)', () => {
    expect(auditPhrase('Error: zona inválida')).toHaveLength(2);
    expect(auditPhrase('Fallo fatal del sistema')).toHaveLength(1);
    expect(auditPhrase('AYUDA EN CAMINO')).toEqual(['está entera en MAYÚSCULAS']);
    expect(auditPhrase('ENVIADO')).toEqual(['está entera en MAYÚSCULAS']);
    expect(
      auditPhrase(
        'Hoy hiciste muchos reportes y todos ellos ayudaron a cerrar varios riesgos del turno.',
      ),
    ).toHaveLength(1);
    // Permitidas: etiquetas de estado, siglas cortas y oraciones cortas encadenadas.
    for (const ok of ['PELIGRO', 'PRECAUCIÓN', 'CONTROLADO', 'EMERGENCIA', 'PIN', 'IA']) {
      expect(auditPhrase(ok)).toEqual([]);
    }
    expect(auditPhrase('Soy Safe, tu asistente de IA. Puedes decir: "ayuda".')).toEqual([]);
    expect(splitSentences('Uno dos. ¿Tres? "Cuatro". Cinco…')).toHaveLength(4);
    expect(countWords('Listo — zona 3, ¿lo envío?')).toBe(5);
  });

  it('cada intención de la guía de voz §7 tiene ≥ 3 variantes distintas', () => {
    const single = ['derivacionPregunta'];
    for (const [intent, variants] of Object.entries(PHRASE_CATALOG)) {
      if (single.includes(intent)) continue;
      expect(new Set(variants).size, intent).toBeGreaterThanOrEqual(3);
    }
  });

  it('pickPhrase no repite la anterior y solo usa plantillas con todos sus datos', () => {
    let previous = pickPhrase('reconocimientoSupervisor', { supervisor: 'Rosa' });
    for (let i = 0; i < 50; i++) {
      const next = pickPhrase('reconocimientoSupervisor', { supervisor: 'Rosa' });
      expect(next).not.toBe(previous);
      expect(next.startsWith('Rosa ')).toBe(true);
      previous = next;
    }
    // Sin supervisor conocido no se usa "Ya avisé a {supervisor}…".
    for (let i = 0; i < 20; i++) expect(pickPhrase('emergencia')).not.toContain('avisé a');
    expect(fillTemplate('Listo, le avisé a {supervisor}.', { supervisor: 'Rosa' })).toBe(
      'Listo, le avisé a Rosa.',
    );
  });

  it('la ayuda lee exactamente 3 ejemplos por pantalla', () => {
    for (const ctx of HELP_CONTEXTS) {
      expect(help.HELP_EXAMPLES[ctx]).toHaveLength(3);
      expect(helpSpeech(ctx).match(/"/g)).toHaveLength(6);
    }
    expect(helpSpeech('P02')).toBe(
      'Puedes decir: "reporto derrame en zona 3". O "emergencia". O "qué pasó con mi reporte".',
    );
  });
});
