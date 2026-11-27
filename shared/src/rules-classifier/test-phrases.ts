import type { RiskType, Severity } from '../domain/enums.js';

/**
 * Set de prueba del clasificador por reglas (BE4): 30 frases realistas de mina y obra, con y sin
 * zona, coloquiales y con errores típicos de transcripción. La etiqueta esperada sigue la regla de
 * severidad del CU-02 (rojo = riesgo inminente para la vida o emergencia; ámbar = puede causar lesión
 * en el turno; verde = condición menor u observación).
 */
export interface TestPhrase {
  texto: string;
  tipo: RiskType;
  severidad: Severity;
  /** Zona esperada (`null` si la frase no la menciona). */
  zona: string | null;
  /** `true` si es una frase de emergencia: la severidad roja nunca se puede perder. */
  emergencia?: boolean;
}

export const TEST_PHRASES: readonly TestPhrase[] = [
  // Derrame
  {
    texto: 'Reporto derrame de aceite en zona 3 cerca de la chancadora',
    tipo: 'derrame',
    severidad: 'ambar',
    zona: '3',
  },
  {
    texto: 'oe causa, hay aceite regado por toda la zona dos',
    tipo: 'derrame',
    severidad: 'ambar',
    zona: '2',
  },
  {
    texto: 'derame de combustible en el grifo de la zona 5',
    tipo: 'derrame',
    severidad: 'ambar',
    zona: '5',
  },
  // Incendio
  {
    texto: 'Emergencia, hay fuego en el taller de mantenimiento zona 2',
    tipo: 'incendio',
    severidad: 'rojo',
    zona: '2',
    emergencia: true,
  },
  {
    texto: 'está saliendo humo negro del motor del volquete en la 4',
    tipo: 'incendio',
    severidad: 'rojo',
    zona: '4',
  },
  {
    texto: 'insendio en el almacén, rápido manden a la brigada',
    tipo: 'incendio',
    severidad: 'rojo',
    zona: null,
    emergencia: true,
  },
  // Eléctrico
  {
    texto: 'hay un cable pelado colgando en la galería de la zona 7',
    tipo: 'electrico',
    severidad: 'ambar',
    zona: '7',
  },
  {
    texto: 'salen chispas del tablero eléctrico en obra, zona 1',
    tipo: 'electrico',
    severidad: 'ambar',
    zona: '1',
  },
  {
    texto: 'el enchufe de la mezcladora está quemado y hace corto circuito',
    tipo: 'electrico',
    severidad: 'ambar',
    zona: null,
  },
  { texto: 'ay un cable pelao en la sona 4', tipo: 'electrico', severidad: 'ambar', zona: '4' },
  // Derrumbe
  {
    texto: 'cayó un planchón en el tajeo de la zona 6, casi le cae a un compañero',
    tipo: 'derrumbe',
    severidad: 'rojo',
    zona: '6',
    emergencia: true,
  },
  {
    texto: 'hay roca suelta en el techo del crucero, puede caer planchon',
    tipo: 'derrumbe',
    severidad: 'rojo',
    zona: null,
  },
  {
    texto: 'se derrumbó el talud en la zona cuatro, ayuda ayuda',
    tipo: 'derrumbe',
    severidad: 'rojo',
    zona: '4',
    emergencia: true,
  },
  // Gas
  {
    texto: 'huele a gas en el nivel 2300 por la chimenea',
    tipo: 'gas',
    severidad: 'rojo',
    zona: null,
  },
  {
    texto: 'mi compañero está mareado, creo que hay monóxido en la labor',
    tipo: 'gas',
    severidad: 'rojo',
    zona: null,
  },
  {
    texto: 'olor a gas fuerte en la zona 8 por favor por favor vengan',
    tipo: 'gas',
    severidad: 'rojo',
    zona: '8',
  },
  // EPP faltante
  {
    texto: 'un trabajador está sin casco en el andamio de la zona 2',
    tipo: 'epp_faltante',
    severidad: 'ambar',
    zona: '2',
  },
  {
    texto: 'los de la cuadrilla no tienen arnés trabajando en altura',
    tipo: 'epp_faltante',
    severidad: 'ambar',
    zona: null,
  },
  {
    texto: 'falta lentes de seguridad para los soldadores en la zona 9',
    tipo: 'epp_faltante',
    severidad: 'ambar',
    zona: '9',
  },
  // Persona herida
  {
    texto: 'hay un compañero atrapado debajo del scoop, auxilio',
    tipo: 'persona_herida',
    severidad: 'rojo',
    zona: null,
    emergencia: true,
  },
  {
    texto: 'un herido en la zona 3, está sangrando de la cabeza',
    tipo: 'persona_herida',
    severidad: 'rojo',
    zona: '3',
    emergencia: true,
  },
  {
    texto: 'se desmayó un trabajador en la rampa, no responde',
    tipo: 'persona_herida',
    severidad: 'rojo',
    zona: null,
    emergencia: true,
  },
  {
    texto: 'un operario se cortó la mano, es un corte leve',
    tipo: 'persona_herida',
    severidad: 'ambar',
    zona: null,
  },
  // Caída de objetos
  {
    texto: 'se cayó una herramienta desde el andamio y casi golpea a alguien',
    tipo: 'caida_objetos',
    severidad: 'ambar',
    zona: null,
  },
  // Condición insegura
  {
    texto: 'falta baranda en el borde de la excavación zona 10',
    tipo: 'condicion_insegura',
    severidad: 'ambar',
    zona: '10',
  },
  {
    texto: 'el piso está resbaloso en la entrada del comedor, una observación nomás',
    tipo: 'condicion_insegura',
    severidad: 'verde',
    zona: null,
  },
  {
    texto: 'la escalera del buzón está floja, en la 5',
    tipo: 'condicion_insegura',
    severidad: 'ambar',
    zona: '5',
  },
  // Acto inseguro
  {
    texto: 'un volquete está manejando a exceso de velocidad en la rampa',
    tipo: 'acto_inseguro',
    severidad: 'ambar',
    zona: null,
  },
  {
    texto: 'vi a un maestro fumando cerca del almacén de combustible',
    tipo: 'acto_inseguro',
    severidad: 'ambar',
    zona: null,
  },
  // Sin tipo reconocible
  {
    texto: 'este... pues hay algo raro en la zona 3, no sé',
    tipo: 'otro',
    severidad: 'ambar',
    zona: '3',
  },
];
