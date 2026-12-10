### 1. Información General del Curso

* **Institución:** Universidad Nacional de Ingeniería ("Ciencia y Tecnología al Servicio del País") - Facultad de Ciencias
* **Curso:** Interacción Humano Computadora
* **Docente:** Ciro Núñez Iturri
* **Periodo:** 2026 | 24-1
* **Tema:** Lección 14 - Pruebas de Usabilidad
* **Bibliografía:**
* *Interaction Design: beyond human-computer interaction* (5th Edition) - Sharp, Rogers, Preece.
* *Designing Interactive Systems: A comprehensive guide to HCI, UX and interaction design* (Third Edition) - David Benyon (Pearson).





---

### 2. Conceptos Fundamentales de las Pruebas de Usabilidad

**Definición y ejecución:**

* Implica registrar el rendimiento de usuarios típicos que realizan tareas típicas en ajustes controlados.
* Los usuarios son observados y cronometrados.
* Los datos se graban en video y se registran las pulsaciones de teclas para calcular los tiempos de ejecución e identificar y explicar errores.
* La satisfacción del usuario se evalúa mediante cuestionarios y entrevistas, mientras que las observaciones de campo proporcionan comprensión contextual.



**Objetivos y enfoque:**

* Evaluar qué tan bien los usuarios realizan tareas con el producto y comparar productos o prototipos.
* El foco principal está en el tiempo para completar la tarea, así como en el número y tipo de errores.



**Condiciones y participantes:**

* Se realizan en un laboratorio de usabilidad u otro espacio controlado bajo las mismas condiciones para todos.
* Se enfatiza en seleccionar usuarios representativos (típicamente de 5 a 10 participantes, o continuar hasta no obtener nuevos conocimientos) y tareas representativas (alrededor de 30 minutos).
* El número de participantes depende del calendario, la disponibilidad y el costo.
* Se requiere un formulario de consentimiento informado para explicar procedimientos y tratar cuestiones éticas.



**Tipos de datos recopilados:**

* Tiempo para completar una tarea (y tiempo tras un periodo especificado sin usar el producto).
* Número y tipo de errores por tarea, y número de errores por unidad de tiempo.
* Número de veces que se accedió a la ayuda en línea y a los manuales.
* Número de usuarios que cometen un error y número de usuarios que completan con éxito una tarea.



---

### 3. Normativa ISO/IEC 2502n y Métricas (ISO/IEC 25022:2016)

**Familia ISO/IEC 2502n (Medición de la calidad de software):**

* **ISO/IEC 25020:** Guía y modelo de referencia para la medición.
* **ISO/IEC 25021:** Elementos de medición de la calidad (métricas para el ciclo de vida del producto).
* **ISO/IEC 25022:** Medición de la calidad en uso.
* **ISO/IEC 25023:** Medición de la calidad del producto en sistemas de software.
* **ISO/IEC 25024:** Medición de la calidad de los datos.



**Enfoque ISO/IEC 25022:2016:**
Recomienda medir tres dimensiones de usabilidad:

#### A. Eficacia

Precisión y exhaustividad con la que los usuarios logran objetivos específicos.

* **1.1 Tasa de finalización:**

$$\text{Eficacia} = \frac{\text{Número de tareas completadas con éxito}}{\text{Número total de tareas realizadas}} \times 100\%$$





* **1.2 Número de Errores:** Conteo de acciones no intencionadas, deslices, errores u omisiones cometidos al intentar realizar una tarea. Se recomienda asignar descripción, calificación de gravedad y categoría.



#### B. Eficiencia

Recursos gastados en relación con la precisión y exhaustividad con la que se alcanzan los objetivos.

* **Tiempo de Tarea** (en segundos y/o minutos):

$$\text{Tiempo de Tarea} = \text{Tiempo Final} - \text{Tiempo Inicial}$$





* **Eficiencia Basada en Tiempo:**

$$\text{Eficiencia Basada en Tiempo} = \frac{\sum_{j=1}^{R}\sum_{i=1}^{N}\frac{n_{ij}}{t_{ij}}}{NR}$$



Donde:
* $N =$ Número total de tareas (objetivos).
* $R =$ Número de usuarios.
* $n_{ij} =$ Resultado de la tarea $i$ realizada por el usuario $j$ ($1$ si se completa con éxito, $0$ en caso contrario).
* $t_{ij} =$ Tiempo empleado por el usuario $j$ para completar la tarea $i$ (si abandona, se mide hasta el momento del abandono).





#### C. Satisfacción

Comodidad y aceptabilidad del uso, medida a través de cuestionarios estandarizados:

* **Cuestionarios posteriores a la tarea:**
* **ASQ:** *After Scenario Questionnaire* (3 preguntas, escala del 1 al 7: 1 = Totalmente de acuerdo, 7 = Totalmente en desacuerdo).
* **NASA-TLX:** *NASA's task load index* (medida del esfuerzo mental, 5 preguntas).
* **SMEQ:** *Subjective Mental Effort Questionnaire* (1 pregunta).
* **UME:** *Usability Magnitude Estimation* (1 pregunta).
* **SEQ:** *Single Ease Question* (1 pregunta).




* **Test de nivel de satisfacción (posteriores a la sesión):**
* **SUS:** *System Usability Scale* (10 preguntas).
* **SUPR-Q:** *Standardized User Experience Percentile Rank Questionnaire* (13 preguntas).
* **CSUQ:** *Computer System Usability Questionnaire* (19 preguntas).
* **QUIS:** *Questionnaire For User Interaction Satisfaction* (24 preguntas).
* **SUMI:** *Software Usability Measurement Inventory* (50 preguntas).





---

### 4. Cuestionario SUS (System Usability Scale)

**Ítems (Escala de 1 = Totalmente en desacuerdo a 5 = Totalmente de acuerdo):**

1. Creo que me gustaría usar este sistema con frecuencia.
2. Encontré el sistema innecesariamente complejo.
3. Pensé que el sistema era fácil de usar.
4. Creo que necesitaría el apoyo de un técnico para poder utilizar este sistema.
5. Descubrí que las diversas funciones de este sistema estaban bien integradas.
6. Pensé que había demasiada inconsistencia en este sistema.
7. Me imagino que la mayoría de la gente aprendería a usar este sistema muy rápidamente.
8. Encontré el sistema muy engorroso de usar.
9. Me sentí muy confiado usando el sistema.
10. Necesitaba aprender muchas cosas antes de poder trabajar con este sistema.



**Fórmula y cálculo del puntaje SUS:**


$$\text{Puntaje SUS} = 2.5 \times \left[ \sum_{\text{impares}} (P_i - 1) + \sum_{\text{pares}} (5 - P_i) \right]$$


*(Para cada pregunta impar se resta 1 a la puntuación; para cada pregunta par se resta su valor de 5. Se suman todos los valores ajustados y se multiplica por 2.5 para obtener un puntaje sobre 100, que no representa un porcentaje)*.

**Interpretación de resultados:**

* **80.3 o superior (Grado A):** A las personas les encanta el producto y lo recomendarán.
* **Alrededor de 68 (Grado C):** Buen desempeño, pero con margen de mejora.
* **51 o menos (Grado F):** La usabilidad debe ser una prioridad urgente.



---

### 5. Casos de Estudio y Pruebas en Móviles

#### Caso de Estudio: Pruebas de Usabilidad del iPad (Budiu y Nielsen, 2010)

* **Muestra:** 7 participantes con más de 3 meses de experiencia usando iPhone.


* **Consentimiento informado:** Detallaba actividades, tiempo, compensación, derecho a retirarse en cualquier momento, anonimato y confidencialidad de los datos.


* **Tareas de ejemplo:** Descargar y leer *Alicia en el País de las Maravillas* en iBook, buscar abono gratis en Craigslist, buscar un iPad de un vendedor confiable en eBay, ver las fotos de la semana en Time Magazine, buscar ingredientes para pay de manzana en Epicurious y buscar hoteles cerca de Death Valley en Kayak.


* **Problemas detectados:** Dificultad para acceder a la Web, falta de disponibilidad y retroalimentación, desorientación (perderse) y no saber dónde tocar.



#### Metodología para Pruebas en Aplicaciones Móviles

* **Elementos del Plan de Pruebas:** Propósito y objetivos, preguntas de investigación, características de participantes, método, lista de tareas, entorno (equipo/logística), rol del facilitador, datos/métricas y contenido del reporte.


* **Definición de objetivos (entrevistas con Stakeholders):** Deben ser específicos, medibles y priorizados, considerando la hoja de ruta, usuarios/mercados objetivo, competidores, investigación previa, tiempo y alcance.


* **Requisitos de participantes:** Familiaridad con su dispositivo móvil ($\ge 3$ meses de uso), representatividad del público objetivo, sistema operativo y versión adecuados, disponibilidad y firma de consentimiento/remuneración.


* **Configuración de hardware:** Participante interactuando con la aplicación móvil sobre un soporte (*Mobile Testing Sled*) grabado por una webcam conectada a la computadora del facilitador.



**Procedimiento estándar de la sesión (60 minutos):**

1. Bienvenida y firma del formulario de consentimiento: **5 min**
2. Entrevista antes de la prueba: **5 min**
3. Ejecución de las tareas de prueba: **35 min**
4. Cuestionario después de la prueba (ej. SUS): **5 min**
5. Entrevista después de la prueba: **5 min**
6. Reflexiones / Cierre: **5 min**



---

### 6. Estructura de Presentación de Resultados

1. **Resumen de antecedentes:** Aplicación evaluada, lugar, equipo utilizado, alcance y equipo evaluador.
2. **Metodología:** Procedimiento de prueba, escenarios de tareas, métricas recopiladas y datos demográficos anonimizados de los participantes.
3. **Resultados de la prueba:** Compilación y análisis de datos cuantitativos y cualitativos.
4. **Hallazgos y recomendaciones:** Recomendaciones respaldadas por datos para resolver problemas de usabilidad, destacando también los aspectos positivos de buena usabilidad.