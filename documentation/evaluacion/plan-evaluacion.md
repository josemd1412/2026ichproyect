# SafeMine Hands-Free – Plan de evaluación

Aplica la Lección 12 (*Introducción a la evaluación*: marco DECIDE, tipos de evaluación, ética, validez) y la Lección 13 (*Evaluación UX con IA*: proceso híbrido IA + experto, fórmula de severidad, NASA-TLX, accesibilidad con *axe-core*, Fitts en nuevas modalidades).

> Las metas cuantitativas salen del informe: criterios de usabilidad §8.1 y RNF de §4.3 ([informe](../entregables/informe-avance-pc2.md)).
> Los formularios (guía del moderador, cuestionario demográfico, consentimiento, guía de notas con SUS y NASA-TLX, agradecimiento y ASQ/PSSUQ) son los materiales del curso adaptados a SafeMine: archivos `*_SafeMine.docx` en [`../MATERIALES/`](../MATERIALES/).

---

## 1. Dos momentos de evaluación

Según la Lección 12, la evaluación es iterativa y no solo se hace al final:

| Momento | Cuándo | Tipo | Para qué |
| :--- | :--- | :--- | :--- |
| **Formativa** (EVF en el [grafo](../grafo.md)) | Antes de la PC3, sobre los flujos del celular ya programados | Sin usuarios (expertos + IA) | Detectar y corregir problemas baratos antes de la demo al 80 % |
| **Sumativa** (EV1–EV5) | Después del MVP (Fase 4 del [roadmap](../roadmap.md)) | Con usuarios + pruebas técnicas | Medir los criterios de §8.1 y los RNF; alimentar la iteración |

---

## 2. Marco DECIDE

| Paso | Aplicación en SafeMine |
| :--- | :--- |
| **D – Determinar los objetivos** | 1) Verificar que un operario con guantes y ruido reporte un riesgo completo en ≤ 30 s. 2) Verificar que el supervisor reciba y gestione alertas a tiempo. 3) Validar la metáfora del semáforo y del *push-to-talk*. 4) Validar que el tono del asistente se perciba calmado y no punitivo. |
| **E – Explorar las preguntas** | ¿El operario entiende qué hacer en P02 sin ayuda? ¿Distingue los 3 estados del semáforo con daltonismo o sol directo? ¿Cuántos turnos necesita un reporte? ¿Dónde falla la conversación (ASR, LLM o lógica)? ¿El reconocimiento funciona igual para todos los acentos? ¿El supervisor confía en la severidad sugerida por la IA? |
| **C – Escoger los métodos** | Formativa: evaluación heurística (Nielsen + heurísticas VUI de la guía de voz), recorrido cognitivo (*cognitive walkthrough*) de los Flujos 1–4 y escaneo automático de accesibilidad (*axe-core*, Lighthouse). Sumativa: prueba de usabilidad en condiciones controladas con ruido grabado, SUS, NASA-TLX, telemetría conversacional y auditoría de sesgo del ASR. |
| **I – Identificar problemas prácticos** | Es difícil acceder a operarios reales → reclutar estudiantes y técnicos con perfil similar, y al menos 1–2 personas del rubro si es posible. Guantes de trabajo y audio de maquinaria a 85 dB para simular el contexto. Celulares Android de gama media. Cronograma de la Fase 4 (5 días). |
| **D – Decidir sobre la ética** | Consentimiento informado (material del curso) con objetivo, uso de datos, derecho a retirarse y anonimato. No se graba audio sin permiso explícito. Datos tratados según la Ley N.° 29733. Trato amable: se evalúa la app, no a la persona. |
| **E – Evaluar e interpretar** | Confiabilidad: mismas tareas y guion para todos. Validez: las métricas miden lo que dicen los criterios de §8.1. **Validez ecológica:** el laboratorio no tiene casco, polvo ni presión real; se mitiga con guantes, ruido grabado y tareas con tiempo. **Efecto Hawthorne:** los participantes rinden "mejor" al ser observados; se mitiga con observación discreta y telemetría automática. |

---

## 3. Métodos y su relación con los criterios

| Método | Tipo (Lección 12) | Mide | Criterio / RNF |
| :--- | :--- | :--- | :--- |
| Evaluación heurística (Nielsen + VUI) | Sin usuarios | Violaciones de principios | §8.2 |
| Recorrido cognitivo Flujos 1–4 | Sin usuarios | Golfos de ejecución y evaluación | §8.2 |
| Ley de Fitts y Hick (modelado) | Sin usuarios | Tamaño y distancia de los objetivos táctiles; número de opciones | RNF-01 |
| *axe-core* + Lighthouse | Sin usuarios (automático) | WCAG 2.2, contraste, instalable | RNF-02, RNF-03, RNF-13 |
| Prueba de usabilidad (5–8 participantes, 6 tareas) | Controlada con usuarios | Éxito, tiempo, errores | §8.1 |
| SUS y NASA-TLX | Consulta a usuarios | Satisfacción y carga cognitiva | §8.1 |
| ASQ (tras cada tarea) y PSSUQ (al final), Lewis 1995 | Consulta a usuarios | Satisfacción por escenario y del sistema (1–7, menor es mejor) | §8.1 (Satisfacción) |
| Telemetría conversacional | Análisis de *logs* | Turnos, fallos por etapa, latencias | RNF-05, RNF-19 |
| Auditoría de sesgo del ASR | Controlada | WER por acento y género | RNF-04, RNF-20 |
| Precisión de la IA vs experto | Sin usuarios | Coincidencia de severidad | RF-06 |

---

## 4. Proceso híbrido IA + experto (Lección 13)

1. **Pre-filtrado con IA (~10 min por flujo):** capturas de P00–P09, S01–S03 y H01 analizadas por un modelo con visión y escaneo con *axe-core* → lista inicial de posibles problemas.
2. **Revisión humana (~90 min):** el equipo descarta falsos positivos y agrega matices de contexto (ruido, guantes, cultura de seguridad) que la IA no ve.
3. **Recálculo de severidad** con la fórmula de la Lección 13:

$$S = (I \times 0.4) + (F \times 0.3) + (R \times 0.2) + (C \times 0.1)$$

| Variable | Significado en SafeMine | Escala |
| :--- | :--- | :---: |
| *I* – Impacto | ¿Bloquea o retrasa un reporte o una emergencia? (tarea crítica) | 1–5 |
| *F* – Frecuencia | ¿Cuántos participantes o flujos lo encuentran? | 1–5 |
| *R* – Riesgo del dominio | ¿Puede causar un riesgo no reportado o una alerta perdida? (seguridad industrial = alto) | 1–5 |
| *C* – Confianza | Qué tan seguro está el detector (IA o evaluador) de que es un problema real | 1–5 |

Prioridad: *S* ≥ 4 → se corrige antes de la PC3 o de la entrega final; 3 ≤ *S* < 4 → se corrige en la iteración; *S* < 3 → queda en el *backlog*.

**Riesgos del enfoque con IA** (Lección 13): la IA no ve matices culturales ni problemas de usuarios poco representados. Por eso, toda decisión final la toma el equipo (curador experto) y se revisa explícitamente la accesibilidad de las 4 condiciones de §2.3.

---

## 5. Evaluación de la experiencia con IA

Según los *checks* de la Lección 13, durante la prueba se verifica que el usuario:
- **Note que hay una IA:** ¿entiende que la severidad es "Sugerida por IA" y que el supervisor la valida?
- **Entienda la ambigüedad:** cuando la IA no está segura, ¿la pregunta de aclaración (P04b) resulta clara?
- **Reconozca el éxito parcial:** ¿entiende "clasificación provisional" y "pendiente de envío"?
- **Pueda deshacer lo que hizo la IA:** deshacer de 10 s y corrección por campo.
- **Tenga control:** modo silencio, *opt-out* de emociones y borrado del vocabulario.

---

## 6. Proceso operativo (11 pasos de la Lección 12)

| Paso | Qué se hace | Responsable |
| :---: | :--- | :--- |
| 1 | Objetivos y métricas (§2 y §3) | Equipo |
| 2 | Métodos cuantitativos (tiempos, SUS, NASA-TLX, telemetría) y cualitativos (pensar en voz alta, entrevista breve) | Equipo |
| 3 | Usuarios objetivo: perfil cercano al operario y al supervisor (personas del informe §2.4) | Equipo |
| 4 | Reclutar 5–8 participantes, variando acento y género (para RNF-20) | Equipo |
| 5 | 6 tareas: T1 reporte normal, T2 corrección, T3 emergencia, T4 reportar sin señal, T5 pedir ayuda, T6 supervisor gestiona una alerta | Equipo |
| 6 | Ejecutar las pruebas con guantes y ruido de 85 dB, registrando éxito, tiempo, errores y turnos | Moderador + observador |
| 7 | ASQ tras cada tarea; al final PSSUQ, SUS, NASA-TLX y 3 preguntas abiertas | Moderador |
| 8 | Revisión experta (heurística + VUI) | Equipo |
| 9 | Análisis: patrones, fallos por etapa (telemetría) y severidad *S* | Equipo + IA |
| 10 | Informe de evaluación con recomendaciones priorizadas | Equipo |
| 11 | Iterar (nodos IT1.n del grafo) y volver a medir (IT2) | Agentes + equipo |
