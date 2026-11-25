# UNIVERSIDAD NACIONAL DE INGENIERÍA
### Facultad de Ciencias
**"Ciencia y Tecnología al Servicio del País"**

* **Curso:** Interacción Humano Computadora
* **Docente:** Ciro Núñez Iturri
* **Periodo:** 2026-1

---

# Lección 7: El Proceso del Diseño de Interacciones

## Agenda

* ¿Qué involucra el diseño de interacciones?
* La importancia de involucrar a los usuarios
* Grados de compromiso de los usuarios
* ¿En qué consiste el método centrado en el usuario?
* Cuatro actividades básicas
* Cuestiones prácticas a considerar
* ¿Quiénes son los usuarios?
* ¿Cuáles son "las necesidades de los usuarios"?
* ¿De dónde vienen las alternativas?
* ¿Cómo escoger entre las alternativas?
* ¿Cómo integrar las actividades de diseño de interacciones en otros modelos de ciclo de vida?

---

## ¿Qué Implica el Diseño de Interacción?

* **Objetivo principal:** Crear productos que permitan al usuario alcanzar sus objetivos de la mejor manera posible.
* **Definición:** Creación de un diálogo entre una persona y un producto, sistema o servicio. Este diálogo es físico y emocional, manifestándose en la interacción entre la forma, la función y la tecnología a lo largo del tiempo.
* **Propósito en el negocio:** Mejorar la satisfacción y lealtad del cliente mediante la utilidad, facilidad de uso y el placer brindado durante la interacción.

### Características Clave del Proceso
* **Proceso orientado a objetivos:** Actividad de resolución de problemas centrada en el uso previsto, contexto objetivo, materiales, costos y viabilidad.
* **Actividad creativa y de toma de decisiones:** Busca equilibrar compromisos (*trade-offs*).
* **Generación de alternativas:** Crear y evaluar múltiples opciones es fundamental.

---

## Cuatro Enfoques del Diseño

| Enfoque | Foco / Pregunta Clave | Método | Resultado y Ejemplo |
| :--- | :--- | :--- | :--- |
| **Diseño Centrado en el Usuario (UCD)** | Necesidades, metas y limitaciones del usuario como persona. *¿Quién es el usuario y qué necesita lograr?* | Research cualitativo (entrevistas, pruebas de usabilidad), personas, journey maps. | Productos fáciles de usar y accesibles. *Ejemplo:* App bancaria con saldo a 1 toque. |
| **Diseño Centrado en la Actividad (ACD)** | La actividad o tarea a realizar de forma conductual. *¿Qué acción concreta debe ocurrir y en qué orden?* | Análisis de tareas, modelos de actividades, jerarquías de acciones. | Flujos eficientes con mínima fricción para dominios complejos. *Ejemplo:* Software de tráfico aéreo. |
| **Diseño de Sistemas (Design Systems)** | Consistencia, escalabilidad y mantenibilidad mediante patrones reutilizables. *¿Cómo construir interfaces coherentes a gran escala?* | Librerías de componentes, tokens de diseño (colores, tipografía), guías de uso. | Consistencia visual y desarrollo rápido. *Ejemplo:* Material Design de Google, Carbon de IBM. |
| **Diseño Genial ("Cool Design")** | Impacto emocional inmediato, sorpresa, estética y diferenciación. *¿Cómo hacerlo memorable o "wow"?* | Microinteracciones, animaciones con personalidad, tipografía expresiva. | *Engagement* emocional y diferenciación de marca. *Ejemplo:* Animaciones de Duolingo al completar una lección. |

---

## Involucrar a los Usuarios

### Importancia
* **Gestión de expectativas:** Fosters expectativas realistas, evita sorpresas negativas e impulsa un entrenamiento oportuno sin recurrir a la propaganda.
* **Sentido de propiedad (*Ownership*):** Al convertir a los usuarios en partes interesadas (*stakeholders*) activas, estos muestran mayor disposición a aceptar deficiencias temporales, favoreciendo el éxito del producto.

### Grados de Participación
* **Miembro del equipo de diseño:**
  * *Tiempo completo:* Participación constante, pero corre el riesgo de perder contacto con los usuarios reales.
  * *Tiempo parcial:* Participación irregular y con alta carga de estrés.
  * *Corto plazo:* Inconsistente en el tiempo.
  * *Largo plazo:* Consistente, pero se distancia de la realidad de uso del cliente.
* **Mecanismos de difusión:** Boletines e información bidireccional para alcanzar audiencias más amplias.
* **Participación post-lanzamiento:** Recopilación de retroalimentación en producción.

### Desafíos y Obstáculos
* Dificultades para obtener acceso y motivar a los usuarios.
* Falta de comprensión de los límites técnicos de implementación por parte del usuario.
* Solicitudes de requerimientos complejos de última hora.
* Conflictos o rechazo si perciben que el sistema amenaza su puesto laboral.

---

## Principios del Enfoque Centrado en el Usuario (UCD)

1. **Enfoque temprano en usuarios y tareas:** Estudio directo de aspectos cognitivos, conductuales, antropomórficos y actitudinales.
2. **Medición empírica:** Registro y análisis continuo de las reacciones del usuario ante prototipos, simulaciones y escenarios.
3. **Diseño iterativo:** Corrección sistemática de los problemas detectados en las pruebas de usabilidad y repetición del ciclo.

---

## Análisis de Stakeholders y Usuarios

### Categorías de Usuarios (Eason, 1987)
* **Primario:** Usuario que interactúa de manera directa y frecuente con el producto.
* **Secundario:** Utiliza el producto de forma ocasional o a través de intermediarios.
* **Terciario:** No interactúa directamente pero se ve afectado por la introducción del sistema o influye en la decisión de compra.

### Ejemplo de Stakeholders en Punto de Venta (PoS)
* Clientes, operadores del PoS, gerentes/dueños, proveedores de mercancía y dueños de tiendas locales.

---

## Análisis de las Necesidades de los Usuarios

* Los usuarios rara vez pueden expresar con exactitud lo que "necesitan" o lo que es tecnológicamente posible.
* Se deben analizar los **objetivos existentes**:
  * El contexto en el que se ejecutan.
  * La información necesaria y quiénes colaboran.
  * La justificación de por qué se realizan los procesos de esa manera.

---

## Marco de Análisis PACT

El modelo **PACT** permite definir el alcance del diseño agrupando cuatro dimensiones fundamentales:

### 1. Personas (People)
* **Diferencias Fisiológicas:** Altura, peso, visión, audición y destreza motora.
  * *Visión y color:* Padecimientos como el daltonismo afectan al 8% de los varones.
  * *Orientación espacial:* Afecta la facilidad de navegación en entornos digitales; requiere señales claras.
  * *Idioma y cultura:* Variaciones en la interpretación de contenido y símbolos.
* **Modelos Mentales:** Comprensión que el usuario tiene sobre el funcionamiento de la tecnología. Es incompleto, inestable y guía su manera de interactuar.
* **Nivel de Experiencia:** Novatos (necesitan guía constante), Intermedios (requieren recordar acciones) y Expertos (buscan atajos y detalles avanzados).

### 2. Actividades (Activities)
* **Aspectos Temporales:** Frecuencia de uso, presión de tiempo, continuidad de la tarea e interrupciones.
* **Cooperación:** Tareas individuales vs. colaborativas (necesidades de coordinación y comunicación).
* **Complejidad:** Tareas bien definidas (paso a paso) vs. vagamente definidas (requieren exploración).
* **Seguridad Crítica:** Sistemas donde los errores conllevan riesgos graves para la salud o accidentes.
* **Contenido de Datos:** Volumen de entrada/salida de datos y calidad de la información.

### 3. Contexto de Uso (Context)
* **Contexto Físico:** Temperatura, iluminación, ruido, humedad, presión o movilidad.
* **Contexto Social:** Entorno grupal o individual, normas culturales y consideraciones de privacidad.

### 4. Tecnologías (Technologies)
* **Entrada:** Teclados, ratones, pantallas táctiles, voz, gestos en el aire, radares, cámaras o códigos QR.
* **Salida:** Pantallas táctiles/plegables, interfaces hápticas, actuadores o impresoras 3D.
* **Comunicación:** Tecnologías cableadas (fibra) o inalámbricas (WiFi, 4G/5G, Bluetooth, NFC).
* **Contenido y Tecnología:** Selección de hardware/software según el tipo de datos (ej. códigos de barras para datos fijos, comandos de voz en ambientes sin ruido).

---

## Generación de Alternativas de Diseño

Para innovar y no limitar las soluciones a esquemas preexistentes se emplean metodologías creativas:

* **Lluvia de ideas (Brainstorming):** Generación libre de ideas sin evaluación crítica previa.
* **Seis Sombreros para Pensar (Edward de Bono):**
  * **Blanco:** Hechos e información objetiva.
  * **Rojo:** Emociones, intuición y presentimientos.
  * **Negro:** Evaluación de riesgos, problemas y dificultades.
  * **Amarillo:** Optimismo, beneficios y valor de las ideas.
  * **Verde:** Creatividad, alternativas y nuevas posibilidades.
  * **Azul:** Control del proceso de pensamiento y organización.
* **SCAMPER:** Técnica de resolución de problemas basada en *Sustituir, Combinar, Adaptar, Modificar/Magnificar/Minimizar, Poner a otros usos, Eliminar, Reorganizar/Invertir*.

---

## Las Cuatro Actividades Básicas del Diseño de Interacciones

1. **Establecer los requerimientos** (*Establishing requirements*).
2. **Diseñar alternativas** (*Designing alternatives*).
3. **Prototipado** (*Prototyping*).
4. **Evaluación** (*Evaluating*).

---

## Integración con la Ingeniería de Software

* La integración con métodos de desarrollo ágil exige una planificación estructurada:
  * Priorizar la retroalimentación rápida e iterativa.
  * Gestionar los requerimientos emergentes sin perder la visión arquitectónica de la UI.
  * Separar y coordinar los ritmos de trabajo entre el diseño UX/UI y el desarrollo de software.

### Criterios de Selección y Umbrales de Calidad
Para elegir entre alternativas de diseño se miden los siguientes atributos:

* **Seguridad:** Prevención de errores severos.
* **Utilidad:** Funcionalidades relevantes sin excesos superfluos.
* **Eficacia:** Cobertura completa de la tarea y disponibilidad de información.
* **Eficiencia:** Métricas de rendimiento y velocidad.
* **Capacidad de aprendizaje (*Learnability*):** Tiempo aceptable para dominar una función.
* **Memorabilidad:** Facilidad de recordar las acciones tras periodos sin uso.

---

## Resumen Final

* El proceso de diseño de interacción se fundamenta en **cuatro actividades básicas**: establecimiento de requisitos, diseño de alternativas, prototipado y evaluación.
* El diseño centrado en el usuario descansa sobre **tres principios esenciales**:
  1. Foco temprano en los usuarios y sus objetivos.
  2. Medición empírica mediante criterios de usabilidad cuantificables.
  3. Diseño e iteración continuos.
