/**
 * Catálogo semilla de protocolos (BE5, RF-07, HU-05). Es la fuente del RAG ligero (arquitectura
 * D13): el triage recupera de aquí el protocolo del tipo de riesgo y lo cita por su código.
 *
 * Contenido genérico de seguridad industrial, redactado para el proyecto (no corresponde a ninguna
 * empresa real). Reglas de redacción (guía de voz §3.3): pasos inmediatos de ≤ 12 palabras, en tono
 * calmado e imperativo amable, con tuteo. El `detalle` guarda los pasos restantes (revelación
 * progresiva, "más detalles") y termina con la línea `Palabras clave:` que usa la recuperación.
 *
 * Idempotente: `upsert` por `codigo`. Correrlo de nuevo actualiza el texto sin duplicar filas.
 */
import type { RiskType } from '@safemine/shared';
import type { SeedModule } from './types';

export interface SeedProtocol {
  codigo: string;
  tipo: RiskType;
  titulo: string;
  /** 1–3 pasos que se leen de inmediato por TTS. */
  pasosInmediatos: string[];
  /** Pasos restantes, uno por elemento. */
  pasosRestantes: string[];
  palabrasClave: string[];
}

export const SEED_PROTOCOLS: readonly SeedProtocol[] = [
  // ── Derrame ────────────────────────────────────────────────────────────────
  {
    codigo: 'P-DER-01',
    tipo: 'derrame',
    titulo: 'Derrame de combustible o aceite',
    pasosInmediatos: [
      'Aléjate del derrame y evita pisarlo.',
      'Apaga los equipos cercanos si es seguro hacerlo.',
      'Señaliza el área con conos o cinta.',
    ],
    pasosRestantes: [
      'No uses agua para limpiar el derrame.',
      'Rodea el derrame con material absorbente del kit, de afuera hacia adentro.',
      'Evita que llegue a canaletas, drenajes o cursos de agua.',
      'Espera al supervisor para la disposición del residuo.',
    ],
    palabrasClave: [
      'combustible',
      'petróleo',
      'diésel',
      'gasolina',
      'aceite',
      'grasa',
      'hidrocarburo',
      'lubricante',
      'kit antiderrames',
    ],
  },
  {
    codigo: 'P-DER-02',
    tipo: 'derrame',
    titulo: 'Derrame de sustancia química',
    pasosInmediatos: [
      'Aléjate y no toques ni huelas la sustancia.',
      'Avisa a tus compañeros y señaliza la zona.',
      'Ubícate contra el viento, lejos de los vapores.',
    ],
    pasosRestantes: [
      'Identifica el envase o la etiqueta solo si puedes verla de lejos.',
      'No intentes neutralizar la sustancia sin la hoja de seguridad.',
      'Si te salpicó, lávate con abundante agua en la ducha de emergencia.',
      'Espera a la brigada con el equipo de protección adecuado.',
    ],
    palabrasClave: [
      'químico',
      'química',
      'ácido',
      'cianuro',
      'reactivo',
      'soda',
      'corrosivo',
      'solvente',
      'vapor',
      'olor fuerte',
      'hoja de seguridad',
    ],
  },
  {
    codigo: 'P-DER-03',
    tipo: 'derrame',
    titulo: 'Fuga de agua o lodo',
    pasosInmediatos: [
      'Aléjate del charco y de los bordes mojados.',
      'Señaliza el piso resbaloso.',
      'Cierra la válvula solo si estás autorizado.',
    ],
    pasosRestantes: [
      'Verifica que el agua no llegue a cables o tableros eléctricos.',
      'Desvía el flujo con sacos o bermas si es seguro.',
      'Informa la ubicación de la tubería o manguera dañada.',
    ],
    palabrasClave: [
      'agua',
      'lodo',
      'relave',
      'tubería',
      'manguera',
      'fuga',
      'charco',
      'resbaloso',
      'inundación',
      'válvula',
    ],
  },

  // ── Caída de objetos ───────────────────────────────────────────────────────
  {
    codigo: 'P-CAI-01',
    tipo: 'caida_objetos',
    titulo: 'Carga suspendida o izaje inseguro',
    pasosInmediatos: [
      'Sal de la zona debajo de la carga.',
      'Avisa al operador de la grúa.',
      'Acordona el radio de posible caída.',
    ],
    pasosRestantes: [
      'Nunca pases por debajo de una carga suspendida.',
      'Pide revisar eslingas, ganchos y seguros antes de continuar.',
      'Reanuda solo cuando el rigger confirme que es seguro.',
    ],
    palabrasClave: [
      'grúa',
      'izaje',
      'carga suspendida',
      'eslinga',
      'puente grúa',
      'gancho',
      'tecle',
      'rigger',
      'colgando',
    ],
  },
  {
    codigo: 'P-CAI-02',
    tipo: 'caida_objetos',
    titulo: 'Material o herramienta suelta en altura',
    pasosInmediatos: [
      'Aléjate de la vertical del material suelto.',
      'Avisa a quienes trabajan arriba.',
      'Señaliza la zona de posible caída.',
    ],
    pasosRestantes: [
      'Pide amarrar las herramientas con cordón de seguridad.',
      'Verifica que las plataformas tengan rodapié.',
      'No retomes el paso hasta que retiren el material suelto.',
    ],
    palabrasClave: [
      'andamio',
      'altura',
      'herramienta',
      'plataforma',
      'techo',
      'viga',
      'material suelto',
      'piso superior',
      'rodapié',
      'se cayó',
    ],
  },
  {
    codigo: 'P-CAI-03',
    tipo: 'caida_objetos',
    titulo: 'Material apilado inestable',
    pasosInmediatos: [
      'No retires piezas de la pila inestable.',
      'Aléjate y avisa al almacén o al supervisor.',
      'Señaliza el pasillo cercano.',
    ],
    pasosRestantes: [
      'Pide reacomodar la pila con equipo adecuado.',
      'Verifica que los estantes estén anclados y sin sobrecarga.',
      'Respeta la altura máxima de apilamiento indicada.',
    ],
    palabrasClave: [
      'estante',
      'rack',
      'pila',
      'apilado',
      'almacén',
      'sacos',
      'tubos',
      'bobinas',
      'pallet',
    ],
  },

  // ── Derrumbe ───────────────────────────────────────────────────────────────
  {
    codigo: 'P-DRR-01',
    tipo: 'derrumbe',
    titulo: 'Desprendimiento de rocas en labor subterránea',
    pasosInmediatos: [
      'Retírate a una zona sostenida y segura.',
      'Avisa a todos que no ingresen a la labor.',
      'No intentes desatar la roca tú solo.',
    ],
    pasosRestantes: [
      'Señaliza el acceso a la labor con cinta o letrero.',
      'Espera la evaluación geomecánica antes de reingresar.',
      'Pide reforzar el sostenimiento con pernos o malla si corresponde.',
    ],
    palabrasClave: [
      'roca',
      'piedra',
      'techo',
      'galería',
      'socavón',
      'labor',
      'desatado',
      'sostenimiento',
      'perno',
      'malla',
      'planchón',
      'subterránea',
    ],
  },
  {
    codigo: 'P-DRR-02',
    tipo: 'derrumbe',
    titulo: 'Inestabilidad de talud o banco',
    pasosInmediatos: [
      'Aléjate del pie y de la cresta del talud.',
      'Detén el tránsito de equipos cercanos.',
      'Avisa al supervisor desde un lugar seguro.',
    ],
    pasosRestantes: [
      'Marca las grietas visibles sin acercarte al borde.',
      'Bloquea la vía con conos o una berma.',
      'Espera la inspección de geotecnia antes de reanudar.',
    ],
    palabrasClave: [
      'talud',
      'tajo',
      'banco',
      'berma',
      'deslizamiento',
      'grieta',
      'cresta',
      'tajo abierto',
      'pared',
    ],
  },
  {
    codigo: 'P-DRR-03',
    tipo: 'derrumbe',
    titulo: 'Colapso de zanja o excavación',
    pasosInmediatos: [
      'Sal de la zanja por la escalera más cercana.',
      'No entres a rescatar sin apoyo de la brigada.',
      'Señaliza el borde de la excavación.',
    ],
    pasosRestantes: [
      'Mantén materiales y equipos lejos del borde.',
      'Pide entibado o talud adecuado antes de volver a entrar.',
      'Verifica que no haya personas atrapadas y avisa de inmediato.',
    ],
    palabrasClave: [
      'zanja',
      'excavación',
      'entibado',
      'cimentación',
      'colapso',
      'tierra',
      'hoyo',
      'derrumbó',
    ],
  },

  // ── Incendio ───────────────────────────────────────────────────────────────
  {
    codigo: 'P-INC-01',
    tipo: 'incendio',
    titulo: 'Amago de incendio',
    pasosInmediatos: [
      'Da la alarma y avisa a tus compañeros.',
      'Usa el extintor solo si el fuego es pequeño.',
      'Mantén siempre una salida a tu espalda.',
    ],
    pasosRestantes: [
      'Apunta el extintor a la base de la llama.',
      'Si el fuego crece, evacúa por la ruta señalizada.',
      'Dirígete al punto de reunión y espera a la brigada.',
    ],
    palabrasClave: [
      'fuego',
      'llama',
      'amago',
      'extintor',
      'chispa',
      'quemando',
      'humo',
      'incendio',
    ],
  },
  {
    codigo: 'P-INC-02',
    tipo: 'incendio',
    titulo: 'Incendio en equipo o vehículo',
    pasosInmediatos: [
      'Detén el equipo y sal de la cabina.',
      'Aléjate al menos treinta metros.',
      'Activa el sistema de supresión si es seguro.',
    ],
    pasosRestantes: [
      'Avisa por radio la ubicación y el número del equipo.',
      'No regreses al equipo por objetos personales.',
      'Mantén a otros vehículos lejos hasta que llegue la brigada.',
    ],
    palabrasClave: [
      'camión',
      'volquete',
      'cargador',
      'motor',
      'neumático',
      'llanta',
      'vehículo',
      'cabina',
      'sistema de supresión',
      'camioneta',
    ],
  },

  // ── Eléctrico ──────────────────────────────────────────────────────────────
  {
    codigo: 'P-ELE-01',
    tipo: 'electrico',
    titulo: 'Cable expuesto o dañado',
    pasosInmediatos: [
      'No toques el cable ni lo que esté cerca.',
      'Aléjate al menos tres metros.',
      'Señaliza el área y avisa al electricista.',
    ],
    pasosRestantes: [
      'Considera energizado todo cable hasta que se demuestre lo contrario.',
      'Evita pisar charcos o superficies metálicas cercanas.',
      'Espera el bloqueo y la reparación antes de reanudar.',
    ],
    palabrasClave: [
      'cable',
      'pelado',
      'expuesto',
      'empalme',
      'extensión',
      'conductor',
      'chispea',
      'corriente',
    ],
  },
  {
    codigo: 'P-ELE-02',
    tipo: 'electrico',
    titulo: 'Tablero o equipo energizado sin protección',
    pasosInmediatos: [
      'No abras ni manipules el tablero.',
      'Mantén a las personas alejadas.',
      'Pide el bloqueo y etiquetado al electricista.',
    ],
    pasosRestantes: [
      'Verifica que la puerta del tablero quede cerrada y señalizada.',
      'No retires candados ni tarjetas de bloqueo ajenos.',
      'Reanuda solo con autorización del área eléctrica.',
    ],
    palabrasClave: [
      'tablero',
      'interruptor',
      'caja eléctrica',
      'bloqueo',
      'etiquetado',
      'energizado',
      'transformador',
      'subestación',
      'puerta abierta',
    ],
  },
  {
    codigo: 'P-ELE-03',
    tipo: 'electrico',
    titulo: 'Equipo en contacto con línea aérea',
    pasosInmediatos: [
      'Si estás dentro del equipo, quédate ahí.',
      'Pide que nadie se acerque ni toque el equipo.',
      'Avisa para cortar la energía de la línea.',
    ],
    pasosRestantes: [
      'Si debes salir por fuego, salta con los pies juntos.',
      'Aléjate dando pasos cortos, sin separar los pies.',
      'Respeta la distancia mínima a líneas eléctricas en adelante.',
    ],
    palabrasClave: [
      'línea aérea',
      'poste',
      'alta tensión',
      'tendido',
      'pluma',
      'contacto',
      'cables arriba',
    ],
  },

  // ── Gas ────────────────────────────────────────────────────────────────────
  {
    codigo: 'P-GAS-01',
    tipo: 'gas',
    titulo: 'Olor o fuga de gas',
    pasosInmediatos: [
      'Aléjate caminando contra el viento.',
      'No enciendas nada ni uses equipos que chispeen.',
      'Avisa para cerrar la válvula de suministro.',
    ],
    pasosRestantes: [
      'Ventila el ambiente solo si puedes hacerlo sin riesgo.',
      'No reingreses hasta que el detector marque niveles normales.',
      'Informa el cilindro o la línea con fuga.',
    ],
    palabrasClave: [
      'olor',
      'fuga',
      'balón',
      'cilindro',
      'glp',
      'propano',
      'acetileno',
      'válvula',
      'silbido',
    ],
  },
  {
    codigo: 'P-GAS-02',
    tipo: 'gas',
    titulo: 'Atmósfera peligrosa o falta de ventilación',
    pasosInmediatos: [
      'Sal de la labor hacia aire fresco.',
      'No ingreses sin medir los gases.',
      'Avisa para revisar la ventilación.',
    ],
    pasosRestantes: [
      'Si alguien se desmaya, no entres sin equipo de respiración.',
      'Espera el tiempo de ventilación después de una voladura.',
      'Reingresa solo con el detector de gases encendido.',
    ],
    palabrasClave: [
      'monóxido',
      'ventilación',
      'mareo',
      'espacio confinado',
      'oxígeno',
      'detector',
      'alarma de gas',
      'voladura',
      'humos',
      'gases',
      'ventilador',
    ],
  },

  // ── Acto inseguro ──────────────────────────────────────────────────────────
  {
    codigo: 'P-ACT-01',
    tipo: 'acto_inseguro',
    titulo: 'Persona realizando una tarea insegura',
    pasosInmediatos: [
      'Pide con calma que detenga la tarea.',
      'Explícale el riesgo sin culpar a nadie.',
      'Avisa al supervisor si la tarea continúa.',
    ],
    pasosRestantes: [
      'Ofrece ayuda para hacerlo de forma segura.',
      'Reporta el hecho para aprender, no para sancionar.',
      'Recuerda que todos pueden detener un trabajo inseguro.',
    ],
    palabrasClave: [
      'sin permiso',
      'atajo',
      'corriendo',
      'distraído',
      'celular',
      'bajo la carga',
      'zona restringida',
      'jugando',
      'saltó',
    ],
  },
  {
    codigo: 'P-ACT-02',
    tipo: 'acto_inseguro',
    titulo: 'Conducción u operación insegura de equipo',
    pasosInmediatos: [
      'Mantente lejos de la ruta del equipo.',
      'Haz contacto visual antes de acercarte.',
      'Avisa al supervisor con el número del equipo.',
    ],
    pasosRestantes: [
      'No intentes detener el equipo poniéndote en su camino.',
      'Indica la hora y la vía donde ocurrió.',
      'Respeta siempre las bermas y los límites de velocidad.',
    ],
    palabrasClave: [
      'velocidad',
      'manejando',
      'conductor',
      'operador',
      'sin licencia',
      'retroceso',
      'camioneta',
      'rápido',
      'adelantó',
    ],
  },
  {
    codigo: 'P-ACT-03',
    tipo: 'acto_inseguro',
    titulo: 'Máquina sin guarda o herramienta inadecuada',
    pasosInmediatos: [
      'Pide detener la máquina antes de acercarte.',
      'No uses la herramienta dañada o hechiza.',
      'Avisa para reponer la guarda.',
    ],
    pasosRestantes: [
      'Retira la herramienta de uso y etiquétala como dañada.',
      'Verifica el bloqueo de energía antes de cualquier ajuste.',
      'Usa solo herramientas aprobadas para la tarea.',
    ],
    palabrasClave: [
      'guarda',
      'hechiza',
      'esmeril',
      'amoladora',
      'máquina',
      'sin bloqueo',
      'herramienta dañada',
      'disco',
    ],
  },

  // ── Condición insegura ─────────────────────────────────────────────────────
  {
    codigo: 'P-CON-01',
    tipo: 'condicion_insegura',
    titulo: 'Obstáculo o desorden en la vía',
    pasosInmediatos: [
      'Señaliza el obstáculo para que todos lo vean.',
      'Usa una ruta alterna mientras se corrige.',
      'Retira el obstáculo solo si es liviano.',
    ],
    pasosRestantes: [
      'Informa la ubicación exacta del obstáculo.',
      'Pide orden y limpieza del área al responsable.',
    ],
    palabrasClave: [
      'obstáculo',
      'desorden',
      'tropiezo',
      'escombro',
      'basura',
      'vía bloqueada',
      'pasillo',
      'piso',
    ],
  },
  {
    codigo: 'P-CON-02',
    tipo: 'condicion_insegura',
    titulo: 'Borde o abertura sin baranda',
    pasosInmediatos: [
      'Aléjate del borde sin protección.',
      'Coloca una barrera o señal temporal.',
      'Avisa para instalar baranda o cubierta.',
    ],
    pasosRestantes: [
      'No te apoyes en barandas flojas o dañadas.',
      'Usa arnés anclado si debes trabajar cerca del borde.',
      'Verifica que las tapas de aberturas estén fijas.',
    ],
    palabrasClave: [
      'borde',
      'baranda',
      'abertura',
      'hueco',
      'agujero',
      'escalera',
      'desnivel',
      'tapa',
      'barandilla',
    ],
  },
  {
    codigo: 'P-CON-03',
    tipo: 'condicion_insegura',
    titulo: 'Iluminación deficiente',
    pasosInmediatos: [
      'Detén la tarea si no ves bien.',
      'Usa tu lámpara y avanza con cuidado.',
      'Avisa para reponer la iluminación.',
    ],
    pasosRestantes: [
      'Indica qué reflector o luminaria está fallando.',
      'Evita operar equipos en zonas sin luz suficiente.',
    ],
    palabrasClave: [
      'oscuro',
      'luz',
      'iluminación',
      'lámpara',
      'reflector',
      'foco',
      'luminaria',
      'poca visibilidad',
    ],
  },

  // ── EPP faltante ───────────────────────────────────────────────────────────
  {
    codigo: 'P-EPP-01',
    tipo: 'epp_faltante',
    titulo: 'Falta de equipo de protección básico',
    pasosInmediatos: [
      'Detén la tarea hasta tener tu EPP completo.',
      'Pide el equipo en almacén o al supervisor.',
      'No ingreses a la zona sin protección.',
    ],
    pasosRestantes: [
      'Revisa que el EPP esté en buen estado y sea de tu talla.',
      'Cambia el equipo dañado en lugar de repararlo tú.',
    ],
    palabrasClave: [
      'casco',
      'lentes',
      'gafas',
      'zapatos',
      'botas',
      'chaleco',
      'guantes',
      'epp',
      'protección',
      'barbiquejo',
    ],
  },
  {
    codigo: 'P-EPP-02',
    tipo: 'epp_faltante',
    titulo: 'Trabajo en altura sin arnés',
    pasosInmediatos: [
      'Baja con cuidado a un nivel seguro.',
      'No trabajes en altura sin arnés anclado.',
      'Revisa arnés y línea de vida antes de subir.',
    ],
    pasosRestantes: [
      'Ancla el arnés a un punto resistente, por encima de tu cabeza.',
      'Verifica que el permiso de trabajo en altura esté vigente.',
    ],
    palabrasClave: [
      'arnés',
      'línea de vida',
      'anclaje',
      'altura',
      'andamio',
      'colgado',
      'sin anclar',
    ],
  },
  {
    codigo: 'P-EPP-03',
    tipo: 'epp_faltante',
    titulo: 'Falta de protección respiratoria o auditiva',
    pasosInmediatos: [
      'Sal de la zona con polvo o ruido.',
      'Pide tu respirador o tapones en almacén.',
      'Revisa que el filtro esté vigente.',
    ],
    pasosRestantes: [
      'Ajusta el respirador y verifica que selle bien.',
      'Usa doble protección auditiva en zonas de ruido muy alto.',
    ],
    palabrasClave: [
      'respirador',
      'mascarilla',
      'filtro',
      'polvo',
      'sílice',
      'tapones',
      'orejeras',
      'ruido',
      'auditiva',
      'respiratoria',
    ],
  },

  // ── Persona herida ─────────────────────────────────────────────────────────
  {
    codigo: 'P-HER-01',
    tipo: 'persona_herida',
    titulo: 'Persona lesionada',
    pasosInmediatos: [
      'Asegura la zona antes de acercarte.',
      'No muevas al herido salvo peligro inmediato.',
      'Pide a la brigada con la ubicación exacta.',
    ],
    pasosRestantes: [
      'Habla con la persona y mantenla abrigada y tranquila.',
      'Si sangra, presiona la herida con un paño limpio.',
      'Quédate con la persona hasta que llegue la brigada.',
    ],
    palabrasClave: [
      'herido',
      'herida',
      'lesión',
      'sangre',
      'golpe',
      'fractura',
      'inconsciente',
      'desmayo',
      'se cayó',
      'accidentado',
    ],
  },
  {
    codigo: 'P-HER-02',
    tipo: 'persona_herida',
    titulo: 'Persona electrocutada o atrapada',
    pasosInmediatos: [
      'No toques a la persona si hay energía.',
      'Corta la energía o pide que la corten.',
      'Llama a la brigada y espera indicaciones.',
    ],
    pasosRestantes: [
      'No intentes liberar a una persona atrapada sin apoyo.',
      'Bloquea el equipo para que nadie lo active.',
      'Guía a la brigada hasta el lugar exacto.',
    ],
    palabrasClave: [
      'electrocutado',
      'descarga',
      'atrapado',
      'aplastado',
      'atrapamiento',
      'rescate',
      'prensado',
    ],
  },

  // ── Otro ───────────────────────────────────────────────────────────────────
  {
    codigo: 'P-OTR-01',
    tipo: 'otro',
    titulo: 'Riesgo no clasificado',
    pasosInmediatos: [
      'Mantén distancia de lo que te preocupa.',
      'Señaliza el lugar si puedes hacerlo seguro.',
      'Describe el riesgo al supervisor.',
    ],
    pasosRestantes: [
      'Toma una foto solo si no te expones.',
      'Espera la evaluación antes de continuar en esa zona.',
    ],
    palabrasClave: ['extraño', 'raro', 'animal', 'perro', 'abeja', 'desconocido'],
  },
];

/** `detalle` almacenado: pasos restantes numerados y la línea `Palabras clave:`. */
export function buildDetalle(p: SeedProtocol): string {
  const start = p.pasosInmediatos.length + 1;
  const pasos = p.pasosRestantes.map((paso, i) => `${start + i}. ${paso}`);
  return [...pasos, `Palabras clave: ${p.palabrasClave.join(', ')}.`].join('\n');
}

const seedProtocols: SeedModule = async ({ prisma, log }) => {
  for (const p of SEED_PROTOCOLS) {
    const data = {
      tipo: p.tipo,
      titulo: p.titulo,
      pasosInmediatos: p.pasosInmediatos,
      detalle: buildDetalle(p),
    };
    await prisma.protocol.upsert({
      where: { codigo: p.codigo },
      update: data,
      create: { codigo: p.codigo, ...data, activo: true },
    });
  }
  log(`protocolos: ${SEED_PROTOCOLS.length}`);
};

export default seedProtocols;
