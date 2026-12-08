# CC451 – Interacción Humano Computador
## Práctica Calificada 02 – Reporte de Avance del Proyecto

# SafeMine Hands-Free
### Reporte de riesgos en minería y construcción, manos libres y por voz

| Campo | Valor |
| :--- | :--- |
| Curso | CC451 Interacción Humano Computador |
| Docente | Ciro Núñez Iturri |
| Semestre | 2026-2 |
| Tema | 18 – SafeMine Hands-Free |
| Integrantes | _Integrante 1_, _Integrante 2_, _Integrante 3_ |
| Versión | 0.1 (avance PC2) |

> Documentos relacionados:
> - Propuesta e historias de usuario completas: [`../propuesta.md`](../propuesta.md)
> - Casos de uso (CU-01 a CU-13): [`../requerimentos/casos-de-uso.md`](../requerimentos/casos-de-uso.md)
> - Arquitectura (C4) y decisiones técnicas: [`../desing/arquitectura.md`](../desing/arquitectura.md)

---

## Índice

1. Descripción del problema y entorno del problema
2. Análisis de usuarios y stakeholders
3. Análisis PACT y establecimiento de requerimientos
4. Requerimientos funcionales y no funcionales (alcance)
5. Historias de usuario (resumen)
6. Matriz de trazabilidad
7. Análisis de sistemas similares
8. Criterios concretos de usabilidad y de experiencia de usuario
9. Tres alternativas de diseño y selección
10. Diseño óptimo de fidelidad media: diagrama de pantallas y simulación del flujo
11. Diagrama de Gantt
12. Referencias

---

## 1. Descripción del problema y entorno del problema

### 1.1 Problema

En minería y construcción, los operarios trabajan con **guantes, casco, lentes, protectores auditivos y ropa de alta visibilidad**, en lugares con ruido, polvo, poca luz o sol directo. En esas condiciones **no pueden usar con comodidad una pantalla táctil** ni escribir un formulario. El resultado es conocido en la industria:

- Los incidentes, actos y condiciones inseguras **se reportan tarde** (al final del turno, en papel) o **no se reportan**.
- Los reportes llegan **incompletos** (sin zona, sin severidad, sin descripción clara).
- El supervisor **se entera tarde** y no puede actuar a tiempo.
- Reportar se percibe como "delatar" o como trámite, y no como parte de una **cultura de seguridad**.

### 1.2 Framework para analizar el entorno del problema (Lección 2)

| Pregunta | Respuesta |
| :--- | :--- |
| ¿Hay problemas con los productos o la experiencia actuales? | Sí. Formularios en papel o apps de checklist con pantallas densas, botones pequeños y mucha escritura. |
| ¿Por qué hay problemas? | Están diseñados para oficina, no para el contexto físico (guantes, ruido, movilidad). Exigen recordar campos y códigos (recuerdo en vez de reconocimiento). |
| ¿Cómo las ideas de diseño los superan? | Se habla en lenguaje natural ("Reporto derrame de aceite en zona 3"), un LLM estructura el reporte y la pantalla solo muestra un semáforo gigante de alto contraste como confirmación. |
| ¿Cómo apoya, cambia o amplía la forma actual de trabajar? | Mantiene el flujo existente (operario → supervisor → acción correctiva), pero lo hace inmediato, completo y reconocido de forma positiva. |

### 1.3 Suposiciones y pretensiones (claims) a validar

| # | Suposición o *claim* | Tipo | Cómo se validará |
| :--- | :--- | :--- | :--- |
| S1 | Los operarios aceptarán hablarle al celular delante de sus compañeros. | Suposición | Entrevistas y prueba de campo simulada (Lección 7, principio de medición empírica). |
| S2 | El reconocimiento de voz funciona con ruido de maquinaria si se usa *push-to-talk* y vocabulario del área. | *Claim* | Prueba con audio de ruido grabado (≥ 85 dB) y medición de la tasa de error por palabra (WER). |
| S3 | La clasificación de severidad del LLM es suficientemente confiable si el supervisor la valida. | *Claim* | Comparar la severidad del LLM con la de un experto HSE sobre los 60 reportes simulados. |
| S4 | El reconocimiento positivo aumenta la frecuencia de reportes. | Suposición | Métrica de reportes por operario y por turno en el piloto simulado. |
| S5 | Los operarios llevan un smartphone en un bolsillo o arnés accesible. | Suposición razonable | Cuestionario demográfico (material de la etapa de evaluación). |

### 1.4 Modelo conceptual

- **Metáfora principal:** el **semáforo** de seguridad (verde = controlado, ámbar = precaución, rojo = peligro o emergencia), un código que el operario ya conoce por la señalización de obra y de mina.
- **Metáfora secundaria:** el **radio de mano** (walkie-talkie): se toca, se habla y se vuelve a tocar (*push-to-talk* alternado).
- **Conceptos (objetos) del modelo:** *Reporte* (tipo, zona, descripción, severidad, protocolo, estado), *Zona*, *Turno*, *Sala* (zona + turno), *Alerta*, *Acción correctiva*, *Reconocimiento*.
- **Operaciones:** reportar, confirmar, corregir, cancelar, escalar a emergencia, atender o confirmar (supervisor), cerrar y reconocer.
- **Relaciones:** una sala agrupa a los operarios y al supervisor de un turno; un reporte pertenece a una zona y genera 0..n acciones correctivas.
- **Tipos de interacción** (Lección 2): *conversar* (asistente de voz), *instruir* (comandos cortos: "confirmar", "cancelar", "emergencia") y *manipular* (un único botón gigante para hablar).

---

## 2. Análisis de usuarios y stakeholders

> **Nota metodológica (análisis no automatizado).** Este análisis fue elaborado manualmente por el equipo a partir de la revisión de la normativa peruana de seguridad (Ley 29783, D.S. 024-2016-EM para minería y D.S. 011-2019-TR para construcción), de la literatura del curso y de la discusión en grupo. Las personas descritas son **hipótesis de diseño** que se validarán con entrevistas usando los materiales de evaluación del curso (guía del moderador y cuestionario demográfico) en la siguiente fase.

### 2.1 Clasificación de stakeholders (Eason, 1987)

| Categoría | Stakeholder | Relación con el sistema | Interés principal | Influencia en el diseño |
| :--- | :--- | :--- | :--- | :--- |
| **Primario** | Operario de campo (minero, maestro de obra, operador de equipo pesado, electricista, soldador) | Usa la app varias veces por turno para reportar por voz | Reportar rápido sin quitarse los guantes, sin represalias y con respuesta | Define la interacción por voz, el botón gigante, el alto contraste y el lenguaje coloquial |
| **Primario** | Supervisor de turno / capataz | Recibe alertas, confirma y asigna acciones desde su celular en campo o desde el desktop en la caseta | Enterarse a tiempo, priorizar y no saturarse de alertas | Define el dashboard, el filtrado por severidad, las notificaciones y la confirmación rápida |
| **Secundario** | Ingeniero o jefe de Seguridad (HSE / SSOMA) | Revisa tendencias, exporta reportes, ajusta protocolos y vocabulario | Datos completos para estadísticas e investigación de incidentes | Define la estructura del reporte, los protocolos y la exportación (RF-24, RF-26) |
| **Secundario** | Brigada de emergencia / tópico médico | Recibe solo alertas rojas | Ubicación exacta y tipo de emergencia | Define el modo emergencia y el contenido mínimo de la alerta (RF-10, RF-11) |
| **Terciario** | Gerencia de operaciones / empresa titular de la mina u obra | No usa la app: decide su adopción, consume indicadores y responde ante los entes fiscalizadores (SUNAFIL, OSINERGMIN) | Menos accidentes, cumplimiento legal y costos | Justifica los indicadores y la exportación, y exige un historial auditable con marcas de tiempo (RF-24, RNF-08) |
| **Terciario** | Comité de SST y representante de los trabajadores (incluye al personal de las contratistas) | No usa la app: vigila el uso de los datos y que el sistema no se use para sancionar | Privacidad y uso no punitivo | Define las políticas de privacidad (audio no guardado, consentimiento), el tono no punitivo y el reporte anónimo (RNF-09, RNF-10, RF-27) |

> Se priorizaron **6 stakeholders** (2 por categoría) por su influencia directa en el diseño. Algunos intereses se agruparon: la **fiscalización** (SUNAFIL, OSINERGMIN) se representa a través de la Gerencia, que es quien responde ante ella, y las **contratistas** a través del Comité de SST. El **administrador de TI** no se considera stakeholder de la interacción, sino un rol técnico de soporte del sistema (configura usuarios, zonas y el proveedor de LLM; ver HU-21 y CU-11).

### 2.2 Diferencias entre tipos de usuarios y su impacto en el diseño

| Dimensión | Operario | Supervisor | Ingeniero HSE | Impacto en el diseño |
| :--- | :--- | :--- | :--- | :--- |
| Experiencia digital | Baja a media; usa WhatsApp y notas de voz | Media | Alta | El operario no navega menús: **una sola pantalla y un solo botón**. El HSE sí usa filtros y exportación. |
| Manos | Ocupadas, con guantes gruesos | Parcialmente libres | Libres | Objetivos táctiles ≥ 20 mm para el operario. Interfaz convencional para el HSE. |
| Ruido | Alto (maquinaria, voladura, taladro) | Alto o medio | Bajo (oficina) | *Push-to-talk*, cancelación de ruido y confirmación visual + háptica + voz (multimodal). |
| Atención | Dividida: la tarea principal es su trabajo | Dividida entre varios frentes | Focalizada | Interacciones < 30 s. El supervisor ve primero lo rojo (jerarquía visual). |
| Vocabulario | Jerga local del área ("chute", "shotcrete", "andamio", "buzón") | Técnico | Técnico y normativo | Vocabulario personalizable por área y turno, que el LLM normaliza. |
| Motivación | Miedo a represalias, prisa | Cumplir metas sin incidentes | Indicadores y cumplimiento | Tono no punitivo, reconocimiento positivo y anonimato opcional. |
| Idioma | Español; algunos usuarios son bilingües quechua/aimara–español | Español | Español | Lenguaje simple. El quechua queda como trabajo futuro y se documenta como limitación. |

### 2.3 Usuarios con discapacidad o limitaciones (permanentes, temporales y situacionales)

Siguiendo la Lección 1 ("la discapacidad cambia con el tiempo y con las condiciones del entorno"), se priorizaron **4 condiciones**: las más frecuentes en minería y construcción y las que más afectan la interacción principal (hablar, ver el semáforo y confirmar).

| Condición | Tipo | Frecuencia en el contexto | Decisión de diseño |
| :--- | :--- | :--- | :--- |
| **1. Hipoacusia inducida por ruido** | Permanente, frecuente en minería | Alta | **No depender solo del audio:** cada respuesta del TTS se acompaña de color, forma, texto grande y un patrón de vibración propio (corta = escuchando, doble = enviado, larga = emergencia). **Volumen y velocidad del TTS ajustables** (0.8×–1.3×) y compatibilidad con audífonos o auriculares Bluetooth bajo el casco. **El resumen hablado también se muestra como texto** en pantalla. |
| **2. Guantes / destreza reducida** | Situacional | Universal | **Botón de hablar ≥ 50 % de la pantalla** y todos los objetivos táctiles ≥ 20 × 20 mm, con ≥ 8 mm de separación. **Botón físico de volumen como *push-to-talk*** para no tocar la pantalla. **Sin gestos finos** (ni deslizar, ni pellizcar, ni doble toque): solo mantener presionado o tocar. La emergencia exige mantener 2 s para evitar activaciones accidentales. |
| **3. Baja visión** (presbicia, lentes sucios o empañados, deslumbramiento por sol o poca luz en interior mina) | Permanente o situacional | Alta | **Texto de estado ≥ 32 pt** y contraste ≥ 7:1 (WCAG AAA) en la pantalla del operario. **Tres temas:** claro por defecto, oscuro de alto contraste (interior mina) y "sol directo" (máximo brillo y sin grises intermedios), elegibles en el perfil. **El semáforo ocupa toda la pantalla**, así que se reconoce aunque no se pueda leer el texto. |
| **4. Daltonismo** (≈ 8 % de los varones; población mayoritariamente masculina) | Permanente | Alta | Se incluye porque **la interfaz central es un semáforo de color**: si el color fuera el único canal, la información principal fallaría para estos usuarios. **Forma + texto + vibración** en cada estado (círculo ✓ "CONTROLADO", triángulo ! "PRECAUCIÓN", octágono ✕ "PELIGRO"). **Paleta validada** con un simulador de deuteranopía y protanopía. |

Las demás condiciones (dificultades del habla, mudez o pérdida temporal de la voz, baja alfabetización o dislexia, estrés agudo durante una emergencia y movilidad reducida temporal) se cubren de forma secundaria con la **cuadrícula de tarjetas de riesgo** (alternativa C de §9), la **ayuda contextual**, la lectura en voz alta de toda la salida, la corrección por campo y el modo emergencia de un solo comando.

### 2.4 Personas

**Persona 1 – "Rubén", operario de interior mina (usuario primario)**
- 38 años, operador de scoop en mina subterránea, 12 años de experiencia, secundaria completa. Bilingüe quechua–español.
- Usa casco con lámpara, guantes de nitrilo y protector auditivo. Lleva su celular Android en el bolsillo del chaleco.
- Usa WhatsApp con notas de voz todos los días; nunca llena formularios en el celular.
- *Frustración:* "Si reporto, me demoro y el capataz me apura. Al final del turno ya no me acuerdo."
- *Meta:* reportar en segundos y saber que alguien lo vio.
- Tiene una leve hipoacusia en el oído izquierdo.

**Persona 2 – "Lucía", supervisora de turno en obra de construcción (usuaria primaria)**
- 31 años, ingeniera civil, supervisa a 40 trabajadores de 3 contratistas.
- Lleva un smartphone en campo y usa una laptop en la caseta.
- *Frustración:* recibe avisos por WhatsApp mezclados con fotos y bromas y no sabe qué es urgente.
- *Meta:* ver de un vistazo qué es rojo, quién lo reportó y dónde, confirmar con un toque y dejar trazabilidad.

**Persona 3 – "Jorge", ingeniero de Seguridad HSE (usuario secundario)**
- 45 años, responsable del programa de SST.
- *Frustración:* los reportes en papel llegan incompletos y con letra ilegible, y le toma horas consolidarlos.
- *Meta:* datos estructurados, tendencias por zona y turno, exportación para el comité y protocolos actualizados.
- Le preocupa que una IA "invente" severidades, por lo que exige que un humano valide.

### 2.5 Escenario (storytelling)

> Son las 10:40 del turno día. Rubén ve aceite derramado junto al chute de la zona 3. Sin quitarse los guantes, presiona con la palma el botón gigante de la pantalla y dice: *"Reporto derrame de aceite en zona 3, cerca del chute, puede resbalar alguien."* El celular vibra dos veces y muestra un **triángulo ámbar gigante** con "PRECAUCIÓN – Derrame de aceite – Zona 3". Una voz calmada dice: *"Entendido, Rubén. Derrame de aceite en zona 3, severidad media. Señaliza el área si puedes. ¿Lo envío?"*. Rubén responde *"Sí"*. A los 3 segundos, la tablet de Lucía muestra la alerta arriba del todo. Lucía toca "Asignar a cuadrilla de limpieza". El celular de Rubén vibra de nuevo y la voz dice: *"Lucía ya está en eso. Gracias por cuidar a tu equipo: es tu quinto reporte esta semana."*

---

## 3. Análisis PACT y establecimiento de requerimientos

### 3.1 People (Personas)

| Aspecto | Análisis | Requerimientos derivados |
| :--- | :--- | :--- |
| Diferencias fisiológicas | Guantes, hipoacusia, daltonismo, visión afectada por polvo o lentes | RNF-01, RNF-02, RNF-03, RF-08 |
| Diferencias psicológicas | Atención dividida, estrés y miedo a represalias | RF-17, RF-18, RNF-10 |
| Modelo mental | Radio de mano y semáforo de señalización | RF-03, RF-06 |
| Nivel de experiencia | Novatos digitales (operario), intermedios (supervisor), expertos (HSE) | RF-19 (ayuda contextual), RF-14 y RF-24 (funciones avanzadas solo para HSE) |
| Idioma y cultura | Español peruano con jerga minera o de obra | RF-16, RNF-12 |

### 3.2 Activities (Actividades)

| Actividad | Frecuencia / tiempo | Cooperación | Complejidad | Seguridad crítica | Contenido de datos | Requerimientos |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| A1. Detectar y reportar un acto o condición insegura | 1–5 veces por turno, bajo presión de tiempo e interrumpida por el trabajo | Individual, con un destinatario | Bien definida | Media | Tipo, zona, descripción y personas | RF-03 a RF-09 |
| A2. Reportar una emergencia (persona herida, derrumbe, incendio, gas) | Rara, con presión extrema | Coordinación inmediata con brigada y supervisor | Muy simple | **Crítica** | Mínimo: qué y dónde | RF-10, RF-11, RNF-05 |
| A3. Recibir y atender alertas | Continua durante el turno, con atención dividida | Colaborativa (sala) | Media: priorizar | Alta | Lista de alertas por severidad | RF-11, RF-12, RF-14 |
| A4. Dar seguimiento y cerrar acciones correctivas | Diaria | Supervisor ↔ cuadrilla | Media | Media | Estado y responsable | RF-12, RF-15 |
| A5. Analizar tendencias y actualizar protocolos | Semanal | HSE ↔ comité | Vagamente definida (exploración) | Baja | Muchos registros | RF-24, RF-26 |
| A6. Iniciar turno y unirse a la sala de su zona | 1 vez por turno | Individual | Simple | Baja | Zona y turno | RF-01, RF-13 |
| A7. Recibir reconocimiento y reflexionar sobre su aporte | Al confirmar o cerrar un reporte y al final del turno | Social | Simple | Baja | Racha e insignias | RF-18 |

### 3.3 Context (Contexto de uso)

| Contexto | Características | Requerimientos derivados |
| :--- | :--- | :--- |
| **Físico** | Ruido de 80–100 dB, polvo, humedad, lluvia, temperaturas extremas, poca luz (subterráneo) o sol directo (tajo, obra), vibración, movilidad constante | RNF-04 (voz robusta), RNF-03 (contraste y temas), RNF-06 (offline: interior mina sin señal) |
| **Social** | Trabajo en cuadrillas; reportar frente a otros puede generar presión social; cultura jerárquica | RF-18 (reconocimiento), RF-27 (reporte anónimo opcional), RNF-10 (tono no punitivo) |
| **Organizacional** | Normativa SST obligatoria, auditorías y turnos rotativos | RF-24 (exportación), RNF-08 (trazabilidad) |
| **Técnico** | Cobertura móvil intermitente; WiFi solo en la caseta | RF-20 (cola offline), RNF-06 |

### 3.4 Technologies (Tecnologías)

| Aspecto | Selección | Justificación |
| :--- | :--- | :--- |
| Entrada | Voz (STT con Web Speech API y Whisper como alternativa), botón táctil gigante, botón físico de volumen, cuadrícula de íconos como respaldo | Manos ocupadas y guantes |
| Salida | Semáforo a pantalla completa, TTS (compatible con auriculares Bluetooth bajo el casco), texto del resumen, vibración con patrones distintos y sonido de confirmación | Multimodal: el ruido puede tapar el audio y el polvo puede tapar la pantalla |
| Comunicación | HTTPS + WebSocket (tiempo real), sincronización diferida | Alertas inmediatas con tolerancia a desconexión |
| Plataforma | Una PWA instalable con 2 interfaces: **celular (prioritaria, *mobile-first*)** para el operario y el supervisor en campo, y **desktop** para el supervisor en la caseta y el ingeniero HSE | Requisito del curso. No depende de una tienda de aplicaciones. El trabajo de campo ocurre en el celular, y el análisis y la gestión, en la computadora. |
| Inteligencia | LLM detrás de una capa de abstracción (Claude API, Ollama local o *mock*) | Estructurar, clasificar y sugerir protocolos |

---

## 4. Requerimientos funcionales y no funcionales (alcance)

### 4.1 Alcance del MVP

**Plataformas:** una sola PWA con **2 interfaces**, diseñada primero para celular (*mobile-first*):
- **Celular (prioritaria):** toda la experiencia del operario (P00–P09) y el supervisor en campo (dashboard compacto S01, alertas S02 y detalle S03).
- **Desktop (secundaria):** el supervisor en la caseta (dashboard completo con filtros, S01 y S03) y el ingeniero HSE (H01 y H02). H01 también se puede consultar en el celular, en una sola columna.

**Dentro del alcance:** reporte por voz con estructuración y clasificación por LLM, semáforo de severidad, confirmación y corrección por voz, modo emergencia, salas por zona y turno con alertas en tiempo real al supervisor, dashboard de supervisor, perfil personalizado persistente, reconocimiento positivo, ayuda contextual, modo offline básico, datos simulados y capa de abstracción del LLM.

**Fuera del alcance (trabajo futuro):** integración con radios industriales o cascos inteligentes, geolocalización en interior mina (sin GPS), idioma quechua, reconocimiento de emociones por cámara, integración con ERP o sistemas HSE comerciales y notificaciones SMS.

### 4.2 Requerimientos funcionales (RF)

Prioridad según MoSCoW: **M** = Must, **S** = Should, **C** = Could.

| ID | Requerimiento | Prioridad |
| :--- | :--- | :--- |
| RF-01 | El sistema debe permitir iniciar sesión con un PIN numérico de 4 dígitos o con el escaneo de un código QR del fotocheck, y asignar el rol (operario, supervisor, HSE o administrador). | M |
| RF-02 | El sistema debe mantener un perfil de usuario con nombre, rol, área, zona habitual, turno, preferencias de voz (velocidad y volumen), **modo silencio** (solo pantalla y vibración) y tema visual. | M |
| RF-03 | El sistema debe iniciar la captura de voz al tocar el botón principal (*push-to-talk*) o el botón físico de volumen, y al decir la palabra de activación opcional "Safe, reporto". | M |
| RF-04 | El sistema debe transcribir el audio a texto en español y mostrar la transcripción en tiempo real. | M |
| RF-05 | El sistema debe estructurar la transcripción con un LLM en los campos: tipo de riesgo, zona, ubicación específica, descripción, personas afectadas y equipo involucrado. | M |
| RF-06 | El sistema debe clasificar la severidad en tres niveles (verde = bajo, ámbar = medio, rojo = alto o emergencia) y mostrarla como semáforo a pantalla completa con color, forma y texto. | M |
| RF-07 | El sistema debe sugerir el protocolo o las acciones inmediatas correspondientes al tipo de riesgo, a partir de un catálogo de protocolos de la empresa. El protocolo se **recupera** del catálogo (no lo genera el LLM) y la respuesta **cita su identificador** (por ejemplo, "según el protocolo P-DER-01"). | M |
| RF-08 | El sistema debe leer en voz alta (TTS) un resumen del reporte y aplicar una **confirmación según el riesgo**: *implícita* para reportes verdes con confianza ≥ 0.8 ("Listo, lo envío", con deshacer de 10 s) y *explícita* para reportes ámbar o rojos, o con confianza baja ("¿Lo envío?", que acepta "sí / enviar" o "corregir / cancelar"). Cada estado tiene una vibración distinta. | M |
| RF-09 | El sistema debe permitir corregir un campo por voz ("la zona es 4") sin repetir todo el reporte. | S |
| RF-10 | El sistema debe ofrecer un modo emergencia, activado con la palabra "emergencia" o manteniendo presionado el botón 2 s, que envía la alerta roja sin confirmación previa e indica instrucciones de autoprotección. | M |
| RF-11 | El sistema debe enviar en tiempo real la alerta a los supervisores de la sala (zona + turno) y, si es roja, también a la brigada de emergencia. | M |
| RF-12 | El supervisor debe poder confirmar la recepción, asignar una acción correctiva, cambiar la severidad y cerrar el reporte. El operario recibe un acuse por voz y vibración. | M |
| RF-13 | El sistema debe gestionar salas por zona y turno, y unir automáticamente a los usuarios según su perfil al iniciar el turno. | M |
| RF-14 | El sistema debe ofrecer un dashboard de supervisor con alertas ordenadas con las de peligro primero y luego por fecha (la más reciente arriba), filtros por zona, estado y tipo, y contadores del turno. | M |
| RF-15 | El operario debe poder consultar por voz o en pantalla el historial y el estado de sus reportes ("¿qué pasó con mi reporte?"). | S |
| RF-16 | El sistema debe actualizar continuamente el perfil: vocabulario técnico frecuente del área, correcciones habituales, velocidad de habla, horario de mayor uso y preferencias de respuesta. | M |
| RF-17 | El sistema debe registrar el estado emocional declarado ("estoy nervioso") o inferido (palabras de estrés, repeticiones) y adaptar el tono, la longitud y la velocidad de las respuestas del asistente. | S |
| RF-18 | El sistema debe dar reconocimiento positivo: agradecimiento personalizado, racha de reportes, insignias de cultura de seguridad y reconocimiento del supervisor (botón "Reconocer"). | M |
| RF-19 | El sistema debe brindar ayuda contextual por voz ("ayuda", "¿qué puedo decir?") y en pantalla, según la pantalla y el estado actual. Tras 2 fallos seguidos o si detecta frustración, ofrece **derivar al supervisor** ("¿Quieres que avise a tu supervisor?"). | M |
| RF-20 | El sistema debe guardar los reportes en una cola local cuando no hay conexión y sincronizarlos automáticamente al recuperarla, indicando el estado "pendiente de envío". | S |
| RF-21 | El sistema debe incluir un generador y un conjunto de datos simulados (usuarios, zonas, turnos, protocolos y al menos 60 reportes) para la demostración. | M |
| RF-22 | El operario debe poder adjuntar opcionalmente una foto al reporte. | C |
| RF-23 | El sistema debe permitir cambiar el proveedor de LLM (API remota, modelo local o *mock*) mediante configuración, sin modificar el código de negocio. | M |
| RF-24 | El ingeniero HSE debe poder exportar reportes a CSV y ver indicadores por zona, tipo y turno. | S |
| RF-25 | El operario debe poder cancelar un reporte enviado durante 10 s ("deshacer"). | S |
| RF-26 | El ingeniero HSE debe poder administrar el catálogo de protocolos y el vocabulario técnico por área. | C |
| RF-27 | El operario debe poder enviar un reporte en modo anónimo para el resto de la sala (visible solo para HSE). | C |
| RF-28 | El sistema debe permitir **interrumpir al asistente** (*barge-in*): si el operario presiona el botón de hablar o dice un comando mientras el TTS está hablando, el TTS se detiene de inmediato y se abre el micrófono. | M |

### 4.3 Requerimientos no funcionales (RNF)

| ID | Categoría | Requerimiento | Métrica de aceptación |
| :--- | :--- | :--- | :--- |
| RNF-01 | Usabilidad / ergonomía | Los elementos táctiles del operario deben poder usarse con guantes. | Objetivo táctil ≥ 20 × 20 mm con ≥ 8 mm de separación. El botón de hablar ocupa ≥ 50 % de la pantalla. Sin gestos finos (deslizar, pellizcar, doble toque). |
| RNF-02 | Accesibilidad | La información no debe transmitirse solo por color ni solo por sonido. | Cada estado tiene color + forma + texto + patrón de vibración. Cumple WCAG 2.2 nivel AA en todas las pantallas. |
| RNF-03 | Accesibilidad / percepción | Alto contraste y legibilidad. | Contraste ≥ 7:1 en la pantalla del operario y texto de estado ≥ 32 pt. Tres temas: claro (por defecto), oscuro y sol directo; se eligen en el perfil. |
| RNF-04 | Robustez | Reconocimiento de voz en ambientes ruidosos. | WER ≤ 15 % con ruido de fondo de 85 dB y *push-to-talk*. |
| RNF-05 | Rendimiento | Latencia del ciclo voz → semáforo. | Retroalimentación local ≤ 300 ms. **Primera respuesta audible** (*backchannel*, "Entendido…") ≤ 700 ms tras soltar el botón. Severidad en pantalla ≤ 4 s (p90). Alerta al supervisor ≤ 2 s tras confirmar. **Desviación conocida:** con Ollama `qwen2.5:3b` en CPU (demo local) la severidad tarda ~7–15 s; se usa un límite de 15 s, *backchannel* inmediato y respaldo por reglas. La meta de 4 s se cumple con Anthropic o con GPU. |
| RNF-06 | Disponibilidad | Funcionamiento sin conexión. | La app abre offline, encola los reportes y aplica una clasificación por reglas locales cuando no hay LLM. |
| RNF-07 | Seguridad | Comunicación cifrada y control de acceso por roles. | HTTPS obligatorio (también lo exige el micrófono en una PWA), JWT con expiración y verificación de rol en cada endpoint. |
| RNF-08 | Trazabilidad | Historial auditable. | Cada cambio de estado guarda el usuario y la marca de tiempo. Los reportes no se borran, solo se cierran o anulan. |
| RNF-09 | Privacidad | Minimizar datos sensibles y cumplir la **Ley N.° 29733** (Protección de Datos Personales, Perú). | El audio no se almacena por defecto, solo la transcripción. Consentimiento informado y granular en el primer uso. Indicador visible siempre que el micrófono está activo. *Opt-out* de la adaptación emocional y borrado del vocabulario y las emociones registradas. Registros (*logs*) anonimizados. Los datos emocionales solo se usan para adaptar el tono. |
| RNF-10 | Diseño emocional | Tono del asistente no punitivo, claro y calmado. | Sin palabras como "error", "inválido" o "fatal" en mayúsculas (pautas de Shneiderman). Revisión del *microcopy* con lista de verificación. |
| RNF-11 | Transparencia IA | El usuario sabe que la clasificación la hace una IA y que un humano la valida. | Etiqueta "Sugerido por IA" visible. El supervisor puede modificar la severidad (*human-in-the-loop*). |
| RNF-12 | Idioma | Español peruano coloquial y técnico. | Diccionario de ≥ 100 términos de minería y construcción en los datos simulados. |
| RNF-13 | Portabilidad / plataformas | Una PWA instalable con 2 interfaces: celular (prioritaria, *mobile-first*) y desktop. | Lighthouse PWA "installable". Interfaz celular de 360 a 430 px de ancho (Android e iOS) e interfaz desktop desde 1280 px. Funciona en Chrome, Edge y Safari recientes. |
| RNF-14 | Mantenibilidad | Arquitectura modular con capa de abstracción del LLM. | Agregar un nuevo proveedor = implementar 1 interfaz (`LlmProvider`). |
| RNF-15 | Escalabilidad (demo) | Soporte multiusuario concurrente. | ≥ 50 usuarios conectados en ≥ 5 salas sin degradar la latencia de RNF-05. |
| RNF-16 | Consumo | Uso moderado de la batería. | El micrófono solo se activa con *push-to-talk*. Sin escucha continua salvo que el usuario active la palabra de activación. |
| RNF-17 | Documentación y licencia | Repositorio entregable. | README, guía de instalación, diagrama C4, datos simulados y archivo LICENSE (MIT). |
| RNF-18 | Fiabilidad de la IA | Evitar alucinaciones en la clasificación. | El LLM responde en JSON validado contra un esquema. Si la confianza es baja o el JSON es inválido, se pide una aclaración al usuario. Los protocolos salen solo del catálogo, nunca son inventados. El triage usa temperatura 0 en Ollama y salida estructurada en Anthropic (cuya API actual ya no acepta `temperature`) para respuestas consistentes. |
| RNF-19 | Observabilidad conversacional | Registrar los fallos de la conversación por etapa para poder evaluarlos y mejorarlos. | Cada interacción registra, de forma anonimizada: etapa del fallo (ASR, comprensión/LLM, lógica de negocio), turnos por diálogo, latencias por etapa y confianza. Disponible para el equipo y el ingeniero HSE. |
| RNF-20 | Equidad del reconocimiento de voz | Evitar que el ASR funcione peor según el acento o el género. | Auditoría con hablantes de al menos 3 acentos peruanos (costa, sierra, selva) y ambos géneros: la diferencia de WER entre grupos es ≤ 5 puntos porcentuales. |

---

## 5. Historias de usuario (resumen)

Las historias completas, con criterios de aceptación en formato *Dado / Cuando / Entonces*, están en [`../propuesta.md` §Historias de usuario](../propuesta.md#historias-de-usuario). Resumen:

| ID HU | Rol | Historia (resumida) | Prioridad | RF / RNF |
| :--- | :--- | :--- | :--- | :--- |
| HU-01 | Operario | Iniciar turno con PIN o QR y unirme a la sala de mi zona | M | RF-01, RF-13 |
| HU-02 | Operario | Reportar un riesgo hablando, sin quitarme los guantes | M | RF-03, RF-04, RNF-01, RNF-04 |
| HU-03 | Operario | Que el sistema entienda y ordene mi reporte | M | RF-05, RNF-18 |
| HU-04 | Operario | Ver un semáforo gigante con la severidad | M | RF-06, RNF-02, RNF-03 |
| HU-05 | Operario | Recibir el protocolo a seguir | M | RF-07, RNF-18 |
| HU-06 | Operario | Escuchar el resumen y confirmar o corregir por voz | M | RF-08, RF-09, RF-28 |
| HU-07 | Operario | Reportar una emergencia con una sola palabra | M | RF-10, RF-11, RNF-05 |
| HU-08 | Operario | Deshacer un envío equivocado | S | RF-25 |
| HU-09 | Operario | Saber qué pasó con mi reporte | S | RF-12, RF-15 |
| HU-10 | Operario | Reportar sin señal | S | RF-20, RNF-06 |
| HU-11 | Operario | Que el asistente aprenda mi vocabulario | M | RF-16, RNF-12 |
| HU-12 | Operario | Que el asistente se adapte a cómo me siento | S | RF-17, RNF-10 |
| HU-13 | Operario | Recibir reconocimiento por reportar | M | RF-18 |
| HU-14 | Operario | Pedir ayuda por voz | M | RF-19 |
| HU-15 | Supervisor | Recibir alertas en tiempo real por severidad | M | RF-11, RF-13 |
| HU-16 | Supervisor | Confirmar, asignar y cerrar acciones | M | RF-12, RNF-08, RNF-11 |
| HU-17 | Supervisor | Ver un dashboard del turno | M | RF-14 |
| HU-18 | Supervisor | Reconocer a un operario | S | RF-18 |
| HU-19 | HSE | Exportar e interpretar indicadores | S | RF-24 |
| HU-20 | HSE | Administrar protocolos y vocabulario | C | RF-26, RF-16 |
| HU-21 | Administrador | Cambiar el proveedor de LLM | M | RF-23, RNF-14 |
| HU-22 | Equipo / evaluador | Cargar datos simulados | M | RF-21 |
| HU-23 | Operario | Reportar de forma anónima | C | RF-27, RNF-09 |
| HU-24 | Operario | Personalizar voz y tema | M | RF-02, RNF-03 |
| HU-25 | Operario | Adjuntar foto | C | RF-22 |
| HU-26 | Equipo / evaluador | Analizar los fallos de la conversación por etapa | S | RNF-19, RNF-20 |

---

## 6. Matriz de trazabilidad

Estado del avance: **Especificado** (HU y criterios escritos), **Diseñado** (incluido en el prototipo de fidelidad media), **Pendiente** (implementación). Durante la construcción se agregan **Implementado** (código terminado) y **Verificado** (criterios de aceptación probados). Ver la hoja de ruta: [`../roadmap.md`](../roadmap.md).

> **Estado al 30/11/2026 (PC3):** *Verificado* = hay tests automatizados que cubren el criterio de la fila; *Implementado* = el código existe, pero el criterio pide una medición de la evaluación sumativa o una prueba manual; *Pendiente* = medición de la Fase 4 o requerimiento *Could* no hecho. Conteo y justificación en el [informe PC3 §4](informe-avance-pc3.md#4-avance-de-la-matriz-de-trazabilidad).

| ID Req | Descripción del Requerimiento | Tipo (FR/NFR) | Prioridad | Historia(s) de Usuario que lo cubre(n) | ID HU | Estado | Evidencia / Criterio de Aceptación |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| RF-01 | Inicio de sesión con PIN o QR y rol | FR | Alta (M) | Iniciar turno y unirme a mi sala | HU-01 | Verificado | Con PIN válido, ingresa en ≤ 10 s. Tras 3 PIN fallidos, se ofrece QR. Pantalla P01. |
| RF-02 | Perfil de usuario persistente | FR | Alta (M) | Personalizar voz y tema | HU-24 | Verificado | Las preferencias (incluido el modo silencio) persisten tras cerrar la app. Pantalla P09. |
| RF-03 | Captura de voz *push-to-talk* / palabra de activación | FR | Alta (M) | Reportar hablando | HU-02 | Verificado | Al tocar, el borde pulsa y se oye un "bip". Al tocar otra vez (o a los 30 s), se detiene. Pantalla P02→P03. |
| RF-04 | Transcripción STT en español | FR | Alta (M) | Reportar hablando | HU-02 | Implementado | La transcripción aparece en vivo y el WER ≤ 15 % en la prueba con ruido. |
| RF-05 | Estructuración del reporte con LLM | FR | Alta (M) | Que el sistema entienda mi reporte | HU-03 | Verificado | JSON válido con tipo, zona y descripción. Si falta la zona, el asistente la pregunta. |
| RF-06 | Clasificación de severidad en semáforo | FR | Alta (M) | Ver semáforo gigante | HU-04 | Implementado | Color + forma + texto a pantalla completa. Coincidencia ≥ 80 % con el experto HSE en los datos simulados. Pantalla P04. |
| RF-07 | Sugerencia de protocolo | FR | Alta (M) | Recibir el protocolo | HU-05 | Verificado | El protocolo pertenece al catálogo y la respuesta cita su identificador. Se leen como máximo 3 pasos. Pantalla P04. |
| RF-08 | Resumen TTS y confirmación | FR | Alta (M) | Confirmar o corregir por voz | HU-06 | Verificado | Verde con confianza ≥ 0.8 → confirmación implícita con deshacer. Ámbar, rojo o confianza baja → confirmación explícita ("sí / enviar / corregir / cancelar"). Vibración diferente para cada estado. |
| RF-09 | Corrección de campos por voz | FR | Media (S) | Confirmar o corregir por voz | HU-06 | Verificado | "La zona es 4" actualiza solo la zona y vuelve a leer el resumen. |
| RF-10 | Modo emergencia | FR | Alta (M) | Reportar emergencia con una palabra | HU-07 | Verificado | "Emergencia" o mantener presionado 2 s envía la alerta roja sin confirmación. Pantalla P06. |
| RF-11 | Alerta en tiempo real a la sala y la brigada | FR | Alta (M) | Reportar emergencia; recibir alertas | HU-07, HU-15 | Verificado | El supervisor recibe la alerta en ≤ 2 s con sonido y vibración. Pantalla S02. |
| RF-12 | Confirmar, asignar y cerrar (supervisor) y acuse al operario | FR | Alta (M) | Confirmar, asignar y cerrar; saber qué pasó | HU-16, HU-09 | Verificado | Cada cambio de estado notifica al operario. Pantallas S03, P07. |
| RF-13 | Salas por zona y turno | FR | Alta (M) | Iniciar turno; recibir alertas | HU-01, HU-15 | Implementado | El usuario se une automáticamente según su perfil y puede cambiar de zona por voz. |
| RF-14 | Dashboard de supervisor | FR | Alta (M) | Ver dashboard del turno | HU-17 | Verificado | Rojo arriba, filtros por zona, estado y tipo, y contadores. Pantalla S01. |
| RF-15 | Historial y estado de mis reportes | FR | Media (S) | Saber qué pasó con mi reporte | HU-09 | Verificado | "¿Qué pasó con mi reporte?" lee el estado del último reporte. Pantalla P07. |
| RF-16 | Personalización continua (vocabulario, ritmo, correcciones) | FR | Alta (M) | Que aprenda mi vocabulario; administrar vocabulario | HU-11, HU-20 | Implementado | Después de 2 correcciones del mismo término, se agrega al vocabulario personal y no vuelve a fallar en la prueba. |
| RF-17 | Emoción declarada o inferida y adaptación del tono | FR | Media (S) | Que se adapte a cómo me siento | HU-12 | Implementado | "Estoy nervioso" → respuestas más cortas, voz más lenta y mensaje de calma. Se registra en el perfil. |
| RF-18 | Reconocimiento positivo | FR | Alta (M) | Recibir reconocimiento; reconocer a operario | HU-13, HU-18 | Verificado | Tras confirmar, mensaje personalizado y racha. Insignia al 5.º reporte. Pantalla P05. |
| RF-19 | Ayuda contextual | FR | Alta (M) | Pedir ayuda por voz | HU-14 | Verificado | "Ayuda" lee 3 ejemplos según la pantalla actual. Tras 2 fallos ofrece avisar al supervisor. Pantalla P08. |
| RF-20 | Cola offline y sincronización | FR | Media (S) | Reportar sin señal | HU-10 | Verificado | Sin red, muestra "Pendiente de envío" y sincroniza en ≤ 10 s tras reconectar. |
| RF-21 | Datos simulados | FR | Alta (M) | Cargar datos simulados | HU-22 | Verificado | `npm run seed` carga ≥ 60 reportes, 3 zonas, 2 turnos y 10 usuarios. |
| RF-22 | Adjuntar foto | FR | Baja (C) | Adjuntar foto | HU-25 | Pendiente | Botón de cámara opcional después de confirmar. |
| RF-23 | Cambio de proveedor de LLM | FR | Alta (M) | Cambiar proveedor de LLM | HU-21 | Verificado | Cambiar `LLM_PROVIDER` en `.env` (anthropic / ollama / mock) sin tocar el código de negocio. |
| RF-24 | Exportación CSV e indicadores | FR | Media (S) | Exportar indicadores | HU-19 | Verificado | El CSV contiene todos los campos del reporte. Gráficos por zona y tipo. Pantalla H01. |
| RF-25 | Deshacer envío (10 s) | FR | Media (S) | Deshacer envío | HU-08 | Verificado | El botón y el comando "cancelar" están activos 10 s. La alerta se retira del supervisor. |
| RF-26 | Administrar protocolos y vocabulario | FR | Baja (C) | Administrar protocolos | HU-20 | Pendiente | CRUD de protocolos por tipo de riesgo. |
| RF-27 | Reporte anónimo | FR | Baja (C) | Reportar anónimamente | HU-23 | Verificado | La sala ve "Operario anónimo" y solo HSE ve la identidad. |
| RF-28 | Interrumpir al asistente (*barge-in*) | FR | Alta (M) | Confirmar o corregir por voz | HU-06 | Verificado | Al presionar el botón mientras habla el TTS, el audio se detiene en ≤ 200 ms y se abre el micrófono. |
| RNF-01 | Uso con guantes (objetivos ≥ 20 mm) | NFR | Alta | Reportar hablando | HU-02 | Verificado | Medición sobre el prototipo: todos los objetivos del operario ≥ 20 mm, separados ≥ 8 mm. Ningún flujo exige gestos finos. |
| RNF-02 | No solo color ni solo sonido | NFR | Alta | Ver semáforo gigante | HU-04 | Implementado | Revisión: cada estado tiene 4 canales (color, forma, texto, vibración). Simulación de daltonismo aprobada. |
| RNF-03 | Contraste ≥ 7:1, texto ≥ 32 pt, temas | NFR | Alta | Ver semáforo; personalizar tema | HU-04, HU-24 | Verificado | Verificador de contraste WCAG sobre la paleta de los 3 temas. |
| RNF-04 | WER ≤ 15 % con ruido de 85 dB | NFR | Alta | Reportar hablando | HU-02 | Pendiente | Prueba con 30 frases grabadas sobre ruido de maquinaria. |
| RNF-05 | Latencia: local ≤ 300 ms, primer audio ≤ 700 ms, severidad ≤ 4 s, alerta ≤ 2 s | NFR | Alta | Reportar hablando; reportar emergencia; recibir alertas | HU-02, HU-07, HU-15 | Pendiente | Medición p90 por etapa (telemetría RNF-19) en la demo con 50 clientes simulados. |
| RNF-06 | Funcionamiento offline | NFR | Media | Reportar sin señal | HU-10 | Implementado | Prueba en modo avión. |
| RNF-07 | HTTPS, JWT y roles | NFR | Alta | Iniciar turno | HU-01 | Verificado | Un endpoint sin token responde 401 y uno con rol incorrecto, 403. |
| RNF-08 | Historial auditable | NFR | Alta | Confirmar, asignar y cerrar | HU-16 | Verificado | La tabla `report_events` registra cada transición. |
| RNF-09 | Privacidad y Ley N.° 29733 | NFR | Alta | Reportar anónimamente; iniciar turno; que se adapte a cómo me siento | HU-23, HU-01, HU-12 | Verificado | Consentimiento granular en el primer uso. No hay audio en la base de datos. Indicador de micrófono activo. *Opt-out* y borrado probados. *Logs* sin datos personales. |
| RNF-10 | Tono no punitivo (Shneiderman) | NFR | Alta | Adaptación emocional; reconocimiento | HU-12, HU-13 | Verificado | Revisión del catálogo de mensajes con la lista de verificación del curso. |
| RNF-11 | Transparencia IA y *human-in-the-loop* | NFR | Alta | Confirmar, asignar y cerrar | HU-16 | Verificado | Etiqueta "Sugerido por IA" y el supervisor puede cambiar la severidad. |
| RNF-12 | Español peruano y vocabulario técnico | NFR | Media | Que aprenda mi vocabulario | HU-11 | Verificado | Diccionario con ≥ 100 términos en los datos simulados. |
| RNF-13 | PWA con interfaz celular (prioritaria) y desktop | NFR | Alta | Iniciar turno; recibir alertas; ver dashboard; exportar indicadores | HU-01, HU-15, HU-17, HU-19 | Implementado | Lighthouse: instalable. Prueba de los flujos del operario en Android (360 px) y del dashboard y H01 en desktop (1280 px). |
| RNF-14 | Capa de abstracción del LLM | NFR | Alta | Cambiar proveedor de LLM | HU-21 | Verificado | Interfaz `LlmProvider` con 3 implementaciones. |
| RNF-15 | ≥ 50 usuarios en ≥ 5 salas | NFR | Media | Recibir alertas | HU-15 | Pendiente | Script de carga con clientes Socket.IO simulados. |
| RNF-16 | Uso moderado de la batería | NFR | Media | Reportar hablando | HU-02 | Verificado | Micrófono inactivo fuera de *push-to-talk*. |
| RNF-17 | Repositorio documentado y con licencia | NFR | Alta | Cargar datos simulados | HU-22 | Implementado | README, C4, guía de instalación y LICENSE MIT presentes. |
| RNF-18 | Salida del LLM validada (anti-alucinación) | NFR | Alta | Que entienda mi reporte; recibir protocolo | HU-03, HU-05 | Verificado | JSON validado con esquema. Si no es válido, se reintenta una vez y luego se usa el clasificador por reglas. Temperatura 0 (Ollama) o salida estructurada (Anthropic) en el triage. |
| RNF-19 | Observabilidad conversacional por etapa | NFR | Media | Analizar los fallos de la conversación | HU-26 | Verificado | Cada fallo queda registrado con su etapa (ASR / LLM / lógica), turnos y latencias, sin datos personales. |
| RNF-20 | Equidad del ASR por acento y género | NFR | Media | Analizar los fallos de la conversación; reportar hablando | HU-26, HU-02 | Pendiente | Diferencia de WER entre grupos ≤ 5 p.p. en la auditoría de sesgo. |

---

## 7. Análisis de sistemas y aplicaciones similares

| Sistema | Qué hace | Fortalezas | Debilidades frente a nuestro contexto | Qué tomamos / qué evitamos |
| :--- | :--- | :--- | :--- | :--- |
| **SafetyCulture (iAuditor)** | App móvil de inspecciones con checklists, reporte de incidentes y fotos | Plantillas, reportes estructurados y analítica | Pensada para formularios táctiles; muchos campos y botones pequeños; poca voz | **Tomamos** la estructura del reporte y la analítica. **Evitamos** los formularios largos. |
| **Procore (módulo de calidad y seguridad)** | Gestión de obras con observaciones e incidentes | Integración con todo el proyecto de construcción y trazabilidad | Compleja, orientada a la oficina técnica y con una curva de aprendizaje alta | **Tomamos** el flujo observación → responsable → cierre. |
| **Intelex / Cority / Enablon (EHS empresarial)** | Suites de seguridad, salud y medio ambiente | Cumplimiento normativo y reportes de auditoría | Costosas y con interfaz de escritorio; el operario casi no las usa directamente | **Tomamos** la exportación y la auditoría. **Evitamos** la complejidad. |
| **RealWear Navigator (casco/visor con voz)** | Tablet industrial montada en la cabeza, controlada por voz | Manos libres reales y diseñada para ruido y guantes | Hardware especializado y caro; no resuelve la clasificación del riesgo | **Tomamos** el control por comandos de voz cortos ("say what you see"). **Evitamos** depender de hardware propietario. |
| **WhatsApp (notas de voz) – uso informal actual** | Los operarios mandan audios o fotos al grupo del supervisor | Adopción total y modelo mental conocido (mantener para hablar) | No estructura, no prioriza, mezcla alertas con conversación y no deja trazabilidad | **Tomamos** la metáfora *push-to-talk*. **Resolvemos** la falta de estructura y prioridad. |
| **Asistentes de voz generales (Google Assistant, Alexa)** | Comandos de voz en lenguaje natural | Reconocimiento de voz maduro | No conocen el dominio ni los protocolos; no funcionan offline ni con multiusuario | **Tomamos** la ayuda "¿qué puedo decir?". **Evitamos** respuestas largas. |
| **Duolingo (diseño emocional)** | App educativa con mascota, rachas y celebraciones | Refuerzo positivo y microinteracciones memorables | Riesgo de infantilizar o de presionar con la racha | **Tomamos** las rachas y el reconocimiento. **Evitamos** el tono infantil y la culpa (Lección 5). |

**Conclusión:** no encontramos una solución que combine **voz en lenguaje natural + clasificación por IA + semáforo de alto contraste + alertas multiusuario + refuerzo positivo** en una PWA sin hardware especial. Ese es el hueco que cubre SafeMine Hands-Free.

---

## 8. Criterios concretos de usabilidad y de experiencia de usuario

### 8.1 Objetivos de usabilidad (ISO 9241-11 y Nielsen) con métricas

| Objetivo | Criterio concreto | Umbral meta | Método de medición |
| :--- | :--- | :--- | :--- |
| **Efectividad** | % de reportes completos (tipo + zona + descripción) enviados sin ayuda | ≥ 90 % | Prueba de usabilidad con 5–8 participantes y 6 tareas |
| **Eficiencia** | Tiempo desde presionar el botón hasta confirmar un reporte normal | ≤ 30 s (mediana) | Cronómetro y *logs* |
| **Eficiencia** | Tiempo para emitir una alerta de emergencia | ≤ 5 s | *Logs* |
| **Eficiencia (supervisor)** | Tiempo desde recibir la alerta hasta confirmarla | ≤ 10 s | *Logs* |
| **Seguridad (prevención de errores)** | Reportes enviados con severidad incorrecta sin corrección | ≤ 10 % | Comparación con el experto HSE |
| **Pocos errores** | Correcciones necesarias por reporte | ≤ 1 en promedio | *Logs* |
| **Facilidad de aprendizaje** | Primer reporte completo sin instrucciones previas | ≤ 2 min, ≥ 80 % de participantes | Prueba con usuarios nuevos |
| **Facilidad de recordar** | Completar un reporte una semana después sin ayuda | ≥ 90 % | Prueba diferida |
| **Satisfacción** | Puntaje SUS (System Usability Scale) | ≥ 75 | Cuestionario post-prueba |
| **Utilidad** | Operarios que dicen que preferirían usarlo antes que el papel o WhatsApp | ≥ 70 % | Entrevista post-prueba |
| **Accesibilidad** | Tareas completadas en las 4 condiciones priorizadas de §2.3: con guantes, con TTS silenciado (hipoacusia), con simulación de baja visión (lentes empañados / sol directo) y con simulación de daltonismo | 100 % | Prueba con condiciones simuladas |
| **Eficiencia conversacional** (Lecciones 10–11) | Turnos por diálogo en un reporte normal | ≤ 3 turnos (hablar → confirmar → listo) | Telemetría (RNF-19) |
| **Éxito conversacional** | Reportes terminados sin abandonar ni pedir ayuda humana | ≥ 85 % | Telemetría + prueba de usabilidad |
| **Carga cognitiva** (Lección 13) | Índice NASA-TLX tras la prueba | ≤ 40 / 100 | Cuestionario NASA-TLX |
| **Latencia percibida** | Tiempo hasta la primera respuesta audible | ≤ 700 ms | Telemetría (RNF-05) |

### 8.2 Principios de diseño aplicados (Lecciones 1, 2, 3, 4, 10 y 11)

| Principio | Aplicación concreta |
| :--- | :--- |
| **Visibilidad** | El estado del micrófono (escuchando / procesando / listo) siempre visible con animación y color. |
| **Retroalimentación** | Cada acción tiene respuesta multimodal en ≤ 300 ms (bip + vibración + cambio visual), aunque la IA tarde más. |
| **Restricciones** | El operario solo ve 1 acción principal. La emergencia exige mantener presionado 2 s para evitar activaciones accidentales. |
| **Consistencia** | Los mismos 4 comandos en todas las pantallas: "sí", "corregir", "cancelar", "ayuda". El mismo código de color y forma en las pantallas del operario y del supervisor. |
| **Affordance** | El botón gigante con forma de micrófono y la etiqueta "TOCA PARA HABLAR" invitan a presionar. |
| **Mapeo** | Verde, ámbar y rojo se corresponden con la severidad de la señalización real. |
| **Reconocimiento antes que recuerdo** | "¿Qué puedo decir?" muestra ejemplos; no hay que memorizar códigos. |
| **Golfos de ejecución y evaluación (Norman)** | Ejecución: "hablo como hablaría con mi capataz". Evaluación: el semáforo y el resumen hablado confirman lo que el sistema entendió. |
| **Gestalt (proximidad, similitud)** | En el dashboard, las alertas se agrupan por zona y tienen el mismo tratamiento visual según la severidad. |
| **Atención dividida** | Jerarquía visual fuerte en el dashboard: rojo arriba y con animación breve, y el resto estático. |
| **Patrones de IA conversacional (Lección 4)** | Respuesta jerárquica (primero lo esencial y luego el detalle si se pide), *backchannel* ("Entendido…"), aviso de que es una IA y reparación de fallas ("No entendí la zona, ¿me la repites?"). |
| **Confirmaciones según riesgo (Lecciones 10–11)** | Implícita para verde con confianza alta; explícita para ámbar, rojo o confianza baja (RF-08). La emergencia es la excepción: no se confirma, porque la velocidad pesa más que el error (con "falsa alarma" posterior). |
| **Revelación progresiva** | El protocolo se lee en ≤ 3 pasos; "más detalles" amplía. La ayuda ofrece 3 ejemplos, no la lista completa de comandos. |
| ***Barge-in*** | El operario puede interrumpir al asistente en cualquier momento (RF-28). |
| **Prevención de errores > corrección** | *Defaults* inteligentes (zona habitual del perfil), clarificación proactiva con opciones cerradas ("¿Zona 3 o 4?") y corrección por campo. |
| **Personalidad coherente** | Personalidad y tono definidos en la [guía de voz](../desing/guia-de-voz.md) (modelos OCEAN y de ecualización) con variedad conversacional. |
| **Arquitectura híbrida y RAG** | Comandos críticos ("emergencia", "cancelar", "sí") por reglas deterministas; el lenguaje libre va al LLM. Los protocolos se recuperan del catálogo y se citan (RF-07). |
| **Supervisión humana (marco de Wharton)** | Situación 2, "IA con supervisión humana": la IA clasifica y el supervisor valida o corrige la severidad (RNF-11). |

### 8.3 Objetivos de experiencia de usuario y diseño emocional (Norman, Lección 5)

| Nivel | Objetivo | Aplicación |
| :--- | :--- | :--- |
| **Visceral** | Que la app se perciba robusta, seria y confiable, como un equipo de protección personal | Estética industrial (negro, amarillo de seguridad, tipografía condensada gruesa), semáforo grande, animaciones sobrias y sonidos tipo radio. |
| **Conductual** | Que reportar sea más fácil que no reportar | Un botón, menos de 30 s, sin escribir, corrección parcial y deshacer. |
| **Reflexivo** | Que el operario se sienta parte de la cultura de seguridad ("yo cuido a mi cuadrilla") | Reconocimiento personalizado, racha semanal, insignias ("Ojo de halcón", "Guardián de la zona 3"), resumen del turno: "Hoy tus reportes ayudaron a cerrar 2 riesgos". |
| **Microinteracciones** | Retroalimentación agradable y significativa | Pulso del botón al escuchar, "check" animado al confirmar y patrones de vibración consistentes: corta = escuchando, doble = enviado, larga = emergencia (§2.3). |
| **Tono del asistente** | Calmado, cercano, respetuoso y no condescendiente | Tutea, usa el nombre con moderación, evita los "¡Muy bien!" infantiles y no culpa ("No logré entender la zona" en vez de "Error: zona inválida"). |
| **Retroalimentación afectiva** | Adaptarse al estado emocional | Si detecta estrés: frases cortas, voz más lenta, priorizar la seguridad personal ("Primero ponte a salvo"). |

**Aspectos no deseables a evitar** (Lección 1): condescendiente, que haga sentir culpable, infantil, molesto (alertas excesivas) o sensacionalista.

---

## 9. Tres alternativas de diseño y selección

Generadas con lluvia de ideas y evaluadas con los **Seis Sombreros** (Lección 7).

### Alternativa A – "Semáforo + Push-to-Talk" (pantalla de bolsillo)

```
┌──────────────────────────┐
│ Zona 3 · Turno Día   ●📶 │
│                          │
│     ┌──────────────┐     │
│     │              │     │
│     │      🎤      │     │
│     │  MANTÉN PARA │     │
│     │    HABLAR    │     │
│     │              │     │
│     └──────────────┘     │
│                          │
│ "Di: reporto derrame..." │
│ [ ? Ayuda ] [ ⚠ EMERG. ] │
└──────────────────────────┘
```

- Pantalla única con un botón gigante. Después de hablar, toda la pantalla se convierte en el semáforo (verde, ámbar o rojo con forma y texto).
- Voz como canal principal, con la pantalla como confirmación visual. El supervisor usa un dashboard web.

### Alternativa B – "Manos libres total" (asistente conversacional con palabra de activación)

```
┌──────────────────────────┐
│                          │
│        ( ◉ )             │  ← orbe animado que
│      escuchando…         │    "respira" al escuchar
│                          │
│ Última: Derrame Z3  ▲    │
│                          │
└──────────────────────────┘
```

- Siempre escuchando la palabra "Safe". El diálogo es totalmente conversacional y la pantalla es casi ambiental (un orbe de color).
- Pensada para llevarse en el arnés sin tocarla nunca.

### Alternativa C – "Tarjetas de riesgo" (cuadrícula de íconos + voz complementaria)

```
┌──────────────────────────┐
│  ¿Qué viste?   Zona 3 ▾  │
│ ┌────────┐ ┌────────┐    │
│ │  🛢️    │ │  🔥    │    │
│ │Derrame │ │ Fuego  │    │
│ └────────┘ └────────┘    │
│ ┌────────┐ ┌────────┐    │
│ │  🪨    │ │  ⚡    │    │
│ │Derrumbe│ │Eléctr. │    │
│ └────────┘ └────────┘    │
│ ┌────────┐ ┌────────┐    │
│ │  🧍‍♂️⚠ │ │  🎤    │    │
│ │Acto ins│ │ Hablar │    │
│ └────────┘ └────────┘    │
└──────────────────────────┘
```

- Metáfora de tarjetas (Lección 2): 6 tipos de riesgo frecuentes como íconos grandes. La voz se usa para el detalle.
- Más predecible y no depende del reconocimiento de voz.

### 9.1 Evaluación comparativa

Escala de 1 (malo) a 5 (excelente) según los criterios de selección de la Lección 7.

| Criterio | Peso | A. Semáforo + PTT | B. Manos libres total | C. Tarjetas de riesgo |
| :--- | :---: | :---: | :---: | :---: |
| Seguridad (prevención de errores) | 25 % | 4 | 2 (falsas activaciones con ruido) | 5 |
| Eficacia (cubre todos los riesgos) | 15 % | 5 (lenguaje libre) | 5 | 3 (solo 6 tipos) |
| Eficiencia (tiempo por reporte) | 15 % | 5 | 4 (diálogo más largo) | 3 (varios toques con guantes) |
| Facilidad de aprendizaje | 10 % | 5 | 3 (modelo mental difuso) | 5 |
| Memorabilidad | 10 % | 5 | 3 | 4 |
| Robustez al ruido | 10 % | 4 | 1 | 5 |
| Accesibilidad (discapacidades de §2.3) | 10 % | 4 | 2 (depende casi solo del audio: falla con hipoacusia) | 4 (difícil para baja visión) |
| Batería y privacidad | 5 % | 5 | 1 (micrófono siempre abierto) | 5 |
| **Total ponderado** | 100 % | **4.55** | **2.70** | **4.20** |

**Seis sombreros (resumen):**
- ⚪ *Blanco (hechos):* el ruido de 85–100 dB degrada el STT continuo. El *push-to-talk* mejora la relación señal/ruido.
- 🔴 *Rojo (emociones):* B se siente "mágica", pero genera desconfianza ("¿me está escuchando todo el día?").
- ⚫ *Negro (riesgos):* B tiene falsas activaciones y problemas de privacidad. C limita lo que se puede reportar.
- 🟡 *Amarillo (beneficios):* A combina la libertad del lenguaje natural con el control explícito del usuario.
- 🟢 *Verde (creatividad):* usar C como **modo de respaldo** dentro de A, para mudez, fallo de voz o ruido extremo.
- 🔵 *Azul (decisión):* se elige **A como diseño óptimo**, con la cuadrícula de C como alternativa accesible y la palabra de activación de B como opción desactivada por defecto.

---

## 10. Diseño óptimo de fidelidad media

### 10.1 Inventario de pantallas

Interfaz: 📱 = celular (prioritaria), 💻 = desktop.

| ID | Pantalla | Usuario | Interfaz | Contenido principal |
| :--- | :--- | :--- | :--- | :--- |
| P00 | Consentimiento y bienvenida (primer uso) | Operario | 📱 | Qué hace la app, que es una IA y que el audio no se guarda. Botón "Acepto". |
| P01 | Inicio de turno (PIN / QR) | Todos | 📱 💻 | Teclado numérico gigante, escaneo QR, selección de zona y turno confirmada por voz. |
| P02 | Principal: Toca para hablar | Operario | 📱 | Botón gigante, zona y turno, estado de red, Ayuda y Emergencia. |
| P03 | Escuchando / procesando | Operario | 📱 | Borde pulsante, transcripción en vivo y "Procesando…". |
| P04 | Semáforo + resumen | Operario | 📱 | Pantalla completa del color con forma y texto, resumen, protocolo (≤ 3 pasos) y botones Enviar / Corregir / Cancelar. |
| P04b | Aclaración | Operario | 📱 | "¿En qué zona?" con opciones de zona en botones grandes. |
| P05 | Enviado + reconocimiento | Operario | 📱 | Check animado, "Deshacer (10 s)", mensaje de reconocimiento y racha. |
| P06 | Emergencia | Operario | 📱 | Rojo intermitente, "AYUDA EN CAMINO", instrucciones de autoprotección y estado de recepción. |
| P07 | Mis reportes | Operario | 📱 | Lista de tarjetas con estado (enviado, recibido, en atención, cerrado). |
| P08 | Ayuda contextual | Operario | 📱 | "Puedes decir…" con 3 ejemplos y la cuadrícula de tarjetas de riesgo (modo C). |
| P09 | Perfil y preferencias | Operario | 📱 | Voz (velocidad y volumen), tema, vocabulario aprendido, insignias y anónimo por defecto. |
| S01 | Dashboard del turno | Supervisor | 📱 compacto · 💻 completo | Contadores, alertas con las de peligro primero y por fecha, filtros y estado de la sala (quién está conectado). |
| S02 | Alerta entrante (*overlay*) | Supervisor | 📱 💻 | Tarjeta grande de severidad con botón "Recibido". |
| S03 | Detalle del reporte | Supervisor | 📱 💻 | Datos, transcripción, etiqueta "Sugerido por IA", cambiar severidad, asignar, cerrar y "Reconocer". |
| H01 | Indicadores y exportación | HSE | 💻 📱 | Gráficos por zona, tipo y turno, y exportación CSV. |
| H02 | Protocolos y vocabulario | HSE | 💻 | CRUD del catálogo. |

### 10.2 Diagrama de interacciones entre pantallas

```mermaid
flowchart TD
    P00[P00 Consentimiento] --> P01[P01 Inicio de turno PIN/QR]
    P01 -->|rol operario| P02[P02 Toca para hablar]
    P01 -->|rol supervisor| S01[S01 Dashboard del turno]
    P01 -->|rol HSE| H01[H01 Indicadores]

    P02 -->|tocar botón / palabra de activación| P03[P03 Escuchando y procesando]
    P02 -->|mantener EMERGENCIA 2 s o decir 'emergencia'| P06[P06 Emergencia]
    P02 -->|'ayuda' o botón ?| P08[P08 Ayuda contextual]
    P02 -->|'mis reportes'| P07[P07 Mis reportes]
    P02 -->|ícono perfil| P09[P09 Perfil]

    P03 -->|LLM detecta emergencia| P06
    P03 -->|faltan datos| P04b[P04b Aclaración]
    P04b --> P04
    P03 -->|reporte estructurado| P04[P04 Semáforo y resumen]

    P04 -->|'sí, enviar'| P05[P05 Enviado y reconocimiento]
    P04 -->|'corregir ...'| P04
    P04 -->|'cancelar'| P02
    P05 -->|'deshacer' antes de 10 s| P02
    P05 -->|timeout| P02

    P08 -->|elige tarjeta de riesgo| P03
    P08 --> P02
    P07 --> P02
    P09 --> P02
    P06 -->|supervisor confirma| P02

    P05 -. alerta WebSocket .-> S02[S02 Alerta entrante]
    P06 -. alerta roja .-> S02
    S02 -->|Recibido| S03[S03 Detalle del reporte]
    S01 --> S03
    S03 -->|asignar / cerrar / reconocer| S01
    S03 -. acuse al operario .-> P07

    H01 --> H02[H02 Protocolos y vocabulario]
    H02 --> H01
```

### 10.3 Simulación completa del flujo (*walkthrough*)

**Flujo 1 – Reporte normal con corrección (camino feliz + reparación)**

| Paso | Actor | Acción | Respuesta del sistema (visual / audio / háptica) | Pantalla |
| :---: | :--- | :--- | :--- | :---: |
| 1 | Rubén | Abre la app (PWA instalada) | "Hola Rubén, turno día, zona 3." El saludo también se muestra como texto. | P02 |
| 2 | Rubén | Toca el botón con la palma | Bip de apertura y borde amarillo pulsante "Escuchando…" | P03 |
| 3 | Rubén | "Reporto derrame de aceite cerca del chute, zona 4" | Transcripción en vivo | P03 |
| 4 | Rubén | Toca el botón otra vez | Bip de cierre y "Procesando…" con animación (≤ 4 s) | P03 |
| 5 | Sistema | El LLM devuelve {tipo: derrame, zona: 4, severidad: media, protocolo: P-DER-01} | Pantalla ámbar con **triángulo "!"** y "PRECAUCIÓN". TTS: *"Derrame de aceite en zona 4, cerca del chute. Severidad media. Señaliza el área y avisa a limpieza. ¿Lo envío?"* | P04 |
| 6 | Rubén | "Corregir, la zona es 3" | Solo cambia la zona (resaltada). TTS: *"Listo, zona 3. ¿Lo envío?"* | P04 |
| 7 | Rubén | "Sí" | Check animado, doble vibración y TTS: *"Enviado. Gracias, Rubén, es tu quinto reporte esta semana."* Botón "Deshacer (10 s)". | P05 |
| 8 | Sistema | Emite `report:new` a la sala zona-3-día | Tarjeta ámbar en la parte superior del dashboard con sonido suave | S02 |
| 9 | Lucía | Toca "Recibido" y luego "Asignar a cuadrilla de limpieza" | Estado: En atención. Evento guardado. | S03 |
| 10 | Sistema | Acuse al operario | Vibración y TTS: *"Lucía recibió tu reporte y asignó limpieza."* | P02 / P07 |
| 11 | Lucía | Cierra el reporte y presiona "Reconocer" | Estado: Cerrado. Rubén gana la insignia "Ojo de halcón". | S01 / P09 |

**Flujo 2 – Emergencia**

| Paso | Actor | Acción | Respuesta | Pantalla |
| :---: | :--- | :--- | :--- | :---: |
| 1 | Rubén | Mantiene presionado "EMERGENCIA" 2 s (o dice "¡Emergencia, compañero atrapado en zona 3!") | Barra de progreso circular de 2 s para evitar activaciones accidentales | P02 |
| 2 | Sistema | Envía la alerta roja sin confirmación a la sala y la brigada | Pantalla roja con **octágono ✕** y "AYUDA EN CAMINO". Vibración larga. TTS calmado: *"Alerta enviada. Primero ponte a salvo. No muevas al herido."* | P06 |
| 3 | Lucía y brigada | Reciben un *overlay* rojo a pantalla completa con sonido de alarma | "Recibido" obligatorio | S02 |
| 4 | Sistema | Acuse | TTS a Rubén: *"Lucía y la brigada recibieron la alerta."* | P06 |

**Flujo 3 – Sin conexión (interior mina)**

| Paso | Acción | Respuesta |
| :---: | :--- | :--- |
| 1 | Rubén reporta sin señal | El STT local o el texto se guardan en IndexedDB. Un clasificador por reglas asigna la severidad provisional. |
| 2 | Se muestra el semáforo | Con la etiqueta "Pendiente de envío ⏳" y el TTS: *"Sin señal. Lo guardé y lo envío apenas haya conexión."* |
| 3 | Recupera señal | El *service worker* sincroniza, el LLM reclasifica y se notifica al supervisor. Vibración + *"Tu reporte ya fue enviado."* |

**Flujo 4 – Ayuda contextual y modo tarjetas (usuario sin voz o con ruido extremo)**

| Paso | Acción | Respuesta |
| :---: | :--- | :--- |
| 1 | Toca "?" o dice "ayuda" | P08: *"Puedes decir: 'reporto derrame en zona 3', 'emergencia', 'qué pasó con mi reporte'."* Debajo, la cuadrícula de 6 tarjetas de riesgo. |
| 2 | Toca la tarjeta "Derrumbe" | Pide la zona con botones grandes (P04b). |
| 3 | Elige "Zona 3" | P04 en rojo. Confirmación con un toque. |

> **Prototipo navegable:** el prototipo de fidelidad media se construye en Figma (o como prototipo HTML en el repositorio) siguiendo este inventario y estos flujos. El video de la sustentación graba los flujos 1 y 2 de principio a fin.

---

## 11. Diagrama de Gantt

> Fechas tentativas tomando como inicio el 16/11/2026. Ajustar según el calendario oficial del curso y la fecha exacta de entrega de la PC2.

```mermaid
gantt
    title SafeMine Hands-Free – Plan del proyecto
    dateFormat  YYYY-MM-DD
    axisFormat  %d/%m

    section 1. Análisis (PC2)
    Estudio del problema y marco teórico      :done,    a1, 2026-11-16, 4d
    Stakeholders, personas y PACT             :active,  a2, 2026-11-20, 5d
    RF, RNF e historias de usuario            :active,  a3, 2026-11-23, 5d
    Matriz de trazabilidad                    :         a4, after a3, 2d
    Sistemas similares y criterios usabilidad :         a5, 2026-11-25, 3d

    section 2. Diseño (PC2)
    3 alternativas de diseño (bocetos)        :         d1, 2026-11-27, 4d
    Evaluación y selección (6 sombreros)      :         d2, after d1, 2d
    Prototipo fidelidad media + diagrama      :         d3, after d2, 5d
    Simulación del flujo y video              :         d4, after d3, 3d
    Entrega PC2                               :milestone, m1, after d4, 0d

    section 3. Construcción (MVP)
    Arquitectura y repositorio base           :         c1, after m1, 3d
    Interfaz celular + módulo de voz (prioridad) :      c2, after c1, 10d
    Interfaz desktop (dashboard, HSE)         :         c7, after c2, 4d
    Backend API, salas WebSocket, BD          :         c3, after c1, 10d
    Capa LLM (adaptadores + esquemas)         :         c4, after c1, 7d
    Personalización y diseño emocional        :         c5, after c4, 6d
    Datos simulados y dashboard               :         c6, after c3, 5d
    Telemetría conversacional                 :         c8, after c3, 3d

    section PC3 (avance 80 %)
    Evaluación formativa (heurística + axe)   :         p1, after c2, 2d
    Informe PC3, capturas y video             :         p2, after c5, 2d
    Entrega PC3                               :milestone, m3, after p2, 0d

    section 4. Evaluación
    Pruebas de usabilidad (plan DECIDE)       :         e1, after c6, 5d
    Iteración de mejoras                      :         e2, after e1, 5d
    Documentación final, README, C4, LICENSE  :         e3, after e2, 3d
    Entrega final                             :milestone, m2, after e3, 0d
```

| Fase | Responsable sugerido |
| :--- | :--- |
| Análisis de usuarios, PACT y requerimientos | _Integrante 1_ |
| Alternativas, prototipo y simulación | _Integrante 2_ |
| Arquitectura, LLM y backend | _Integrante 3_ |
| Frontend PWA: interfaz celular (prioridad), interfaz desktop y voz | _Integrante 1 / 2_ |
| Evaluación y documentación | Todos |

---

## 12. Referencias

1. Sharp, H., Rogers, Y., Preece, J. *Interaction Design: Beyond Human-Computer Interaction*. Wiley, 2015.
2. Benyon, D. *Designing Interactive Systems: People, Activities, Contexts, Technologies*. Pearson, 2014 (cap. 2: PACT).
3. Norman, D. A. *Emotional Design: Why We Love (or Hate) Everyday Things*. Basic Books, 2004.
4. Norman, D. A. *The Design of Everyday Things*. Basic Books, 2002.
5. Nielsen, J. *Usability Engineering*. Morgan Kaufmann, 1993.
6. ISO 9241-11:2018 *Ergonomics of human-system interaction – Usability: Definitions and concepts*.
7. W3C. *Web Content Accessibility Guidelines (WCAG) 2.2*.
8. Eason, K. *Information Technology and Organisational Change*. Taylor & Francis, 1987.
9. Ley N.º 29783, Ley de Seguridad y Salud en el Trabajo (Perú).
10. D.S. N.º 024-2016-EM, Reglamento de Seguridad y Salud Ocupacional en Minería (Perú).
11. D.S. N.º 011-2019-TR, Reglamento de Seguridad y Salud en el Trabajo para el Sector Construcción (Perú).
12. Lecciones 1–7 del curso CC451, Prof. Ciro Núñez Iturri.
