# UNIVERSIDAD NACIONAL DE INGENIERÍA
### Facultad de Ciencias
**"Ciencia y Tecnología al Servicio del País"**

- **Curso:** CC451 - Interacción Humano Computadora
- **Docente:** Ciro Núñez Iturri
- **Semestre:** 2026-1

---

# Diseño de VUI con IA: Flujos, Herramientas y Práctica
*Arquitecturas Híbridas, RAG, Diseño Conversacional y Ética*

## Agenda de la Clase
1. **Arquitecturas y RAG:** Combinación de intents con LLMs y generación aumentada por recuperación.
2. **Diseño y Herramientas:** Principios conversacionales, personalidad y plataformas 2025.
3. **Casos y Mejores Prácticas:** Implementación real, manejo de quejas, testing y framework de Wharton.
4. **Ética y Futuro:** Privacidad, voz biométrica, regulación y tendencias 2025–2027.

---

## 1. Arquitecturas Híbridas y RAG

### Arquitecturas Híbridas para VUI
Las VUI modernas integran **intents tradicionales** con **LLMs** para equilibrar velocidad, costo y calidad:
- **Intent Router (Tradicional):** Maneja consultas simples y operaciones críticas determinísticas (ej. *"cancelar orden"*) de forma rápida y económica.
- **LLMs:** Procesan consultas complejas y abiertas (ej. *"¿qué me recomiendas para una cena romántica?"*), ofreciendo respuestas personalizadas y naturales sin sacrificar eficiencia.

### Retrieval Augmented Generation (RAG)
- **Definición:** Añade información externa y actualizada al contexto del LLM en tiempo real para generar respuestas basadas en hechos, evitando alucinaciones y mejorando la precisión.
- **Importancia en VUI Empresariales:** Permite actualizar el conocimiento sin reentrenar el modelo, citar fuentes para aumentar la confianza y resolver consultas específicas del negocio.

### Pipeline RAG Paso a Paso
1. **Fragmentación y Embedding:** Los documentos empresariales se dividen en fragmentos (*chunks*), se transforman en vectores (*embeddings*) y se almacenan en una base de datos vectorial.
2. **Consulta y Recuperación:** Se vectoriza la pregunta del usuario, se recuperan los $k$ fragmentos más similares de la base de datos y se insertan ordenados en el *prompt* junto con instrucciones claras.
3. **Generación de Respuesta:** El LLM redacta una respuesta fundamentada en los fragmentos recuperados (ej. políticas de devolución) y el módulo **TTS** la convierte en voz natural.

---

## 2. Principios de Diseño Conversacional y Personalidad

### Principios Fundamentales
1. **Personalidad Coherente y Guía de Voz:** Definir y documentar el tono, vocabulario, nivel de humor y empatía según el dominio (formal/técnico en banca vs. casual/entusiasta en *delivery*) para asegurar uniformidad entre desarrolladores.
2. **Revelación Progresiva (*Progressive Disclosure*):** Reducir la carga cognitiva presentando solo 2–3 opciones principales y revelando sub-menús según la elección del usuario, permitiendo interrupciones y opciones de escape (*"¿qué más puedo hacer?"*).
3. **Confirmaciones según Riesgo:**
   - *Bajo riesgo + alta confianza:* Confirmación implícita.
   - *Alto riesgo + baja confianza:* Repetición explícita y verbal.
4. **Prevención vs. Corrección:** En voz corregir es costoso; se previenen errores mediante *defaults* inteligentes, validación en tiempo real (ej. advertir límite de 10 pizzas ante un pedido de 50) y clarificación proactiva.
5. **Aprovechar el Contexto:** Adaptar la interacción según el **contexto físico** (ubicación y actividad), **contexto emocional** (estado mental y problemas inmediatos) y **contexto conversacional** (hilo actual o cambio de tema).
6. **Cooperar y Responder:** Construir confianza solicitando detalles ante preguntas vagas, sugiriendo alternativas cuando la respuesta es negativa y aportando valor adicional sin abrumar con exceso de datos.
7. **Variedad Conversacional:** Evitar la monotonía y el aburrimiento ofreciendo distintas variaciones naturales ante saludos o expresiones recurrentes.

### Diseño de Personalidad y Tono de Voz
Los humanos proyectan rasgos físicos y de personalidad incluso sobre voces incorpóreas. Para estructurarla de manera sistemática se emplean dos marcos:

- **Modelo Big 5 (OCEAN):**
  - **Openness (Apertura):** Disposición a probar cosas nuevas.
  - **Conscientiousness (Escrupulosidad):** Nivel de cuidado y diligencia.
  - **Extroversion (Extroversión):** Nivel de energía y sociabilidad.
  - **Agreeableness (Amabilidad):** Forma de interactuar con otros.
  - **Neuroticism (Neuroticismo):** Propensión a experimentar emociones negativas.
- **Modelo de Ecualización (*Equalization Model*):** Calibra el tono de voz en cuatro dimensiones continuas:
  - *Willingness:* Severe $\leftrightarrow$ Cautious $\leftrightarrow$ Funny.
  - *Style:* Rigid $\leftrightarrow$ Polite $\leftrightarrow$ Casual.
  - *Manner:* Brazen $\leftrightarrow$ Considerate $\leftrightarrow$ Servile.
  - *Mood:* Apathetic $\leftrightarrow$ Cheerful $\leftrightarrow$ Ecstatic.

---

## 3. Herramientas y Plataformas (2025)

| Plataforma | Enfoque Principal | Características Destacadas |
| :--- | :--- | :--- |
| **Voiceflow** | Diseño visual con integración LLM | Lienzo (*canvas*) visual con bloques (*Speak, Capture, If, API, AI*), conexión sin código con GPT-4 o Claude, carga de documentos para RAG y pruebas en tiempo real. |
| **Botpress** | Código abierto (*Open-source*) | Alto nivel de control y personalización para desarrolladores. |
| **Dialogflow CX** | Empresarial (Google Cloud) | Gestión de flujos complejos a escala corporativa. |
| **Amazon Lex V2** | Ecosistema AWS / Alexa | Integración nativa con servicios de Amazon y dispositivos Alexa. |

---

## 4. Casos de Estudio y Mejores Prácticas

### Caso de Estudio: Pizza Express
- **Arquitectura:** `Whisper (ASR) → Intent Router → Dialog Manager` para órdenes simples; consultas abiertas dirigidas a `GPT-4 + RAG` sobre el menú.
- **Resultados:** Reducción del tiempo de orden de **4 minutos a 90 segundos**, **95%** de comprensión, **78%** de resolución sin intervención humana y **30%** de ahorro en costos operativos.
- **Claves del éxito:** Entrenar RAG con FAQs reales, analizar *logs* continuos para ajustar el *router* y emplear TTS con voz local para generar conexión cultural.

### Manejo de Quejas con Empatía
- Ante señales de frustración, la VUI debe reducir la velocidad del habla, usar lenguaje empático, evitar excusas corporativas y ofrecer reparación inmediata (reposición o reembolso, número de ticket y cupón).
- Incluir derivación a un agente humano si persisten insultos y medir el **NPS (*Net Promoter Score*)** post-interacción.

### Testing Conversacional Real
- Evaluar con usuarios reales en **entornos ruidosos**.
- Medir **tasa de éxito de tarea**, **tiempo promedio**, **turnos por diálogo** y **satisfacción post-llamada**.
- Aplicar **pruebas A/B** para optimizar frases de confirmación y categorizar *logs* de fallos por etapa (ASR, NLU o lógica de negocio).

### Framework de Wharton: Uso de IA, Chatbots y Humanos

| Situación | Configuración | Cuándo Usarla | Ejemplos |
| :--- | :--- | :--- | :--- |
| **Situación 1** | **Solo Chatbots de IA** | Alto volumen, tareas repetitivas y bajo riesgo (viajes, *retail*, logística). | Facturación, seguimiento de equipaje, estado de reembolsos con auditorías ocasionales. |
| **Situación 2** | **Chatbots de IA con supervisión humana ligera** | Tareas repetitivas que requieren control de calidad (banca en línea, e-commerce, soporte TI). | Borradores de informes médicos revisados por radiólogos; derivación de casos complejos. |
| **Situación 3** | **Humanos asistidos por IA** | Alta complejidad y riesgo (consultas médicas, asesoría financiera, seguros, legal). | IA monitoriza llamadas en tiempo real para alertar errores de copago o sugerir acuerdos. |
| **Situación 4** | **Solo Humanos** | Industrias estrictamente reguladas donde la precisión es crítica. | Consultas preoperatorias o bufetes de abogados; la IA solo audita transcripciones *a posteriori*. |

---

## 5. Ética, Privacidad y Futuro de las VUI

### Checklist de Diseño Ético y Privacidad
1. **Transparencia y Consentimiento:** Informar explícitamente al usuario que interactúa con una IA, mostrar indicadores visuales cuando el micrófono esté activo, aplicar consentimiento granular, retención mínima de datos y permitir el borrado de grabaciones.
2. **Auditoría de Sesgos:** Evaluar y mitigar sesgos del ASR por género o acento, documentando las políticas de privacidad de forma clara y accesible.
3. **Riesgos de la Voz Biométrica:** La voz revela identidad (*voiceprint*), emociones, estado de salud y origen; se deben prevenir micrófonos siempre activos sin aviso y filtraciones de audio ambiental.
4. **Mitigación y Cumplimiento Legal:** Cifrar el audio en tránsito y en reposo, anonimizar *logs*, permitir *opt-out* de almacenamiento y cumplir con normativas como **GDPR**, **CCPA** y la **Ley N.° 29733** (Ley de Protección de Datos Personales en Perú).

### Tendencias (2025–2027) y Desafíos Pendientes
- **Tendencias:**
  - *VUI Ambientales Proactivas:* Detectan el contexto (ej. vestirse por la mañana) y ofrecen ayuda sin comandos previos.
  - *Inteligencia Emocional:* Detectan frustración, urgencia o satisfacción en el tono de voz y adaptan la respuesta en tiempo real.
  - *Conversaciones Continuas:* Eliminan las *wake words* al distinguir cuándo el usuario habla al sistema o a otras personas.
- **Desafíos Pendientes:**
  - *Problema Cocktail Party:* Separar múltiples voces simultáneas y ruido de fondo.
  - *Comprensión de Largo Plazo:* Recordar detalles tras conversaciones extensas (+30 minutos).
  - *Matices Culturales:* Interpretar humor e ironía locales.
  - *Confianza y Regulación:* Garantizar veracidad sin degradar la UX y adaptar el desarrollo al marco regulatorio.

---

## Resumen Final

- Las **arquitecturas híbridas** combinan la velocidad determinística de los *intents* tradicionales con la flexibilidad de los **LLMs**, mientras que **RAG** conecta el modelo a bases de conocimiento empresariales actualizadas para eliminar alucinaciones.
- El diseño de VUI efectivas exige aplicar **personalidad coherente** (modelos OCEAN y de ecualización), **revelación progresiva**, **confirmaciones ajustadas al riesgo**, **prevención proactiva de errores** y sensibilidad al **contexto físico, emocional y conversacional**.
- El **Framework de Wharton** establece cuándo automatizar por completo y cuándo mantener supervisión o liderazgo humano según el riesgo y la regulación del dominio.
- Debido al carácter biométrico de la voz, el despliegue responsable requiere **transparencia**, **auditoría de sesgos en ASR**, **cifrado** y estricto cumplimiento de marcos legales como la **Ley N.° 29733** y el **GDPR**.

---

## Referencias Bibliográficas

1. **UNI — Facultad de Ciencias.** *CC451 Interacción Humano Computadora — Diseño de VUI con IA: Flujos, Herramientas y Práctica*. Semestre 2026-1.
2. **Wharton University.** *Reimagining Customer Service Journeys with LLMs: A Framework for Chatbot Design and Workflow Integration*.
3. **Lewis, Patrick et al.** *Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks*. NeurIPS, 2020.
4. **Congreso de la República del Perú.** *Ley N.° 29733 — Ley de Protección de Datos Personales*.