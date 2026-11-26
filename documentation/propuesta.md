## Marco común (aplica a TODOS los proyectos)
- Interfaz : GUI no convencional
- Voz: por ejemplo con: Web Speech API, Whisper (local o API) y TTS (Piper, Web
Speech o ElevenLabs).
- LLM: puede ser con API remota (Claude u otros) o local (Ollama con
Llama/Qwen/Gemma/Mistral). Se recomienda una capa de abstracción para
cambiar de proveedor.
- Plataforma: PWA Por ejemplo con: (React/Svelte/Vue), Flutter, React Native o
Electron.
- Personalización continua: perfil de usuario persistente que se actualiza con el uso (preferencias, ritmo, errores, emociones declaradas o inferidas).
- Ayuda contextual
- Multiusuario: backend ligero p.ej: (Supabase, Firebase o WebSockets) con salas, compartición o colaboración.
- Diseño emocional: niveles visceral, conductual y reflexivo de Norman, con microinteracciones, tono del asistente y retroalimentación afectiva.
- Entrega: repositorio github con README, Docuentos entregables, documentacion
técnica completa de la arquitectura y modulos, guía de instalación, licencia
MIT/Apache/GPL y datos simulados incluidos.

## Tema 18: SafeMine Hands-Free: reporte de riesgos en minería o construcción
- Problema: los operarios no pueden usar pantallas con guantes y cascos.
- GUI no convencional: semáforo gigante de alto contraste, pensado para pantalla de bolsillo, con uso casi exclusivo de voz.
- Voz: "Reporto derrame de aceite en zona 3".
- LLM: estructura el reporte, clasifica la severidad y sugiere protocolos.
- Personalización: vocabulario técnico del área y turno.
- Multiusuario: el supervisor recibe alertas y confirma acciones.
- Emocional: refuerzo de cultura de seguridad, con reconocimiento positivo.
- MVP: reportes simulados y dashboard
---

# SafeMine Hands-Free – Historias de usuario y casos de uso

> Las IDs de requerimientos (RF / RNF) corresponden al informe [`requerimentos/informe-avance-pc2.md`](requerimentos/informe-avance-pc2.md), §4.
> Prioridad MoSCoW: **M** = Must, **S** = Should, **C** = Could. Estimación en puntos de historia (Fibonacci).

## Historias de usuario

### Épica E1 – Reporte por voz (operario)

#### HU-01 – Iniciar turno y unirme a mi sala
**Como** operario, **quiero** iniciar mi turno con mi PIN o con el QR de mi fotocheck, **para** quedar conectado a la sala de mi zona sin tener que escribir.
- **Prioridad:** M · **Estimación:** 3 · **Requerimientos:** RF-01, RF-13, RNF-07, RNF-09, RNF-13
- **Criterios de aceptación:**
  1. **Dado** que es mi primer uso, **cuando** abro la app, **entonces** veo la pantalla de consentimiento (qué datos se guardan, que el audio no se almacena y que hay una IA) y solo continúo si acepto.
  2. **Dado** un PIN válido de 4 dígitos, **cuando** lo ingreso en el teclado gigante, **entonces** entro en ≤ 10 s y escucho "Hola {nombre}, turno {turno}, zona {zona}".
  3. **Dado** que me equivoco 3 veces de PIN, **cuando** falla el tercer intento, **entonces** se ofrece el escaneo de QR y se bloquea el PIN 1 minuto, con un mensaje amable y sin la palabra "error".
  4. **Dado** que mi perfil tiene zona y turno, **cuando** inicio sesión, **entonces** quedo unido automáticamente a la sala `zona-turno`, y puedo cambiar de zona diciendo "estoy en zona 4".

#### HU-02 – Reportar un riesgo hablando
**Como** operario con guantes, **quiero** reportar un riesgo manteniendo presionado un botón gigante y hablando, **para** no tener que quitarme los guantes ni escribir.
- **Prioridad:** M · **Estimación:** 5 · **Requerimientos:** RF-03, RF-04, RNF-01, RNF-04, RNF-16
- **Criterios de aceptación:**
  1. **Dado** que estoy en la pantalla principal, **cuando** mantengo presionado el botón (≥ 50 % de la pantalla) o el botón físico de volumen, **entonces** suena un bip, vibra una vez (patrón corto = escuchando) y el borde pulsa con el texto "Escuchando…" en ≤ 300 ms.
  2. **Dado** que estoy hablando, **cuando** el sistema reconoce palabras, **entonces** la transcripción aparece en vivo en letra grande.
  3. **Dado** que suelto el botón, **cuando** hay al menos 1 s de audio, **entonces** se cierra el micrófono con otro bip y se muestra "Procesando…".
  4. **Dado** que solté el botón por accidente (< 1 s), **cuando** no hay voz, **entonces** no se crea ningún reporte y escucho "Mantén presionado mientras hablas".
  5. **Dado** un ruido de fondo de 85 dB, **cuando** reporto una de las 30 frases de prueba, **entonces** la tasa de error de palabras es ≤ 15 %.

#### HU-03 – Que el sistema entienda y ordene mi reporte
**Como** operario, **quiero** hablar con mis propias palabras y que el sistema arme el reporte, **para** no tener que recordar campos ni códigos.
- **Prioridad:** M · **Estimación:** 8 · **Requerimientos:** RF-05, RNF-05, RNF-18
- **Criterios de aceptación:**
  1. **Dado** el texto "reporto derrame de aceite en zona 3 cerca del chute", **cuando** se procesa, **entonces** se obtiene un JSON válido con `tipo=derrame`, `zona=3`, `ubicacion="chute"` y una `descripcion`.
  2. **Dado** que no mencioné la zona, **cuando** se procesa, **entonces** el asistente pregunta "¿En qué zona?" y muestra las zonas como botones grandes (P04b).
  3. **Dado** que el LLM devuelve una respuesta que no cumple el esquema, **cuando** falla la validación, **entonces** se reintenta 1 vez y, si vuelve a fallar, se usa el clasificador por reglas y el reporte se marca "clasificación provisional".
  4. **Dado** un reporte normal, **cuando** suelto el botón, **entonces** el resultado aparece en ≤ 4 s (p90).

#### HU-04 – Ver un semáforo gigante con la severidad
**Como** operario, **quiero** ver la severidad como un semáforo a pantalla completa, **para** entender de un vistazo qué tan grave es, incluso con lentes sucios o sol directo.
- **Prioridad:** M · **Estimación:** 3 · **Requerimientos:** RF-06, RNF-02, RNF-03, RNF-11
- **Criterios de aceptación:**
  1. **Dado** un reporte clasificado, **cuando** termina el procesamiento, **entonces** toda la pantalla toma el color de la severidad: verde con círculo ✓ "CONTROLADO", ámbar con triángulo ! "PRECAUCIÓN" o rojo con octágono ✕ "PELIGRO".
  2. **Dado** cualquier estado, **cuando** se muestra, **entonces** el texto de estado mide ≥ 32 pt y el contraste es ≥ 7:1.
  3. **Dado** un simulador de deuteranopía o protanopía, **cuando** se ven los 3 estados, **entonces** son distinguibles por la forma y el texto.
  4. **Dado** que la clasificación la hizo la IA, **cuando** se muestra, **entonces** aparece la etiqueta "Sugerido por IA".

#### HU-05 – Recibir el protocolo a seguir
**Como** operario, **quiero** que me digan qué hacer de inmediato según el riesgo, **para** actuar con seguridad mientras llega el supervisor.
- **Prioridad:** M · **Estimación:** 3 · **Requerimientos:** RF-07, RNF-18
- **Criterios de aceptación:**
  1. **Dado** un tipo de riesgo con protocolo en el catálogo, **cuando** se muestra el semáforo, **entonces** se leen como máximo 3 pasos cortos del protocolo.
  2. **Dado** un tipo de riesgo sin protocolo en el catálogo, **cuando** se clasifica, **entonces** se da la instrucción genérica "Aléjate del peligro y espera al supervisor" y nunca un protocolo inventado.
  3. **Dado** que digo "más detalles", **cuando** estoy en P04, **entonces** se leen los pasos restantes (respuesta jerárquica).

#### HU-06 – Escuchar el resumen y confirmar o corregir por voz
**Como** operario, **quiero** escuchar lo que entendió el sistema y confirmarlo o corregirlo hablando, **para** estar seguro de que el reporte es correcto antes de enviarlo.
- **Prioridad:** M · **Estimación:** 5 · **Requerimientos:** RF-08, RF-09
- **Criterios de aceptación:**
  1. **Dado** un reporte clasificado, **cuando** se muestra P04, **entonces** el TTS lee "tipo + zona + severidad + protocolo + ¿Lo envío?" y el mismo resumen se muestra como texto en pantalla (para usuarios con hipoacusia).
  2. **Dado** que digo "sí", "envía" o "confirmo", o toco "Enviar", **cuando** el sistema lo reconoce, **entonces** se envía el reporte con doble vibración (patrón = enviado) y check animado.
  3. **Dado** que digo "corregir, la zona es 4", **cuando** se procesa, **entonces** solo cambia el campo zona, se resalta y se vuelve a pedir confirmación.
  4. **Dado** que digo "cancelar", **cuando** estoy en P04, **entonces** se descarta el reporte y vuelvo a P02 con el mensaje "Reporte descartado".
  5. **Dado** que no respondo en 15 s, **cuando** vence el tiempo, **entonces** el sistema repregunta 1 vez y luego deja el reporte como borrador (no lo envía solo, salvo si es rojo).

#### HU-07 – Reportar una emergencia con una sola palabra
**Como** operario en una emergencia, **quiero** pedir ayuda diciendo "emergencia" o manteniendo presionado un botón, **para** que el supervisor y la brigada lleguen lo antes posible.
- **Prioridad:** M · **Estimación:** 5 · **Requerimientos:** RF-10, RF-11, RNF-05
- **Criterios de aceptación:**
  1. **Dado** que mantengo presionado "EMERGENCIA" 2 s, **cuando** se completa el anillo de progreso, **entonces** se envía una alerta roja sin pedir confirmación.
  2. **Dado** que suelto antes de 2 s, **cuando** no se completa el anillo, **entonces** no se envía nada (prevención de activación accidental).
  3. **Dado** que digo "emergencia" en cualquier reporte, o que el LLM clasifica el reporte como emergencia, **cuando** se procesa, **entonces** se trata como alerta roja inmediata.
  4. **Dado** una alerta roja, **cuando** se envía, **entonces** el supervisor y la brigada la reciben en ≤ 2 s como *overlay* a pantalla completa con alarma.
  5. **Dado** que la alerta fue enviada, **cuando** estoy en P06, **entonces** escucho en tono calmado una instrucción de autoprotección y luego quién recibió la alerta.

#### HU-08 – Deshacer un envío equivocado
**Como** operario, **quiero** poder deshacer un reporte recién enviado, **para** corregir un error sin generar una falsa alarma.
- **Prioridad:** S · **Estimación:** 2 · **Requerimientos:** RF-25
- **Criterios de aceptación:**
  1. **Dado** que acabo de enviar un reporte no rojo, **cuando** digo "cancelar" o toco "Deshacer" antes de 10 s, **entonces** el reporte se anula y desaparece del dashboard del supervisor.
  2. **Dado** que pasaron 10 s, **cuando** quiero anularlo, **entonces** debo pedirlo al supervisor y el reporte queda en el historial (trazabilidad).
  3. **Dado** un reporte rojo de emergencia, **cuando** intento deshacerlo, **entonces** solo puedo marcarlo como "falsa alarma" y el supervisor lo ve con esa nota.

#### HU-09 – Saber qué pasó con mi reporte
**Como** operario, **quiero** saber si mi reporte fue recibido y atendido, **para** sentir que reportar sirve de algo.
- **Prioridad:** S · **Estimación:** 3 · **Requerimientos:** RF-12, RF-15
- **Criterios de aceptación:**
  1. **Dado** que el supervisor cambia el estado de mi reporte, **cuando** ocurre el cambio, **entonces** recibo vibración + voz: "{Supervisor} recibió / asignó / cerró tu reporte de {tipo}".
  2. **Dado** que digo "¿qué pasó con mi reporte?", **cuando** se procesa, **entonces** se lee el estado del último reporte.
  3. **Dado** que abro "Mis reportes", **cuando** cargo la lista, **entonces** veo tarjetas con color, tipo, zona, hora y estado.

#### HU-10 – Reportar sin señal
**Como** operario de interior mina, **quiero** poder reportar aunque no haya señal, **para** no perder el reporte ni tener que recordarlo después.
- **Prioridad:** S · **Estimación:** 8 · **Requerimientos:** RF-20, RNF-06
- **Criterios de aceptación:**
  1. **Dado** que no hay conexión, **cuando** abro la PWA, **entonces** la app carga desde la caché y muestra el indicador "Sin señal".
  2. **Dado** que no hay conexión, **cuando** reporto, **entonces** el reporte se guarda localmente con una severidad provisional por reglas y la etiqueta "Pendiente de envío".
  3. **Dado** que vuelve la conexión, **cuando** pasan ≤ 10 s, **entonces** los reportes se sincronizan en orden, el LLM los reclasifica y recibo "Tu reporte ya fue enviado".

### Épica E2 – Personalización y diseño emocional

#### HU-11 – Que el asistente aprenda mi vocabulario
**Como** operario, **quiero** que el asistente aprenda las palabras de mi área y mis correcciones, **para** no tener que repetir ni corregir lo mismo cada vez.
- **Prioridad:** M · **Estimación:** 5 · **Requerimientos:** RF-16, RNF-12
- **Criterios de aceptación:**
  1. **Dado** que corrijo el mismo término 2 veces (por ejemplo, "chute" transcrito como "chut"), **cuando** ocurre la segunda corrección, **entonces** el término se agrega a mi vocabulario personal.
  2. **Dado** mi vocabulario personal y el de mi área, **cuando** se procesa un reporte, **entonces** se envían como contexto al LLM y a las pistas del STT.
  3. **Dado** que hablo rápido (palabras por minuto mayores al promedio), **cuando** se actualiza el perfil, **entonces** se ajusta el tiempo de silencio antes de cerrar el micrófono (en modo palabra de activación).
  4. **Dado** que abro mi perfil, **cuando** veo "Lo que aprendí de ti", **entonces** puedo ver y borrar los términos aprendidos (transparencia y control).

#### HU-12 – Que el asistente se adapte a cómo me siento
**Como** operario, **quiero** que el asistente note si estoy nervioso o apurado y me hable de forma más breve y calmada, **para** no sentirme más presionado.
- **Prioridad:** S · **Estimación:** 5 · **Requerimientos:** RF-17, RNF-10, RNF-09
- **Criterios de aceptación:**
  1. **Dado** que digo "estoy nervioso" o "estoy apurado", **cuando** se procesa, **entonces** se registra la emoción declarada y las siguientes respuestas son más cortas y con voz más lenta.
  2. **Dado** que el LLM infiere estrés (repeticiones, palabras de miedo), **cuando** el reporte es ámbar o rojo, **entonces** se antepone "Primero ponte a salvo".
  3. **Dado** cualquier mensaje del asistente, **cuando** se revisa, **entonces** no usa términos culpabilizadores ni condescendientes.
  4. **Dado** que desactivo "adaptar a mi estado de ánimo" en el perfil, **cuando** reporto, **entonces** no se registra ni infiere ninguna emoción.

#### HU-13 – Recibir reconocimiento por reportar
**Como** operario, **quiero** recibir un reconocimiento cuando reporto, **para** sentir que cuidar a mi equipo es valorado y no castigado.
- **Prioridad:** M · **Estimación:** 3 · **Requerimientos:** RF-18
- **Criterios de aceptación:**
  1. **Dado** que confirmo un reporte, **cuando** se envía, **entonces** escucho un agradecimiento personalizado y variado (no siempre la misma frase).
  2. **Dado** que completo 5 reportes en una semana, **cuando** se envía el quinto, **entonces** recibo la insignia "Ojo de halcón" con una microanimación.
  3. **Dado** que termina mi turno, **cuando** cierro sesión, **entonces** escucho un resumen reflexivo ("Hoy tus 2 reportes ayudaron a cerrar 1 riesgo").
  4. **Dado** que no reporté nada en la semana, **cuando** abro la app, **entonces** no recibo mensajes de culpa ni pierdo nada visible.

#### HU-14 – Pedir ayuda por voz
**Como** operario nuevo, **quiero** preguntar "¿qué puedo decir?", **para** aprender a usar la app sin leer un manual.
- **Prioridad:** M · **Estimación:** 2 · **Requerimientos:** RF-19
- **Criterios de aceptación:**
  1. **Dado** que digo "ayuda" o toco "?", **cuando** estoy en cualquier pantalla, **entonces** se leen 3 ejemplos de comandos válidos para esa pantalla.
  2. **Dado** que estoy en P08, **cuando** veo la pantalla, **entonces** aparece la cuadrícula de 6 tarjetas de riesgo como alternativa táctil.
  3. **Dado** que el sistema no entiende un comando 2 veces seguidas, **cuando** ocurre la segunda falla, **entonces** ofrece la ayuda automáticamente.

#### HU-24 – Personalizar voz y tema
**Como** operario con hipoacusia leve, **quiero** ajustar el volumen y la velocidad de la voz y el tema de la pantalla, **para** entender las respuestas en mi entorno.
- **Prioridad:** M · **Estimación:** 2 · **Requerimientos:** RF-02, RNF-03
- **Criterios de aceptación:**
  1. **Dado** que estoy en el perfil, **cuando** cambio la velocidad (0.8×–1.3×), el volumen o el tema (oscuro, claro, sol directo), **entonces** el cambio se aplica de inmediato y se guarda en el servidor.
  2. **Dado** que inicio sesión en otro dispositivo, **cuando** entro, **entonces** se cargan mis preferencias.
  3. **Dado** que digo "habla más lento", **cuando** se procesa, **entonces** se reduce la velocidad 0.1× y se confirma por voz.

#### HU-23 – Reportar de forma anónima
**Como** operario, **quiero** reportar sin que mis compañeros sepan que fui yo, **para** evitar presiones del grupo.
- **Prioridad:** C · **Estimación:** 3 · **Requerimientos:** RF-27, RNF-09
- **Criterios de aceptación:**
  1. **Dado** que digo "reporte anónimo" o activo el modo anónimo, **cuando** envío, **entonces** la sala y el supervisor ven "Operario anónimo".
  2. **Dado** un reporte anónimo, **cuando** el ingeniero HSE lo abre, **entonces** sí ve la identidad (por trazabilidad legal) y se le avisa de que es confidencial.

#### HU-25 – Adjuntar foto
**Como** operario, **quiero** adjuntar opcionalmente una foto, **para** que el supervisor vea la magnitud del riesgo.
- **Prioridad:** C · **Estimación:** 3 · **Requerimientos:** RF-22
- **Criterios de aceptación:**
  1. **Dado** que estoy en P05, **cuando** digo "foto" o toco el ícono de cámara, **entonces** se abre la cámara y la foto se asocia al reporte.
  2. **Dado** que no adjunto foto, **cuando** envío, **entonces** el reporte es igualmente válido.

### Épica E3 – Supervisión colaborativa (multiusuario)

#### HU-15 – Recibir alertas en tiempo real
**Como** supervisora de turno, **quiero** recibir al instante las alertas de mi sala ordenadas por severidad, **para** atender primero lo más grave.
- **Prioridad:** M · **Estimación:** 5 · **Requerimientos:** RF-11, RF-13, RNF-05, RNF-15
- **Criterios de aceptación:**
  1. **Dado** que un operario de mi sala confirma un reporte, **cuando** se envía, **entonces** aparece en mi dashboard en ≤ 2 s con un sonido según la severidad.
  2. **Dado** una alerta roja, **cuando** llega, **entonces** se muestra un *overlay* a pantalla completa que solo se cierra con "Recibido".
  3. **Dado** varias alertas abiertas, **cuando** veo el dashboard, **entonces** están ordenadas por rojo → ámbar → verde y luego por antigüedad.
  4. **Dado** que estoy en la sala, **cuando** veo el encabezado, **entonces** sé cuántos operarios están conectados (*awareness*).

#### HU-16 – Confirmar, asignar y cerrar acciones
**Como** supervisora, **quiero** confirmar la recepción, ajustar la severidad, asignar una acción correctiva y cerrar el reporte, **para** dejar trazabilidad y que el operario sepa que se atendió.
- **Prioridad:** M · **Estimación:** 5 · **Requerimientos:** RF-12, RNF-08, RNF-11
- **Criterios de aceptación:**
  1. **Dado** un reporte abierto, **cuando** toco "Recibido", "Asignar" (responsable + acción) o "Cerrar", **entonces** cambia el estado y se registra un evento con usuario y hora.
  2. **Dado** que la severidad sugerida por la IA es incorrecta, **cuando** la cambio, **entonces** se guarda la severidad final junto con la original (para medir la precisión del LLM).
  3. **Dado** cualquier cambio de estado, **cuando** se guarda, **entonces** el operario autor recibe el acuse.
  4. **Dado** un reporte, **cuando** intento borrarlo, **entonces** no es posible: solo se puede anular con motivo.

#### HU-17 – Ver un dashboard del turno
**Como** supervisora, **quiero** ver un resumen del turno, **para** saber de un vistazo cómo está mi zona.
- **Prioridad:** M · **Estimación:** 5 · **Requerimientos:** RF-14
- **Criterios de aceptación:**
  1. **Dado** que abro S01, **cuando** carga, **entonces** veo contadores por severidad y estado y la lista de alertas.
  2. **Dado** que aplico filtros de zona, tipo o estado, **cuando** los selecciono, **entonces** la lista se actualiza sin recargar.
  3. **Dado** que uso solo el teclado, **cuando** navego el dashboard, **entonces** todas las acciones son accesibles (WCAG 2.2 AA).

#### HU-18 – Reconocer a un operario
**Como** supervisora, **quiero** agradecer a un operario por su reporte, **para** reforzar la cultura de seguridad.
- **Prioridad:** S · **Estimación:** 2 · **Requerimientos:** RF-18
- **Criterios de aceptación:**
  1. **Dado** un reporte, **cuando** toco "Agradecer", **entonces** el operario recibe "{Supervisor} te agradece por tu reporte" por voz y vibración.
  2. **Dado** que un operario acumula agradecimientos, **cuando** veo su perfil, **entonces** veo sus insignias.

### Épica E4 – Gestión HSE, configuración y datos

#### HU-19 – Exportar e interpretar indicadores
**Como** ingeniero HSE, **quiero** ver indicadores por zona, tipo y turno y exportarlos a CSV, **para** presentarlos al comité de SST.
- **Prioridad:** S · **Estimación:** 5 · **Requerimientos:** RF-24
- **Criterios de aceptación:**
  1. **Dado** un rango de fechas, **cuando** abro H01, **entonces** veo gráficos de reportes por zona, tipo, severidad y tiempo medio de cierre.
  2. **Dado** que toco "Exportar CSV", **cuando** se descarga, **entonces** el archivo contiene todos los campos y eventos de los reportes del rango.

#### HU-20 – Administrar protocolos y vocabulario
**Como** ingeniero HSE, **quiero** mantener el catálogo de protocolos y el vocabulario técnico por área, **para** que el asistente sugiera solo protocolos aprobados.
- **Prioridad:** C · **Estimación:** 5 · **Requerimientos:** RF-26, RF-16
- **Criterios de aceptación:**
  1. **Dado** que estoy en H02, **cuando** creo, edito o desactivo un protocolo, **entonces** se usa en los siguientes reportes.
  2. **Dado** que agrego un término al vocabulario del área, **cuando** un operario de esa área reporta, **entonces** el término se envía como contexto.

#### HU-21 – Cambiar el proveedor de LLM
**Como** administrador, **quiero** cambiar el proveedor de LLM por configuración, **para** usar un modelo local cuando no haya internet o cuando cambien los costos.
- **Prioridad:** M · **Estimación:** 3 · **Requerimientos:** RF-23, RNF-14
- **Criterios de aceptación:**
  1. **Dado** `LLM_PROVIDER=anthropic|ollama|mock` en `.env`, **cuando** reinicio el servidor, **entonces** se usa ese proveedor sin cambiar el código de negocio.
  2. **Dado** que el proveedor no responde, **cuando** pasa el *timeout* (8 s), **entonces** se usa el clasificador por reglas y se registra el fallo.

#### HU-22 – Cargar datos simulados
**Como** miembro del equipo o evaluador, **quiero** cargar datos simulados con un comando, **para** demostrar la app sin una operación real.
- **Prioridad:** M · **Estimación:** 3 · **Requerimientos:** RF-21, RNF-17
- **Criterios de aceptación:**
  1. **Dado** el repositorio clonado, **cuando** ejecuto `npm run seed`, **entonces** se crean ≥ 10 usuarios (operarios, supervisores, HSE), 3 zonas, 2 turnos, ≥ 20 protocolos y ≥ 60 reportes con estados variados.
  2. **Dado** `npm run simulate`, **cuando** se ejecuta, **entonces** se generan reportes simulados en vivo cada N segundos hacia una sala, para demostrar el dashboard.

---

## Casos de uso

### Actores

| Actor | Tipo | Descripción |
| :--- | :--- | :--- |
| Operario | Primario | Trabajador de campo que reporta riesgos por voz. |
| Supervisor | Primario | Responsable del turno y la zona; recibe y gestiona alertas. |
| Ingeniero HSE | Secundario | Analiza indicadores y administra protocolos y vocabulario. |
| Brigada de emergencia | Secundario | Recibe alertas rojas. |
| Administrador | Rol técnico de soporte (no stakeholder) | Configura usuarios, zonas y proveedor de LLM. |
| Servicio LLM | Sistema externo | Estructura y clasifica reportes (Claude API, Ollama o *mock*). |
| Servicio STT/TTS | Sistema externo | Reconocimiento y síntesis de voz (Web Speech API o Whisper). |

### Diagrama de casos de uso

```mermaid
flowchart LR
    OP([Operario])
    SUP([Supervisor])
    HSE([Ingeniero HSE])
    BRI([Brigada])
    ADM([Administrador])
    LLM[[Servicio LLM]]
    VOZ[[Servicio STT/TTS]]

    subgraph SafeMine Hands-Free
        CU01((CU-01 Iniciar turno))
        CU02((CU-02 Reportar riesgo por voz))
        CU03((CU-03 Corregir reporte))
        CU04((CU-04 Reportar emergencia))
        CU05((CU-05 Consultar mis reportes))
        CU06((CU-06 Pedir ayuda contextual))
        CU07((CU-07 Gestionar alerta))
        CU08((CU-08 Reconocer operario))
        CU09((CU-09 Ver indicadores y exportar))
        CU10((CU-10 Administrar protocolos y vocabulario))
        CU11((CU-11 Configurar proveedor LLM))
        CU12((CU-12 Actualizar perfil personalizado))
        CU13((CU-13 Sincronizar reportes offline))
    end

    OP --- CU01 & CU02 & CU04 & CU05 & CU06
    CU02 -. include .-> CU12
    CU03 -. extend .-> CU02
    CU13 -. extend .-> CU02
    CU02 --- LLM
    CU02 --- VOZ
    CU04 --- BRI
    SUP --- CU01 & CU07 & CU08
    HSE --- CU09 & CU10
    ADM --- CU11
```

### CU-01 – Iniciar turno
| Campo | Detalle |
| :--- | :--- |
| Actores | Operario, Supervisor (principal); Servicio TTS |
| HU / RF | HU-01 / RF-01, RF-13 |
| Precondiciones | El usuario está registrado (datos simulados) y la PWA está instalada o abierta en HTTPS. |
| Disparador | El usuario abre la app al inicio del turno. |
| Flujo principal | 1. El sistema muestra P01 con el teclado gigante y la opción QR. 2. El usuario ingresa su PIN. 3. El sistema valida, emite el token y carga el perfil. 4. El sistema une al usuario a la sala `zona-turno`. 5. El TTS saluda con nombre, turno y zona. 6. Muestra P02 (operario) o S01 (supervisor). |
| Flujos alternos | **2a.** Escanea QR → paso 3. **3a.** PIN incorrecto → mensaje amable y nuevo intento; al 3.er fallo se sugiere QR y se bloquea el PIN 1 min. **4a.** El usuario dice "estoy en zona 4" → cambia de sala. **1a.** Primer uso → P00 consentimiento; si no acepta, no continúa. |
| Postcondiciones | Sesión activa, usuario conectado al WebSocket de su sala. |

### CU-02 – Reportar riesgo por voz
| Campo | Detalle |
| :--- | :--- |
| Actores | Operario (principal); Servicio STT/TTS, Servicio LLM, Supervisor (receptor) |
| HU / RF | HU-02 a HU-06, HU-13 / RF-03 a RF-08, RF-11, RF-16, RF-18 |
| Precondiciones | CU-01 completado. Permiso de micrófono concedido. |
| Disparador | El operario mantiene presionado el botón principal o el botón de volumen. |
| Flujo principal | 1. El sistema abre el micrófono y da retroalimentación (bip, vibración y borde pulsante). 2. El operario describe el riesgo. 3. El sistema transcribe en vivo. 4. El operario suelta el botón y el sistema cierra el micrófono. 5. El sistema envía al backend la transcripción + perfil (vocabulario, zona y emoción). 6. El backend solicita al LLM el JSON estructurado y lo valida con el esquema. 7. El backend asocia el protocolo del catálogo. 8. El sistema muestra el semáforo (P04) y el TTS lee el resumen. 9. El operario dice "sí". 10. El sistema guarda el reporte, emite `report:new` a la sala y muestra P05 con reconocimiento y "Deshacer (10 s)". 11. Se ejecuta CU-12 (actualizar perfil). |
| Flujos alternos | **4a.** Audio < 1 s → indicación "Mantén presionado mientras hablas"; fin. **6a.** Falta la zona → P04b pregunta la zona; continúa en 7. **6b.** JSON inválido → reintento; si vuelve a fallar, clasificador por reglas con "clasificación provisional". **6c.** El LLM detecta emergencia → CU-04. **9a.** "Corregir…" → CU-03. **9b.** "Cancelar" → se descarta y vuelve a P02. **9c.** Sin respuesta 15 s → repregunta y luego queda como borrador. **10a.** Sin conexión → CU-13. **10b.** "Deshacer" < 10 s → se anula y se retira del dashboard. |
| Postcondiciones | Reporte persistido en estado `ENVIADO`, alerta en la sala y perfil actualizado. |
| Reglas de negocio | Severidad: rojo = riesgo inminente para la vida o una emergencia; ámbar = riesgo que puede causar lesión si no se actúa en el turno; verde = condición menor u observación. El protocolo siempre sale del catálogo. |

### CU-03 – Corregir reporte
| Campo | Detalle |
| :--- | :--- |
| Actores | Operario; Servicio LLM |
| HU / RF | HU-06, HU-11 / RF-09, RF-16 |
| Precondiciones | Reporte en P04 sin enviar. |
| Flujo principal | 1. El operario dice "corregir, {campo} es {valor}". 2. El sistema identifica el campo y actualiza solo ese valor. 3. Resalta el campo cambiado y relee el resumen. 4. Registra la corrección en el perfil (para el vocabulario). 5. Vuelve al paso 9 de CU-02. |
| Flujos alternos | **2a.** No identifica el campo → pregunta "¿Qué quieres corregir: tipo, zona o descripción?" con botones grandes. |
| Postcondiciones | Reporte corregido pendiente de confirmación. |

### CU-04 – Reportar emergencia
| Campo | Detalle |
| :--- | :--- |
| Actores | Operario (principal); Supervisor, Brigada |
| HU / RF | HU-07 / RF-10, RF-11 |
| Precondiciones | Sesión activa. |
| Disparador | Mantener presionado "EMERGENCIA" 2 s, decir "emergencia" o que el LLM clasifique el reporte como emergencia. |
| Flujo principal | 1. El sistema muestra el anillo de progreso de 2 s. 2. Al completarse, crea un reporte rojo con la zona actual. 3. Emite `alert:emergency` a la sala y a la brigada. 4. Muestra P06 y da instrucciones de autoprotección por TTS. 5. Al recibir los acuses, informa quién recibió la alerta. 6. Si el operario habla después, se agrega la descripción al reporte. |
| Flujos alternos | **1a.** Suelta antes de 2 s → no se envía nada. **3a.** Sin conexión → se encola con máxima prioridad, se reintenta cada 3 s y se muestra "Busca a tu supervisor o usa la radio". **5a.** Nadie confirma en 30 s → se reenvía y se escala al siguiente supervisor de la lista. |
| Postcondiciones | Alerta roja activa hasta que el supervisor la cierre. |

### CU-05 – Consultar mis reportes
| Campo | Detalle |
| :--- | :--- |
| Actores | Operario |
| HU / RF | HU-09 / RF-15 |
| Flujo principal | 1. El operario dice "¿qué pasó con mi reporte?" o abre P07. 2. El sistema obtiene sus reportes. 3. Lee el estado del último reporte o muestra la lista de tarjetas. |
| Flujos alternos | **2a.** No tiene reportes → "Aún no tienes reportes este turno". |

### CU-06 – Pedir ayuda contextual
| Campo | Detalle |
| :--- | :--- |
| Actores | Operario |
| HU / RF | HU-14 / RF-19 |
| Flujo principal | 1. El operario dice "ayuda" o toca "?". 2. El sistema identifica la pantalla y el estado actual. 3. Lee 3 ejemplos de comandos para ese contexto. 4. Muestra P08 con la cuadrícula de tarjetas de riesgo. |
| Flujos alternos | **1a.** 2 comandos no entendidos seguidos → el sistema inicia la ayuda automáticamente. **4a.** El operario elige una tarjeta → CU-02 desde el paso 6 con el tipo preseleccionado. |

### CU-07 – Gestionar alerta (supervisor)
| Campo | Detalle |
| :--- | :--- |
| Actores | Supervisor (principal); Operario (receptor del acuse) |
| HU / RF | HU-15, HU-16, HU-17 / RF-11, RF-12, RF-14 |
| Precondiciones | Supervisor conectado a la sala. |
| Disparador | Llega el evento `report:new` o `alert:emergency`. |
| Flujo principal | 1. El sistema muestra la alerta (S02) con sonido según la severidad. 2. El supervisor toca "Recibido" → estado `RECIBIDO` y acuse al operario. 3. Abre el detalle (S03). 4. Asigna un responsable y una acción → `EN_ATENCION` y acuse. 5. Al resolverse, cierra el reporte con una nota → `CERRADO` y acuse. |
| Flujos alternos | **3a.** Cambia la severidad sugerida por la IA → se guardan la original y la final. **4a.** Anula el reporte (falsa alarma o duplicado) con motivo → `ANULADO`. **1a.** Alerta roja → *overlay* bloqueante hasta "Recibido". |
| Postcondiciones | Cada transición queda registrada en `report_events`. |

### CU-08 – Reconocer operario
| Campo | Detalle |
| :--- | :--- |
| Actores | Supervisor; Operario |
| HU / RF | HU-18 / RF-18 |
| Flujo principal | 1. En S03, el supervisor toca "Agradecer". 2. El sistema registra el reconocimiento y evalúa las insignias. 3. Notifica al operario por voz y vibración. |

### CU-09 – Ver indicadores y exportar
| Campo | Detalle |
| :--- | :--- |
| Actores | Ingeniero HSE |
| HU / RF | HU-19 / RF-24 |
| Flujo principal | 1. Abre H01. 2. Elige un rango de fechas y filtros. 3. El sistema muestra gráficos (por zona, tipo, severidad, tiempo de cierre y precisión de la IA). 4. Toca "Exportar CSV" y el sistema genera el archivo. |
| Flujos alternos | **3a.** Sin datos en el rango → mensaje "No hay reportes en estas fechas". |

### CU-10 – Administrar protocolos y vocabulario
| Campo | Detalle |
| :--- | :--- |
| Actores | Ingeniero HSE |
| HU / RF | HU-20 / RF-26, RF-16 |
| Flujo principal | 1. Abre H02. 2. Crea, edita o desactiva protocolos por tipo de riesgo (máximo 3 pasos de acción inmediata + detalle). 3. Agrega términos al vocabulario por área. 4. El sistema guarda y los aplica a los siguientes reportes. |

### CU-11 – Configurar proveedor LLM
| Campo | Detalle |
| :--- | :--- |
| Actores | Administrador |
| HU / RF | HU-21 / RF-23 |
| Flujo principal | 1. Edita `LLM_PROVIDER`, `LLM_MODEL` y las credenciales en `.env`. 2. Reinicia el servidor. 3. El sistema instancia el adaptador correspondiente y verifica la salud (`/api/health`). |
| Flujos alternos | **3a.** El proveedor no responde → se usa el *fallback* (clasificador por reglas) y se registra la advertencia. |

### CU-12 – Actualizar perfil personalizado (incluido en CU-02)
| Campo | Detalle |
| :--- | :--- |
| Actores | Sistema |
| HU / RF | HU-11, HU-12 / RF-16, RF-17 |
| Flujo principal | 1. Al finalizar un reporte, el sistema registra: correcciones, términos nuevos, duración y palabras por minuto, emoción declarada o inferida y hora. 2. Actualiza los contadores del perfil (racha, insignias, vocabulario con frecuencia ≥ 2, ritmo promedio). 3. Ajusta las preferencias derivadas (longitud de respuesta, velocidad de TTS sugerida). |
| Flujos alternos | **1a.** El usuario desactivó la adaptación emocional → no se registra la emoción. |

### CU-13 – Sincronizar reportes offline (extiende CU-02)
| Campo | Detalle |
| :--- | :--- |
| Actores | Sistema (*service worker*) |
| HU / RF | HU-10 / RF-20 |
| Flujo principal | 1. Sin red, el reporte se guarda en IndexedDB con una severidad provisional por reglas. 2. Al detectar conexión, el *service worker* envía la cola en orden (las emergencias primero). 3. El backend reclasifica con el LLM y emite las alertas. 4. Se notifica al operario: "Tu reporte ya fue enviado". |
| Flujos alternos | **2a.** El servidor rechaza un reporte (token vencido) → se pide iniciar sesión otra vez y se conserva la cola. |
