import { describe, expect, it } from 'vitest';
import { normalizeTranscript, parseCommand } from '../CommandParser';
import type { Intent } from '../CommandParser';

describe('normalizeTranscript', () => {
  it.each([
    ['¡Eh… Sí, envíalo, por favor!', 'si envialo'],
    ['  CANCELAR  ', 'cancelar'],
    ['Este, mmm, ¿qué pasó con mi reporte?', 'que paso con mi reporte'],
    ['Oye Safe, más detalles', 'mas detalles'],
    ['Corrección: la ZONA es cuatro.', 'correccion la zona es cuatro'],
  ])('%j → %j', (raw, expected) => {
    expect(normalizeTranscript(raw)).toBe(expected);
  });
});

describe('parseCommand: intención', () => {
  it.each<[string, Intent]>([
    // Emergencia: solo la palabra completa (guía de voz §8)
    ['emergencia', 'emergencia'],
    ['¡EMERGENCIA!', 'emergencia'],
    ['auxilio', 'emergencia'],
    ['Emergencia, se cayó un compañero en la zona 3', 'emergencia'],
    ['eh... auxilio, auxilio', 'emergencia'],
    // Confirmar y sinónimos
    ['sí', 'confirmar'],
    ['Sí, envíalo', 'confirmar'],
    ['envía', 'confirmar'],
    ['confirmo', 'confirmar'],
    ['dale', 'confirmar'],
    ['ok, dale', 'confirmar'],
    ['correcto, envíalo', 'confirmar'],
    ['mándalo ya', 'confirmar'],
    ['sí, por favor', 'confirmar'],
    // Negar y cancelar
    ['no', 'negar'],
    ['no, no lo envíes todavía', 'negar'],
    ['cancelar', 'cancelar'],
    ['Cancela el reporte', 'cancelar'],
    ['mejor olvídalo', 'cancelar'],
    ['descarta este reporte', 'cancelar'],
    // Ayuda, más detalles, estado
    ['ayuda', 'ayuda'],
    ['¿qué puedo decir?', 'ayuda'],
    ['¿Qué más puedo hacer?', 'ayuda'],
    ['más detalles', 'mas_detalles'],
    ['dame más información', 'mas_detalles'],
    ['¿Qué pasó con mi reporte?', 'estado_reporte'],
    ['¿cómo va mi reporte?', 'estado_reporte'],
    ['ya llegó mi reporte', 'estado_reporte'],
    // Velocidad del TTS
    ['habla más lento', 'habla_mas_lento'],
    ['más despacio, por favor', 'habla_mas_lento'],
    ['habla más rápido', 'habla_mas_rapido'],
    ['más rápido', 'habla_mas_rapido'],
    // Texto libre (va al triage con LLM)
    ['reporto derrame de aceite en zona 3 cerca del chute', 'texto_libre'],
  ])('%j → %s', (raw, intent) => {
    expect(parseCommand(raw).intencion).toBe(intent);
  });
});

describe('parseCommand: falsos positivos', () => {
  it.each<[string, Intent]>([
    // "emergente" y "emergencias" no son la palabra "emergencia"
    ['hay una situación emergente en el nivel 2', 'texto_libre'],
    ['el plan de emergencias está desactualizado', 'texto_libre'],
    // Negación explícita: no se dispara una alerta sin confirmación
    ['reporto derrame menor, no es emergencia', 'texto_libre'],
    ['sin emergencia, solo falta señalización', 'texto_libre'],
    // Palabras de comando dentro de una descripción libre
    ['el operador le dale al cargador sin mirar', 'texto_libre'],
    ['se cancela el turno por lluvia y queda el andamio suelto', 'texto_libre'],
    ['sí hay un cable pelado junto al tablero', 'texto_libre'],
    ['necesito reportar que no hay barandas', 'texto_libre'],
    ['la ayuda de la grúa está mal estacionada en zona 4', 'texto_libre'],
    ['cambio de guardia sin charla de seguridad', 'texto_libre'],
  ])('%j → %s', (raw, intent) => {
    expect(parseCommand(raw).intencion).toBe(intent);
  });

  it('texto_libre conserva la transcripción original', () => {
    expect(parseCommand('  Derrame en zona 3  ')).toEqual({
      intencion: 'texto_libre',
      texto: 'Derrame en zona 3',
    });
  });

  it('texto vacío es texto_libre vacío', () => {
    expect(parseCommand('  eh  ')).toEqual({ intencion: 'texto_libre', texto: 'eh' });
  });
});

describe('parseCommand: "sí" aislado y confianza del ASR', () => {
  it('un "sí" aislado con confianza baja pide repetir', () => {
    expect(parseCommand('sí', { confianza: 0.4 })).toEqual({
      intencion: 'repetir',
      motivo: 'confianza_baja',
    });
  });

  it('un "sí" aislado con confianza alta confirma', () => {
    expect(parseCommand('sí', { confianza: 0.92 }).intencion).toBe('confirmar');
  });

  it('un "sí" sin confianza reportada confirma', () => {
    expect(parseCommand('sí', { confianza: null }).intencion).toBe('confirmar');
  });

  it('"sí, envíalo" confirma aunque la confianza sea baja (frase más larga y distinguible)', () => {
    expect(parseCommand('sí, envíalo', { confianza: 0.4 }).intencion).toBe('confirmar');
  });

  it('la emergencia no depende de la confianza', () => {
    expect(parseCommand('emergencia', { confianza: 0.2 }).intencion).toBe('emergencia');
  });
});

describe('parseCommand: corregir con campo y valor', () => {
  it.each([
    ['corregir, la zona es 4', { campo: 'zona', valor: '4' }],
    ['Corregir: la zona es cuatro', { campo: 'zona', valor: '4' }],
    ['corrige zona 5', { campo: 'zona', valor: '5' }],
    ['cambia la severidad a alta', { campo: 'severidad', valor: 'alta' }],
    ['corregir, el tipo es derrame', { campo: 'tipo', valor: 'derrame' }],
    ['corregir la ubicación es el chute', { campo: 'ubicacion', valor: 'chute' }],
    ['corregir, son tres personas', { campo: 'personasAfectadas', valor: '3' }],
    ['corregir', { campo: null, valor: null }],
  ])('%j → %o', (raw, expected) => {
    expect(parseCommand(raw)).toEqual({ intencion: 'corregir', ...expected });
  });
});

describe('parseCommand: sin red', () => {
  it('funciona con navigator.onLine = false (no usa fetch)', () => {
    const original = Object.getOwnPropertyDescriptor(Navigator.prototype, 'onLine');
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false });
    const fetchSpy = globalThis.fetch;
    globalThis.fetch = (() => {
      throw new Error('no debe usar la red');
    }) as typeof fetch;
    try {
      expect(parseCommand('emergencia').intencion).toBe('emergencia');
      expect(parseCommand('corregir, la zona es 4')).toEqual({
        intencion: 'corregir',
        campo: 'zona',
        valor: '4',
      });
    } finally {
      globalThis.fetch = fetchSpy;
      delete (navigator as unknown as Record<string, unknown>).onLine;
      if (original) Object.defineProperty(Navigator.prototype, 'onLine', original);
    }
  });
});

describe('confirmaciones dichas con naturalidad', () => {
  it.each([
    'envíalo por favor',
    'envíalo sí',
    'sí, envíalo porfavor',
    'lo confirmo sí',
    'sí lo confirmo',
    'sí, puedes enviar ya',
    'confírmalo',
    'sí envía el reporte por favor',
  ])('"%s" confirma', (frase) => {
    expect(parseCommand(frase).intencion).toBe('confirmar');
  });

  it.each([
    'no lo envíes',
    'no, no lo confirmo',
    'sí hay un derrame en la zona 1',
    'dale la vuelta al cable pelado',
    'lo envío',
  ])('"%s" no confirma', (frase) => {
    expect(parseCommand(frase).intencion).not.toBe('confirmar');
  });
});
