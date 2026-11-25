# UNIVERSIDAD NACIONAL DE INGENIERÍA
### Facultad de Ciencias
**"Ciencia y Tecnología al Servicio del País"**

* **Curso:** Interacción Humano Computadora
* **Docente:** Ciro Núñez Iturri
* **Periodo:** 22-I

---

# Lección 6: Interfaces

## Resumen

* **Tipos de Interfaces:** Resaltar los principales problemas de diseño y tareas de investigación para cada una de los diferentes tipos de interfaces.
* Considerar cuál es la mejor interfaz para una aplicación específica.

---

## 1. Basados en Línea de Comandos

* Comandos como abreviaturas (p. ej., `ls` en Linux o `dir` en Windows) ingresados en la pantalla a la que responde el sistema (p. ej., para listar los archivos actuales).
* Algunos comandos están asignados por hardware al teclado, otros se pueden asignar a las teclas.
* **Ventajas:** Eficiente, preciso y rápido.
* **Desventajas:** Gran sobrecarga para aprender un conjunto de comandos.

### Temas de Investigación y Desarrollo
* La forma, los tipos de nombres y la estructura son preguntas clave de investigación.
* La **consistencia** es el principio de diseño más importante (p. ej., usar siempre la primera letra del comando).
* Las interfaces de tipo comando son muy populares para programar en lenguajes de script para web y editores de texto avanzados (ej. Vim).

---

## 2. WIMP y GUI

### Xerox Star
Fue la primera interfaz WIMP y el origen de las interfaces gráficas de usuario (GUI).

* **W (Windows - Ventanas):** Se pueden desplazar, estirar, superponer, abrir, cerrar y mover por la pantalla con el mouse.
* **I (Icons - Íconos):** Representan aplicaciones, objetos, comandos y herramientas que se abren o ejecutan al hacer clic sobre ellos.
* **M (Menus - Menús):** Ofrecen listas de opciones que se pueden desplazar y seleccionar.
* **P (Pointing device - Dispositivo Apuntador / Mouse):** Controla el cursor como punto de entrada a las ventanas, menús e íconos.

### Interfaces Gráficas de Usuario (GUIs)
* Comparten los mismos bloques de construcción básicos que WIMP pero son más variadas.
* Incorporan color, 3D, sonido, animación, y nuevos elementos gráficos (toolbars, docks, rollovers).
* **Desafío actual:** Diseñar GUIs que se adapten de la mejor manera a pantallas de tabletas, teléfonos inteligentes y relojes inteligentes (*smartwatches*).

---

### Ventanas

* Las ventanas se inventaron para superar las limitaciones físicas de una pantalla de computadora, permitiendo ver más información y realizar múltiples tareas simultáneamente.
* Las barras de desplazamiento dentro de las ventanas permiten visualizar información extendida.
* **Problema:** Múltiples ventanas pueden dificultar la localización de la ventana deseada. Técnicas como enumerar, iconizar o encoger ayudan a resolver esto.

#### Temas de Investigación y Desarrollo
* **Gestión de ventanas:** Permitir que los usuarios se muevan con fluidez entre diferentes ventanas y monitores.
* Cómo cambiar la atención entre ventanas sin distraerse.
* Aplicación de principios de diseño de espaciado, agrupación y simplicidad.

---

### Menús

Existen varios tipos de interfaces basadas en menús: planos, desplegables, emergentes, contextuales y expandibles (en cascada o 2D).

* **Menús Planos:**
  * Buenos para mostrar una pequeña cantidad de opciones al mismo tiempo en pantallas pequeñas.
  * *Inconveniente:* Requieren anidar listas de opciones cuando hay muchas, lo que genera múltiples pasos e interactuar con pantallas anteriores puede ser tedioso.
* **Menús Expandibles:**
  * Permiten mostrar más opciones en una sola pantalla que un menú plano.
  * Navegación más flexible permitiendo la selección dentro de la misma ventana.
  * *Menús en cascada:* Muestran menús primarios, secundarios y terciarios.
  * *Desventaja:* Requieren un control preciso del mouse, lo que puede causar errores al sobrepasar o seleccionar opciones incorrectas.
* **Menús Contextuales:**
  * Proporcionan acceso a comandos de uso frecuente según el contexto de la tarea actual.
  * Aparecen al presionar la tecla Control (o clic derecho) sobre un elemento de la interfaz (ej. opciones de imagen: 'abrir en nueva ventana', 'guardar' o 'copiar').
  * Ayudan a superar problemas de navegación asociados a los menús en cascada.

#### Temas de Investigación y Desarrollo en Menús
* Determinación de los mejores nombres, etiquetas o frases a utilizar.
* **Ubicación crítica:** Opciones opuestas como 'Salir' y 'Guardar' deben estar alejadas entre sí.
* La elección del menú depende de la aplicación y del tipo de sistema.

---

### Diseño de Íconos

* Los íconos son más fáciles de aprender y recordar que los comandos.
* Son compactos y se posicionan de forma variable para representar objetos de escritorio, herramientas, aplicaciones y operaciones.

#### Formas de Íconos (Mapeo)
1. **Similar:** La imagen representa directamente al objeto (ej. imagen de una página para un archivo).
2. **Análogo:** La imagen representa una metáfora de la acción (ej. tijeras para 'cortar').
3. **Arbitrario:** La representación no guarda relación directa con el significado (ej. uso de una X para 'eliminar').
* *Nota:* Los íconos más efectivos son los **similares**. Para acciones complejas se usa una combinación de objetos y símbolos.

#### Consejos para el Buen Diseño de un Conjunto de Íconos
1. **Conservar un solo estilo:** Mantener peso visual, color y estética acordes al entorno de uso.
2. **Adherirse a un tema específico:** Cohesión temática para evitar confusión en el usuario.
3. **Aprovechar las cuadrículas:** Limitan el espacio y garantizan dimensiones uniformes.
4. **Misma paleta de colores:** Paleta uniforme que coincida con la identidad del producto.
5. **Mantener mismo peso y dimensión visual**.
6. **Establecer pautas estrictas:** Bordes, contornos y radios de curvatura consistentes.
7. **Garantizar la claridad en todos los tamaños**.
8. Uso de etiquetas de texto junto a íconos para mejorar la identificación.

---

## 3. Multimedia

* Combina diferentes medios en una sola interfaz: texto, gráficos, video, sonido y animaciones.
* **Pros:**
  * Facilita el acceso rápido a múltiples representaciones de información.
  * Permite un aprendizaje más fácil, mejor comprensión, mayor compromiso y experiencia placentera.
  * Anima a la exploración interactiva.

### Temas de Investigación y Desarrollo
* Diseño centrado en ayudar al usuario a explorar y realizar seguimiento de múltiples representaciones.
* Uso de enlaces dinámicos donde la información representada en una ventana cambia según lo que sucede en otra.
* Definición de pautas para combinar medios de forma efectiva según la tarea (ej. directrices de Nielsen).

---

## 4. Realidad Virtual (VR)

* Simulaciones gráficas por computadora que brindan la ilusión de participación en un ambiente artificial en lugar de la observación externa.
* Permiten interactuar con objetos y navegar en espacios 3D en primera o tercera persona.
* **Pros:** Induce una sensación de **presencia** (estar físicamente en el entorno virtual).
* **Cons:** Las pantallas montadas en la cabeza (*HMDs*) pueden ser incómodas y causar mareos o desorientación.

### Temas de Investigación y Desarrollo
* Aplicaciones en simuladores de vuelo y tratamiento de fobias.
* Selección de métodos óptimos de navegación e interacción (movimientos de cabeza, cuerpo, joysticks, voz).
* Determinar el nivel de realismo idóneo para favorecer la presencia sin generar efectos secundarios.

---

## 5. Visualización de Información y Dashboards

* **Visualización de Información:** Gráficos interactivos de datos complejos para amplificar la cognición humana y descubrir patrones, tendencias y anomalías.
* **Dashboards (Tableros de control):** Muestran datos actualizados durante períodos específicos para ser interpretados de un vistazo.
  * Por lo general no son altamente interactivos; representan el estado actual de un sistema.
  * Requieren un diseño espacial intuitivo que dirija la atención hacia anomalías o desviaciones críticas.

### Temas de Investigación y Desarrollo
* Decidir sobre la conveniencia de animaciones o elementos interactivos.
* Elección de formas de codificación (colores vs. etiquetas) y dimensiones (2D vs. 3D).
* Formas de navegación (zoom, panorámica) y cantidad de información secundaria (rollovers, tablas).

---

## 6. Web

* Evolución desde sitios basados en texto e hipervínculos hacia páginas visualmente distintivas y enfocadas en la experiencia de usuario.
* **Usable vs. Atractivo:** Conflicto entre la facilidad para encontrar contenido y la experiencia estética.
* *Metáfora de lectura:* Los usuarios leen la web como *"una valla publicitaria que pasa a 60 millas por hora"* (Krug, 2000).
* **Anuncios intrusivos:** Frecuentemente agresivos y persistentes, requiriendo acción explícita para eliminarlos.

### Principios de Diseño de Veen (2001) para la Web
Toda interfaz web debe responder tres preguntas clave de forma inmediata:
1. **¿Dónde estoy?**
2. **¿A dónde puedo ir?**
3. **¿Qué hay aquí?**

---

## 7. Interfaces Transitorias / Wearables Pequeños

* Interfaces diseñadas para interacciones muy cortas y rápidas.
* Exigen equilibrio entre controles de software (pantalla) y de hardware (botones, coronas, diales).

---

## 8. Móviles

* Dispositivos de mano utilizados en movimiento en una amplia variedad de contextos cotidianos y profesionales.
* **Retos:** Pantallas reducidas, controles limitados y variaciones en la destreza del usuario.
* **Problema del área táctil ("dedos gordos"):** Las zonas interactivas (botones, íconos) deben tener un tamaño suficiente para evitar pulsaciones erróneas sin sobrecargar la pantalla.
* Las pantallas multitáctiles permiten superar muchas de las restricciones físicas históricas.

---

## 9. Speech (Interfaces de Voz)

* Utilizadas para consultas específicas (horarios, transacciones) y vitales para la accesibilidad de personas con discapacidades.

### Interfaces Conversacionales e IA Generativa
* Paradigmas basados en **ChatGPT, Claude, Gemini** donde el *prompting* constituye el modelo de interacción principal.
* Integración de multimodalidad (texto, imagen, voz) e interfaces generativas.

### Temas de Investigación y Desarrollo
* Manejo del contexto, intención y mantenimiento del hilo conversacional.
* Recuperación elegante ante errores y ambigüedades.
* Selección de tipos de voz (género, acentos) y respuestas con latencia ultra baja (<300ms) con capacidad de interrupción natural.

---

## 10. Lápices Digitales

* Permiten escribir, dibujar y seleccionar objetos aprovechando habilidades motrices desarrolladas desde la infancia.
* Tecnologías como Anoto combinan tinta física con cámaras digitales que registran trazos sobre papel especial.
* **Pros:** Anotación rápida sobre documentos físicos o digitales.
* **Cons:** La mano puede ocluir la pantalla; posible latencia o imprecisión en los trazos.

---

## 11. Táctiles

* Detección de presencia y ubicación del toque.
* Soporte para acciones *multi-touch* (deslizar, pellizcar, empujar, rotar).
* **Investigación:** Eficiencia en el desplazamiento frente a la lentitud y mayor propensión a errores en teclados virtuales respecto a los físicos.

---

## 12. Gestos en el Aire

* Uso de cámaras, sensores y visión artificial para reconocer movimientos corporales sin contacto físico directo.
* Ampliamente aplicado en videojuegos y en contextos médicos (ej. cirujanos manipulando tomografías o resonancias en el quirófano sin perder la esterilización).
* **Desafío:** Delimitar cuándo un gesto intencional empieza y termina versus movimientos no intencionales.

---

## 13. Haptic (Retroalimentación Táctil)

* Aplicación de fuerzas y vibraciones mediante actuadores incrustados en ropa o dispositivos.
* Permite guiar el aprendizaje motor en tiempo real (ej. corrección de postura en la ejecución del violín mediante impulsos vibrotáctiles).

### Temas de Investigación y Desarrollo
* Posicionamiento óptimo de actuadores, patrones de intensidad y tipo de patrón de vibración según el contexto de uso.

---

## 14. Multimodal

* Combina diferentes modalidades sensoriales y de entrada (vista, oído, tacto, habla, gestos) para ofrecer interacciones más ricas y expresivas.
* Se investiga si la combinación paralela de habla y gestos imita verdaderamente la naturalidad de la comunicación humana.

---

## 15. Tangible

* Interacción basada en la manipulación de objetos físicos (ej. bloques, cubos) vinculados a representaciones digitales.
* *Ejemplos:* Cubos Chromarium, interfaces Urp para simulación de sombras y viento en arquitectura.
* **Beneficios:** Facilita la colaboración en grupo, promueve la exploración física de problemas y estimula la creatividad y el aprendizaje reflexivo.

---

## 16. Realidad Aumentada y Mixta

* **Realidad Aumentada (AR):** Superpone elementos virtuales sobre el mundo físico.
* **Realidad Mixta (MR):** Integra objetos virtuales interactivos dentro del entorno real.
* *Aplicaciones:* Medicina (superposición de radiografías en el paciente), control de tráfico aéreo, mapas aumentados y guías de museos interactivas.

---

## 17. Wearables

* Dispositivos integrados en la vestimenta o accesorios (relojes, gafas, anillos) para interactuar con información digital en movilidad.
* **Ejes de investigación:** Confort, higiene, ergonomía y usabilidad continua.

---

## 18. Interfaces Cerebro-Computadora (BCI)

* Conexión directa entre la actividad neuronal/ondas cerebrales y dispositivos externos.
* **Variantes:**
  * **Invasivos:** Implantes cerebrales directos (ej. Neuralink) para recuperar movilidad o control digital en parálisis/ELA.
  * **No Invasivos:** Vinchas y cascos EEG (ej. Muse, Emotiv) para videojuegos, meditación y biofeedback.
* **Desafíos Éticos:** Privacidad mental, consentimiento neurológico y equidad en el acceso.

---

## Selección de la Interfaz Adecuada

La decisión sobre qué tipo de interfaz utilizar dependerá fundamentalmente de:
* La **tarea** específica a realizar.
* Las características y necesidades de los **usuarios**.
* El **contexto de uso**.
* El **costo** y la **estabilidad** del sistema.
