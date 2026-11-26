# UNIVERSIDAD NACIONAL DE INGENIERÍA
### Facultad de Ciencias
**"Ciencia y Tecnología al Servicio del País"**

- **Curso:** Interacción Humano Computadora
- **Docente:** Ciro Núñez Iturri
- **Semestre:** 2026-1

---

# Lección 12: Introducción a la Evaluación

## Objetivos
- Explicar los conceptos y términos clave utilizados en la evaluación.
- Introducir diferentes tipos y métodos de evaluación.
- Mostrar cómo se utilizan distintos métodos según el propósito, la etapa del diseño y el contexto de uso.
- Analizar cómo los evaluadores combinan y adaptan métodos para sistemas novedosos.
- Identificar los desafíos prácticos y éticos que deben considerarse al evaluar.
- Presentar marcos y procedimientos específicos de evaluación (como el marco **DECIDE**).

---

## Fundamentos de la Evaluación

### Por qué, Qué, Dónde y Cuándo Evaluar
El diseño iterativo y la evaluación constituyen un proceso continuo a lo largo del ciclo de vida del producto:
- **Por qué:** Para verificar que se cumplen los requisitos de los usuarios, que pueden usar el producto y que les resulta satisfactorio.
- **Qué:** Desde un modelo conceptual y primeros prototipos hasta sistemas completos y productos terminados (para informar futuras versiones).
- **Dónde:** En entornos de laboratorio (controlados) y entornos naturales (campo).
- **Cuándo:** De forma iterativa en todas las etapas del diseño y desarrollo.

> **Bruce Tognazzini:** *"El diseño iterativo, con su ciclo repetitivo de diseño y pruebas, es la única metodología validada que existe que producirá consistentemente resultados exitosos."*

### Evaluaciones Oportunistas
- Se realizan al inicio del proceso de diseño para obtener retroalimentación temprana, informal y económica sobre las ideas iniciales, ayudando a decidir si se modifican o abandonan.

---

## Tipos y Métodos de Evaluación

### 1. Configuraciones Controladas con Usuarios
- **Laboratorio de Usabilidad:** Ambiente controlado que combina experimentos, observación, entrevistas y cuestionarios para verificar características específicas del diseño.
- **Laboratorios Vivientes (*Living Labs*):** Espacios instrumentados que evalúan el uso cotidiano de la tecnología cuando hacerlo en un laboratorio tradicional resulta inviable.
  - *Ejemplos:* **Aware Home** (Georgia Tech, red de sensores y grabación de audio/video en el hogar) y **MIT Living Labs** (plataforma escalable de *small data*, sensores portátiles y políticas de privacidad).

### 2. Entornos Naturales con Usuarios
- Evalúan cómo se emplea el producto en el mundo real con poco o ningún control sobre las actividades del usuario (comunidades en línea, espacios públicos).
- **Métodos:** Estudios de campo (*in the wild*), observación y registro en ambientes reales o virtuales.
- **Ventajas y limitaciones:** Identifican oportunidades y requisitos reales, pero son costosos y difíciles de conducir.
- **Complementariedad:** Los estudios de campo y las pruebas de usabilidad en laboratorio se alternan iterativamente para explorar el contexto real y validar funciones específicas.

### 3. Entornos sin Usuarios (Juicio de Expertos y Modelado)
- Predicen el comportamiento del usuario e identifican problemas de usabilidad sin involucrar participantes finales.
- **Métodos:** Evaluación heurística (Nielsen, Tahir), tutoriales guiados (*walkthroughs*), análisis de logs y modelado predictivo.
- **Modelos de eficacia:**
  - **Ley de Fitts:** Modela la velocidad y precisión del movimiento muscular humano para apuntar a un objetivo (dedo, cursor).
  - **Ley de Hick:** Establece que el tiempo de decisión aumenta logarítmicamente conforme crece el número de opciones disponibles.
- **Ventajas y limitaciones:** Bajo costo de implementación, aunque pueden pasar por alto problemas impredecibles y matices sutiles de la UX.

### Matriz Resumen de Métodos de Evaluación

| Método | Ajustes Controlados | Condiciones Naturales | Sin Usuarios |
| :--- | :---: | :---: | :---: |
| **Observación** | X | X | |
| **Consulta a usuarios** | X | X | |
| **Consulta a expertos** | | X | X |
| **Pruebas de usuario** | X | | |
| **Modelamiento** | | | X |

---

## Casos de Estudio de Evaluación

### 1. Desafío y Compromiso en Juego Inmersivo Colaborativo (Mandryk & Inkpen, 2004)
- **Propósito:** Comparar la experiencia de jugar contra una computadora frente a jugar contra un amigo mediante cuestionarios subjetivos (escala 1–5) y mediciones fisiológicas (**GSR** — *Galvanic Skin Response* / respuesta galvánica de la piel).
- **Resultados principales:** Jugar contra un amigo generó mayor compromiso fisiológico (picos de GSR ante goles o secuencias de pelea) y puntuaciones subjetivas más altas en diversión ($\bar{x} = 4.6$ vs. $3.9$), emoción ($4.1$ vs. $3.5$) y atractivo ($4.3$ vs. $3.8$).

### 2. Estudio de Campo con Esquiadores (*e-skiing*, Jambon & Meillon, 2009)
- **Propósito:** Evaluar la experiencia de usuario *in the wild* en pistas de esquí mediante un casco instrumentado con acelerómetro, mini-cámara, GPS y retroalimentación visual en smartphone.
- **Aprendizajes clave:** Permitió capturar hallazgos inesperados en condiciones reales y evidenció la necesidad de combinar múltiples técnicas de recolección de datos (video, trazas GPS, logs de red/SMS) así como la utilidad del *crowdsourcing* (ej. ClickWorker, Prolific) para experimentos rápidos.

---

## Marco de Evaluación: DECIDE

El marco **DECIDE** estructura la planificación y ejecución de cualquier estudio de evaluación en seis pasos:

1. **D — Determinar los objetivos:** Definir metas de alto nivel (ej. validar metáfora de diseño, verificar requisitos, mejorar usabilidad) y quién las necesita.
2. **E — Explorar las preguntas:** Desglosar los objetivos en preguntas específicas que guíen la recolección de datos.
3. **C — Escoger (*Choose*) los métodos:** Seleccionar las técnicas adecuadas (estudios de campo, laboratorio, inspección) según el tipo de dato requerido.
4. **I — Identificar problemas prácticos:** Gestionar selección de usuarios, evaluadores, equipamiento, presupuesto y cronograma.
5. **D — Decidir cómo tratar los problemas éticos:** Elaborar un **formulario de consentimiento informado** (aprobado institucionalmente cuando corresponda) garantizando privacidad, trato amable, conocimiento de objetivos/resultados y libertad de abandono en cualquier momento.
6. **E — Evaluar, analizar, interpretar y presentar resultados:** Asegurar la calidad científica del estudio considerando:
   - **Confiabilidad / Fiabilidad:** Capacidad de replicar el estudio y obtener resultados consistentes.
   - **Validez:** Grado en que el método mide realmente lo que pretende medir.
   - **Validez ecológica:** Grado en que el entorno artificial distorsiona el comportamiento natural (ej. **Efecto Hawthorne**, donde los participantes alteran su conducta al saberse observados).
   - **Sesgos y Alcance:** Control de sesgos del proceso y capacidad de generalizar los hallazgos.

---

## Proceso Operativo de un Estudio de Evaluación (11 Pasos)

1. **Definir objetivos** y métricas clave a medir.
2. **Determinar métodos** combinando enfoques cuantitativos y cualitativos.
3. **Identificar usuarios objetivo** (perfil demográfico y competencia técnica).
4. **Reclutar participantes** representativos y definir el tamaño de muestra.
5. **Desarrollar tareas y escenarios** realistas que cubran funcionalidades clave.
6. **Realizar pruebas de usabilidad** registrando tasa de finalización, tiempo por tarea, errores y satisfacción.
7. **Recopilar comentarios** mediante encuestas, entrevistas o grupos focales.
8. **Realizar revisiones de expertos** basadas en principios y heurísticas de UX/UI.
9. **Analizar datos e identificar patrones** de fortalezas, debilidades y fallos recurrentes.
10. **Presentar conclusiones y recomendaciones** accionables a los *stakeholders*.
11. **Iterar y mejorar** verificando el impacto de los cambios en evaluaciones posteriores.

---

## Resumen Final

- La evaluación es inseparable del diseño iterativo y debe aplicarse desde etapas tempranas (evaluaciones oportunistas) hasta productos desplegados.
- Existen tres grandes enfoques según el entorno y la participación: **estudios controlados con usuarios** (laboratorios de usabilidad y *living labs*), **estudios en entornos naturales** (*in the wild*) y **métodos sin usuarios** (heurísticas y modelos como las leyes de Fitts y Hick).
- El marco **DECIDE** garantiza que la evaluación sea rigurosa, viable, ética (mediante consentimiento informado) y libre de distorsiones como el **efecto Hawthorne**.

---

## Referencias Bibliográficas

1. **Sharp, Helen; Rogers, Yvonne; Preece, Jenny.** *Interaction Design: Beyond Human-Computer Interaction*. 5th Edition, John Wiley & Sons, 2019.
2. **Benyon, David.** *Designing Interactive Systems: A Comprehensive Guide to HCI, UX and Interaction Design*. 3rd Edition, Pearson.
3. **Mandryk, Regan L.; Inkpen, Kori M.** *Physiological Indicators for the Evaluation of Co-located Collaborative Play*. Proceedings of CSCW '04, ACM, pp. 102–111, 2004.
4. **Jambon, Francis; Meillon, Brigitte.** *User Experience in the Wild*. Proceedings of CHI '09, ACM Press, p. 4070, 2009.
5. **Tognazzini, Bruce.** *Why You Need User Testing*. AskTog.com.