# UNIVERSIDAD NACIONAL DE INGENIERÍA
### Facultad de Ciencias
**"Ciencia y Tecnología al Servicio del País"**

- **Curso:** CC451 - Interacción Humano Computadora
- **Docente:** Ciro Núñez Iturri
- **Semestre:** 2026-1

---

# Evaluación UX con IA: Métodos Modernos
*Estrategias Avanzadas de Análisis de Experiencia de Usuario y Optimización Predictiva*

## Objetivos y Enfoque General
- Integrar **Inspección**, **Pruebas con Usuarios** y **Simulación con IA** como capas complementarias de una misma infraestructura de calidad.
- Aplicar un **Enfoque Híbrido (Automatización + Experto Humano)** que acelere los ciclos de evaluación, reduzca sesgos y garantice el cumplimiento normativo (salud, finanzas, regulación en Perú).
- Evaluar interfaces inteligentes modernas (chatbots, AR/VR, apps móviles, HMI vehicular y BCI) mediante métricas predictivas y auditorías éticas[cite: 111, 112, 113, 121, 122].

---

## Tendencias UX e IA (Nielsen, 2024)

Las nuevas heurísticas y tendencias de experiencia de usuario se agrupan en tres ejes pensados para chatbots, AR/VR y aplicaciones móviles:

| Eje de Tendencia | Componentes Clave | Descripción |
| :--- | :--- | :--- |
| **Estados y Modelos Predictivos** | Estados predictivos, modelos mentales multiplataforma y *guardrails* predictivos. | Anticipación de necesidades del usuario, coherencia entre dispositivos y barreras de seguridad en interacciones con IA. |
| **Sistemas y Adaptabilidad** | Deshacer IA, consistencia de sistemas de diseño y UI adaptable. | Reversibilidad de acciones automatizadas, escalabilidad/uniformidad de componentes e interfaces dinámicas según el contexto. |
| **Asistencia y Recuperación Inteligente** | Sugerencias contextuales, revelación progresiva con IA, recuperación guiada por LLM y ayuda tipo *Copilot*. | Ayuda proactiva en tiempo real, entrega escalonada de información, soporte conversacional avanzado y colaboración humano-IA[cite: 113]. |

---

## Principios y *Checks* para Experiencias de IA Éticas

### Fundamentos de Confianza y Control
- **Confianza y Transparencia:** Revelar explícitamente que el usuario interactúa con una IA y verificar la identidad del modelo.
- **Privacidad y Control:** Exigir mecanismos de *opt-out* claros y accesibles.
- **Previsibilidad y Gestión:** Asegurar consistencia en las respuestas y evitar *pop-ups* o interrupciones agresivas.

### *Checks* Esenciales de Implementación
1. **Verificación de identidad del modelo** y transparencia de autoría IA.
2. **Semilla de consistencia** para comportamientos predecibles.
3. **Modo silencio** para gestionar y limitar interrupciones[cite: 114].

---

## Proceso Híbrido de Evaluación UX (IA + Humano)

### Etapas del Proceso Híbrido
1. **Pre-filtrado con IA (10 min):** Plugins como *UIGenie* o *ChatGPT-Vision* detectan violaciones iniciales de diseño y usabilidad.
2. **Revisión Humana (90 min):** Un evaluador experto descarta falsos positivos y aporta matices culturales y emocionales.
3. **Recálculo de Severidad:** Priorización cuantitativa de hallazgos mediante una fórmula ponderada:

$$S = (I \times 0.4) + (F \times 0.3) + (R \times 0.2) + (C \times 0.1)$$

Donde:
- $I$: Impacto en tarea crítica ($40\%$).
- $F$: Frecuencia de aparición ($30\%$).
- $R$: Riesgo de dominio, como salud o finanzas ($20\%$).
- $C$: Confianza del modelo de IA ($10\%$)[cite: 115].

---

## Métodos Modernos de Evaluación UX con IA

### 1. Técnicas de Simulación y Carga Cognitiva
- **Perfiles Sintéticos con Datos de *Analytics*:** La IA genera perfiles dinámicos a partir de datos reales de comportamiento (ej. *Microsoft Clarity*, *Hotjar*), reemplazando a las *personas* estáticas escritas manualmente.
- **Simulación de Caminos Cognitivos (LLM):** Un LLM alimentado con datos de analítica simula la navegación y la toma de decisiones del usuario paso a paso.
- **Evaluación de Carga Mental en Miro:** Widgets de IA vinculan pantallas y objetivos evaluando visibilidad, interpretación y evaluación de metas para estimar la carga cognitiva mediante el índice **NASA-TLX**[cite: 116].

### 2. Evaluación de Visibilidad y Comprensión de la IA
- **Percepción de Acción:** Verificar si el usuario nota que puede interactuar con la IA (indicadores de escritura, botón *"Regenerar"*, funciones ocultas como autocompletado).
- **Manejo de Ambigüedad:** Evaluar si comprende respuestas ambiguas del LLM mediante citas de fuentes y opciones de clarificación.
- **Reconocimiento de Éxito Parcial:** Comunicar claramente estados de progreso y resultados parciales[cite: 117].

### 3. Sesión Asíncrona con *Stakeholders*
1. **Grabar recorrido** de la interfaz o prototipo.
2. **Comentarios en Loom** para recoger perspectivas multidisciplinarias.
3. **Moderación con IA** para sintetizar hallazgos y reducir costes logísticos.
4. **Votación en Slack** para acelerar el consenso sobre riesgos[cite: 118].

### 4. Evaluación de Accesibilidad UX (Enfoque Híbrido)
1. **Automatización con *axe-core*:** Detección inicial rápida de ~40 % de problemas comunes bajo estándares **WCAG 2.2** y **EAA**.
2. **Validación Experta:** Revisión humana profunda en contextos complejos usando lectores de pantalla (**NVDA**), control por voz, navegación *Switch*, orden de foco y texto alternativo.
3. **Asistencia con IA:** Auditoría de cumplimiento legal europeo en elementos dinámicos[cite: 119].

### 5. Auditoría de Sistemas de Diseño a Escala
- Exportación de componentes desde **Figma (API)** hacia un **LLM** contrastado contra guías como **Material Design 3**, **Zeroheight**, **Storybook** y **Chromatic AI**.
- Genera reportes estructurados con **ID de componente**, **tipo de violación**, **severidad** y **código de corrección (*tokens*)**[cite: 120].

---

## Adaptación de la Ley de Fitts a Nuevas Modalidades

La ecuación clásica de Fitts permanece vigente, pero la **distancia ($D$)** y el **ancho efectivo ($W$)** se redefinen según la modalidad de interacción:

$$T = a + b \cdot \log_2\left(\frac{D}{W} + 1\right)$$

| Modalidad | Definición de Distancia ($D$) | Definición de Ancho Efectivo ($W$) |
| :--- | :--- | :--- |
| **Táctil** | Distancia en píxeles hasta el objetivo. | Tamaño físico del objetivo táctil. |
| **Swipe (Gestos)** | Amplitud del gesto realizado. | Tolerancia del área y dirección del gesto. |
| **Voz** | Distancia semántica entre comandos. | Claridad y distinción fonética del comando. |
| **AR (Ocular)** | Amplitud de la sacada ocular. | Ángulo visual del objetivo virtual. |
| **BCI (Cerebral)** | Separación entre patrones de señal. | Claridad y estabilidad de la señal cerebral[cite: 121]. |

---

## Flujos de Trabajo y Casos de Estudio

### Flujo de Trabajo Operativo de Evaluación con IA (4 Fases)
1. **Planificación:** *Notion AI* genera el plan desde el PRD definiendo objetivos y métricas.
2. **Ejecución:** *Figma* (con plugins *Clarity* y *Stark*) realiza escaneo heurístico y de accesibilidad; *BrowserStack* ejecuta pruebas en más de 3,000 dispositivos reales.
3. **Análisis:** *Miro AI* agrupa hallazgos, *ChatGPT-Vision* inspecciona capturas y *Airtable* sugiere niveles de severidad.
4. **Reporte:** *Gamma* crea la presentación de resultados y *Jira* autogenera *tickets* priorizados[cite: 123].

### Sprint de Evaluación UX Distribuida (5 Días)
- **Día 1 (Preparación):** Carga de prototipo en *Maze* + pre-escaneo automatizado con IA.
- **Días 2–3 (Evaluación de Expertos):** Inspección colaborativa asíncrona en *Miro* entre distintas zonas horarias.
- **Día 4 (Consenso):** Resumen de consensos con IA y sesión de debate de severidad (1 hora) transcrita con *Otter.ai*.
- **Día 5 (Reporte y Acción):** Generación de presentación para *stakeholders* con IA y registro de correcciones en *Linear*[cite: 124].

### Casos de Estudio Aplicados
1. **HMI Vehicular (Seguridad Vial):**
   - *Problema:* Distracción visual cuando $\text{Velocidad} > 30\text{ km/h}$ según la distancia ojo-pantalla ($D$).
   - *Solución IA:* Simulación ultrarrápida con *Attention Insight* (1,000 mapas de calor en 30 s), agrandamiento contextual dinámico de botones (maximizando $W$ a 10 cm) y disparo por voz manos libres[cite: 122].
2. **Heurísticas y *Prompt Engineering* para Transparencia:**
   - *Intervención:* Incorporar advertencias de posibles errores, botón *"Regenerar"* y reglas estrictas de *prompt engineering* que obligan a citar `[fuente]` en afirmaciones factuales.
   - *Resultado:* Reducción del **35 %** en la tasa de alucinaciones reportadas[cite: 125].
3. **Optimización de Navegación AR con IA:**
   - *Problema:* Mediante *Reality Composer Pro* y simulación de *eye-tracking*, se detectó que el botón *"Guardar Ubicación"* era demasiado pequeño en visión periférica (ángulo mínimo de $2^\circ$ a $2\text{ m}$ según Ley de Fitts).
   - *Solución y Resultado:* Reemplazar la acción táctil por el comando de voz *"Save this spot"*, reduciendo el tiempo de completitud en **1.2 s** y disminuyendo la carga cognitiva[cite: 126].

---

## Riesgos, Limitaciones y Futuro de la Evaluación UX

### Riesgos y Obligaciones de Auditoría
- **Falsa sensación de completitud y sesgo:** La IA ignora matices culturales y sus datos de entrenamiento pueden invisibilizar problemas de usuarios marginados (exige diversidad obligatoria en *personas* sintéticas).
- **Dependencia excesiva y Propiedad Intelectual (IP):** El uso acrítico anula el juicio de diseñadores *junior* y los *fixes* sugeridos pueden reproducir código o diseños protegidos, haciendo obligatoria la auditoría de herramientas[cite: 127].

### Tendencias Futuras y el Rol del Curador Experto
- **Tendencias emergentes:** Generación masiva y evaluación de 1,000 variantes de UI en minutos, heurísticas neuromórficas para interfaces cerebro-computadora (**BCI**) y monitoreo continuo 24/7 mediante agentes autónomos[cite: 128].
- **De "Saber" a "Curar":** La inspección UX óptima combina la **velocidad y escala algorítmica de la IA** (análisis masivo de datos y patrones) con la **profundidad del curador experto humano** (juicio ético, empatía, contexto cultural e innovación)[cite: 129].

---

## Resumen Final

- La evaluación UX moderna integra **inspección automatizada con IA**, **simulación predictiva** (perfiles sintéticos, caminos cognitivos, mapas de calor) y **juicio experto humano** dentro de flujos híbridos acelerados.
- La **Ley de Fitts** extiende su aplicabilidad más allá de pantallas táctiles hacia gestos, voz, realidad aumentada (AR) e interfaces cerebro-computadora (BCI) mediante la redefinición contextual de $D$ y $W$.
- El rol del profesional de UX evoluciona de ejecutar pruebas manuales a actuar como **curador estratégico** que audita sesgos, protege la privacidad y garantiza experiencias seguras, accesibles y éticamente responsables.

---

## Referencias Bibliográficas

1. **UNI — Facultad de Ciencias.** *CC451 Interacción Humano Computadora — Evaluación UX con IA: Métodos Modernos*. Semestre 2026-1.
2. **Nielsen, Jakob.** *Nuevas Tendencias UX e IA (Heurísticas y Sistemas Adaptables)*. Nielsen Norman Group, 2024[cite: 113].
3. **Fitts, Paul M.** *The Information Capacity of the Human Motor System in Controlling the Amplitude of Movement*. Journal of Experimental Psychology, 1954[cite: 121].
4. **Hart, Sandra G.; Staveland, Lowell E.** *Development of NASA-TLX (Task Load Index): Results of Empirical and Theoretical Research*. Advances in Psychology, 1988[cite: 116].
5. **W3C.** *Web Content Accessibility Guidelines (WCAG) 2.2 & European Accessibility Act (EAA)*[cite: 119].