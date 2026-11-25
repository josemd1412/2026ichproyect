# UNIVERSIDAD NACIONAL DE INGENIERÍA
### Facultad de Ciencias
**"Ciencia y Tecnología al Servicio del País"**

* **Curso:** Interacción Humano Computadora
* **Docente:** Ciro Núñez Iturri
* **Semestre:** 2026

---

# Lección 3: Aspectos Cognitivos

## Agenda

* ¿Qué es la cognición?
* ¿En qué cosas los usuarios son buenos y en qué son malos?
* ¿Cómo la cognición se ha aplicado al diseño de Interacciones?
* ¿Qué son los modelos mentales?
* Algunas Teorías de la cognición

---

## Cognición

### ¿Qué es la cognición?
Hay muchos tipos diferentes de cognición, como: pensar, recordar, aprender, soñar despierto, tomar decisiones, ver, leer, escribir y hablar.

> *"La cognición es la acción o proceso mental de adquirir conocimiento y comprensión a través del pensamiento, la experiencia y los sentidos."*

* La cognición (del latín *cognoscere*, 'conocer') es la facultad de un ser vivo para procesar información a partir de la percepción, el conocimiento adquirido (experiencia) y características subjetivas que permiten valorar la información.
* **Procesos incluidos:** Aprendizaje, razonamiento, atención, memoria, resolución de problemas, toma de decisiones, sentimientos. El ser humano tiene la capacidad de conocer con todos los procesos mencionados.
* El proceso cognitivo se aplica también a entidades artificiales, así como a entidades conscientes o inconscientes.
* **Perspectivas de estudio:** Neurología, psicología, psicoanálisis, sociología, filosofía, antropología cultural, filosófica y médica, y ciencias de la información (inteligencia artificial, gestión del conocimiento y aprendizaje automático). *(Fuente: Wikipedia)*

### Procesos Cognitivos Específicos
* Atención
* Percepción
* Memoria
* Aprendizaje
* Leer, hablar y escuchar
* Resolución de problemas, planificación, razonamiento y toma de decisiones

---

## ¿Por qué necesitamos entender a los usuarios?

Interactuar con la tecnología es un proceso cognitivo. Surge la necesidad de tener en cuenta los procesos cognitivos implicados y las limitaciones cognitivas de los usuarios:

* Proporciona conocimiento sobre lo que se puede y no se puede esperar que hagan los usuarios.
* Identifica y explica la naturaleza y las causas de los problemas que encuentran los usuarios.
* Suministra teorías, herramientas de modelado, orientación y métodos que puedan conducir al diseño de mejores productos interactivos.

---

## 1. Atención

* Es la habilidad de seleccionar cosas en las que concentrarse en un punto en el tiempo de la masa de estímulos que nos rodean.
* Nos permite centrarnos en la información que es relevante para lo que estamos haciendo.
* Involucra los sentidos auditivos y/o visuales.
* La atención enfocada y dividida nos permite ser selectivos en términos de la masa de estímulos que compiten, pero limita nuestra capacidad para realizar un seguimiento de todos los eventos.
* La información en la interfaz debe estar estructurada para captar la atención de los usuarios (ej. usar límites perceptuales/ventanas, color, video inverso, sonido y luces intermitentes).

---

### Actividad: Comparación de Búsqueda Visual

**Pantalla 1: Datos Agrupados (Pennsylvania)**
```text
Bedford Motel/Hotel: Crinaline Courts (814) 623-9511 S: $118 D: $120
Bedford Motel/Hotel: Holiday Inn      (814) 623-9006 S: $129 D: $136
Bedford Motel/Hotel: Midway           (814) 623-8107 S: $121 D: $126
Bedford Motel/Hotel: Penn Manor        (814) 623-8177 S: $119 D: $125
Bedford Motel/Hotel: Quality Inn       (814) 623-5189 S: $123 D: $128
Bedford Motel/Hotel: Terrace           (814) 623-5111 S: $122 D: $124
Bradley Motel/Hotel: De Soto           (814) 362-3567 S: $120 D: $124
...
```

**Pantalla 2: Datos en Columnas Organizadas (South Carolina)**
```text
City        Motel Hotel     Area code   Phone       Single  Double
Charleston  Best Western    803         747-0961    $126    $130
Charleston  Days Inn        803         881-1000    $118    $124
Charleston  Holiday Inn N   803         744-1621    $136    $146
...
Columbia    Holiday Inn NW  803         794-9440    $132    $139
Columbia    Quality Inn     803         772-0270    $134    $141
```

**Resultado del Estudio (Tullis, 1987):**
* **Primera pantalla:** Se tardó un promedio de 5,5 segundos en buscar.
* **Segunda pantalla:** La búsqueda tomó 3,2 segundos en promedio.
* **¿Por qué, si ambas tienen la misma densidad de información (31%)?:** Por el **espaciado**. En la primera pantalla, toda la información está apelotonada. En la segunda pantalla, la información se ordena en categorías verticales claras, lo que facilita el escaneo visual.

---

### Multitasking y Atención

* **¿Es posible realizar múltiples tareas sin que una o más de ellas se vean perjudicadas?**
* Ophir et al. (2009) compararon a personas que realizan multitareas de forma intensiva frente a quienes lo hacen con poca frecuencia.
* **Hallazgo:** Las personas acostumbradas al multitasking intensivo eran **más propensas a distraerse**, les resultaba más difícil filtrar información irrelevante y sufrían mayor interferencia cognitiva.

---

### Principios Clave en el Diseño para la Atención

1. **Límites Perceptuales:** Uso de ventanas modales, tarjetas o sombreados para aislar información (ej. formulario en Google Docs que oscurece el fondo).
2. **Color y Contraste:** Resaltar lo importante (ej. botones primarios vs. secundarios, guías de Material Design, mapas de calor de atención).
3. **Estímulos Dinámicos:** Animaciones suaves o parpadeos breves para alertas críticas (ej. alerta de batería baja).
4. **Posicionamiento ("Above the Fold"):** Colocar la información más relevante en la parte superior inicial. Las personas buscarán hacia abajo (*scroll*) si la disposición facilita el escaneo y demuestra que vale la pena.
5. **Tipos de Atención:**
   * *Atención Focalizada:* Tareas únicas (ej. lectura). Requiere minimizar distracciones.
   * *Atención Dividida:* Multitarea (ej. tableros/dashboards). Requiere una jerarquía visual muy clara.
   * *Riesgo:* Sobrecarga cognitiva y Ley de Hick (a mayor número de opciones, mayor tiempo de decisión).

---

## 2. Percepción

Cómo se adquiere la información del mundo y se transforma en experiencias.
* **Implicación principal:** Diseñar representaciones fácilmente perceptibles (texto legible, íconos distinguibles).

### Estudios de Percepción Visual
* **Contraste vs. Bordes/Espacio en blanco:** Weller (2004) descubrió que las personas tardan menos en localizar elementos agrupados mediante bordes y espacios que solo utilizando contraste de color.

---

### Principios de la Gestalt aplicados al Diseño de Interfaces

* **Proximidad:** Los objetos cercanos en el espacio o el tiempo tienden a percibirse como un grupo. *Nota:* La proximidad se sobrepone a otras señales como el color. Un mal espaciado en un formulario puede hacer que el usuario asocie la etiqueta al campo equivocado.
* **Similitud:** Objetos con aspecto semejante (forma, ícono, color) se perciben con la misma función o categoría.
* **Continuidad:** La mente tiende a seguir caminos y patrones continuos y suaves. Se usan líneas o curvas para guiar la mirada hacia elementos clave.
* **Cierre:** Al observar una disposición compleja, llenamos los espacios en blanco de forma automática para completar un patrón reconocible (ej. logotipo de WWF).
* **Otros principios:** Simetría, Paralelismo, Parte-Todo, Simplicidad, Región Común.

---

### Implicaciones de Diseño para la Percepción
* Íconos con significado claro y fácil distinción.
* Bordes y espacios como formas efectivas de agrupar información.
* Sonidos audibles y diferenciables.
* Salida de voz con palabras claramente separadas y entonación adecuada.
* Texto altamente legible con contraste adecuado respecto al fondo.
* Retroalimentación táctil que comunique significados distintos.

---

## 3. Memoria

Implica la **codificación** y posterior **recuperación** del conocimiento.

* No podemos recordarlo todo: la memoria filtra y procesa lo atendido.
* **El contexto es vital:** Afecta enormemente la capacidad de recuperar información posteriormente (ej. no reconocer a un vecino al verlo en el tren fuera de su contexto habitual).
* **Reconocimiento vs. Recuerdo:** Somos mucho mejores *reconociendo* cosas que *recordándolas* de la nada.
* Recordamos menos detalles de objetos que hemos fotografiado que de aquellos que observamos directamente (Henkel, 2014).
* Es fácil recordar señales visuales (colores, ubicaciones, marcas) pero difícil aprender datos arbitrarios (números, fechas).

---

### El Mito del $7 \pm 2$

* **George Miller (1956):** Sugirió que la capacidad de almacenamiento inmediato en la memoria de corto plazo es de $7 \pm 2$ elementos (*chunks*). Estudios más recientes (Cowan, 2002) sugieren $4 \pm 1$.
* **Error común de diseño:** Muchos diseñadores aplican esto erróneamente limitando los menús, viñetas o pestañas a máximo 7 elementos.
* **¿Por qué es un error?:** En una pantalla, los usuarios **escanean visualmente** las opciones presentes (reconocimiento); no necesitan memorizar las opciones en su cabeza.

---

### Organización de Contenido Digital y Memoria

La gestión de archivos digitales involucra dos procesos de memoria principales (Lansdale & Edmonds, 1992):
1. **Recuerdo dirigido:** Búsqueda inicial orientada por un parámetro o categoría.
2. **Escaneo basado en reconocimiento:** Navegación sobre los resultados hasta identificar el elemento buscado.

**Implicaciones:**
* Las interfaces gráficas (GUI) superan a las líneas de comandos porque ofrecen opciones visuales para explorar y reconocer.
* Facilitar la codificación rica de archivos mediante colores, marcas/etiquetas, fechas e imágenes.
* Herramientas como SenseCam / Autographer demuestran cómo la captura pasiva de imágenes ayuda como prótesis de memoria en pacientes con Alzheimer.

---

## 4. Aprendizaje

* A las personas les resulta difícil aprender leyendo manuales extensos; prefieren **aprender haciendo** e interactuando activamente.

**Implicaciones de Diseño:**
* Diseñar interfaces que fomenten la **exploración segura**.
* Guiar y restringir los pasos del aprendiz para evitar errores fatales.
* La vinculación dinámica de conceptos y representaciones visuales/interactivas (ej. modelos 3D anatómicos) facilita el aprendizaje de temas complejos.

---

## 5. Leer, Hablar y Escuchar

* La facilidad con la que se procesa el lenguaje varía según el individuo (ej. personas con dislexia).
* Leer texto en pantalla suele ser más rápido que escuchar, pero escuchar requiere menor esfuerzo cognitivo.

**Implicaciones de Diseño:**
* Menús e instrucciones de voz breves.
* Acentuar la entonación en voces sintéticas para mejorar su comprensión.
* Permitir ajustar fácilmente el tamaño del texto.

---

## 6. Resolución de Problemas, Planificación y Toma de Decisiones

* Todo esto involucra **cognición reflexiva** (pensar conscientemente en opciones, consecuencias, escenarios).

**Implicaciones de Diseño:**
* Proveer información o funciones adicionales para usuarios que deseen profundizar.
* Utilizar ayudas computacionales simples (calculadoras, resúmenes) para respaldar la toma de decisiones rápidas.

---

## Marcos Cognitivos

Existen marcos teóricos que ayudan a predecir y explicar el comportamiento del usuario:

* **Internos (dentro de la mente):**
  1. Modelos Mentales
  2. Golfos de Ejecución y Evaluación
  3. Procesamiento de la Información
* **Externos (en el entorno y herramientas):**
  1. Cognición Distribuida
  2. Cognición Externa
  3. Interacción

---

### Modelos Mentales

* Son construcciones internas que los usuarios se forman sobre cómo funciona un sistema a partir de su experiencia previa.
* Les permiten hacer inferencias y predecir qué hacer en situaciones nuevas o ante fallas.
* **Meta del diseño:** Lograr que el modelo mental del usuario coincida con el **modelo conceptual** del producto.
* **Herramientas para comprenderlos:** Mapas de viaje (*Customer Journey Maps*) y Mapas de Empatía (que analizan lo que el usuario Ve, Escucha, Piensa/Siente y Dice/Hace).

---

### Modelo del Procesador Humano (Card, Moran & Newell, 1983)

* Modela el procesamiento humano en tres sistemas interactivos: **Perceptual, Cognitivo y Motor**, cada uno con tiempos de procesamiento y memorias específicas (ej. memoria de trabajo y memoria a largo plazo).
* Permite calcular cuantitativamente el tiempo que toma realizar una tarea.
* **Limitación:** Asume que todo ocurre dentro de la cabeza, ignorando la interacción compleja con el mundo real.

---

### Los Golfos de Ejecución y Evaluación (Norman)

* **Golfo de Ejecución:** La distancia entre la intención del usuario y las acciones que el sistema permite.
  * *Pregunta:* "¿Cómo hago esto? ¿Qué botones debo presionar?"
* **Golfo de Evaluación:** La distancia entre el estado físico del sistema y la percepción/interpretación del usuario de ese estado.
  * *Pregunta:* "¿Qué ha pasado? ¿Funcionó lo que acabo de hacer?"

---

### Cognición Distribuida

* Plantea que la cognición no ocurre solo de forma individual, sino que se distribuye entre **personas, artefactos físicos/digitales y el entorno** (Hutchins, 1995).
* Analiza cómo la información cambia de medio y se propaga entre diferentes agentes y representaciones (ej. el sistema de trabajo en la cabina de un avión o en una torre de control de tráfico aéreo).

---

### Cognición Externa

Explica cómo interactuamos con representaciones externas (mapas, notas, listas, calendarios) para reducir la carga en la mente:
* **Externalizar la memoria:** Escribir listas, notas o recordatorios para saber qué, cuándo y cómo hacer algo.
* **Descarga Computacional (*Computational Offloading*):** Usar herramientas físicas o digitales con representaciones para realizar cálculos más fácilmente (ej. pluma y papel para sumar).
* **Anotación y Rastreo Cognitivo:** Modificar representaciones (tachar, subrayar) o manipular físicamente elementos (reorganizar cartas o fichas de Scrabble) para facilitar la resolución de problemas.

---

## Resumen

* La cognición involucra procesos interconectados: atención, percepción, memoria, aprendizaje y lenguaje.
* El diseño de la interfaz influye directamente en qué tan bien los usuarios pueden percibir, atender, aprender y recordar sus tareas.
* Los marcos teóricos (modelos mentales, cognición distribuida y externa) permiten predecir comportamientos y diseñar productos mucho más efectivos.

---

## Referencias Bibliográficas

1. **Sharp, Helen; Rogers, Yvonne; Preece, Jenny.** *Interaction Design: Beyond Human-Computer Interaction*. John Wiley & Sons, 2015. Cap. 3.
2. **Benyon, David; Turner, Phil; Turner, Susan.** *Designing Interactive Systems: People, Activities, Contexts, Technologies*. Addison Wesley, 2014. Caps. 23, 24.
3. **Rutledge, Andy.** *Gestalt principles of perception*, 2008.
