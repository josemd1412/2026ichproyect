# UNIVERSIDAD NACIONAL DE INGENIERÍA
### Facultad de Ciencias
**"Ciencia y Tecnología al Servicio del País"**

- **Curso:** CC451 - Interacción Humano Computadora
- **Docente:** Ciro Núñez Iturri
- **Semestre:** 2026-1

---

# Sesión 1: Interfaces de Voz y IA — Fundamentos y Tecnología
*Diseño Moderno de VUI en la Era de la IA Generativa*

## Agenda de la Clase
1. **Evolución de las VUI:** De comandos a conversaciones naturales.
2. **Fundamentos Técnicos:** ASR, NLU y síntesis de voz.
3. **IA Generativa y LLMs:** ChatGPT, Claude, Gemini.
4. **Arquitectura Moderna:** Sistemas híbridos y pipelines.
5. **Principios de Diseño:** Más allá de los comandos.
6. **Herramientas 2024–2025:** Voiceflow y alternativas.
7. **Casos de Estudio:** Proyecto práctico.

---

## Evolución de las VUI: Tres Generaciones

Las interfaces de voz modernas no reemplazan a las VUI tradicionales, sino que expanden sus capacidades combinando ambos enfoques:

| Generación | Periodo | Tecnología Base | Características y Ejemplos |
| :--- | :--- | :--- | :--- |
| **Primera Generación** | 2011–2019 | Intents y Slots (Entities) con comandos estructurados | Siri inicial, Alexa Skills básicas. Limitaciones en flexibilidad y manejo de variaciones lingüísticas. |
| **Segunda Generación** | 2020–2023 | NLU Avanzado con BERT y Transformers | Mejor comprensión contextual y personalización limitada. Alexa Skill Flows, Google Assistant Continued Conversation. |
| **Tercera Generación** | 2023–2026 | LLMs e IA Generativa | Conversaciones verdaderamente naturales, comprensión profunda del contexto y razonamiento. ChatGPT Voice, Claude, Gemini Live. |

---

## Pipeline Completo de un VUI Moderno

El flujo desde la voz del usuario hasta una respuesta natural se estructura en **8 etapas asíncronas en tiempo real**:

1. **Captura y Preprocesamiento de Audio (Entrada):**
   - **AEC (Cancelación de Eco Acústico):** Evita que el micrófono se sature con la propia voz del asistente.
   - **VAD (Detección de Actividad de Voz):** Identifica cuándo habla el usuario y cuándo hay silencio para segmentar el audio.
   - **Reducción de Ruido:** Filtra sonidos de fondo para aislar la voz humana.
2. **Detección de Palabra de Activación (*Wake Word*):**
   - Mantiene el dispositivo en bajo consumo hasta escuchar la frase de activación (ej. *"Oye, asistente"*, *"Okay Nabu"*).
   - Se procesa localmente en el hardware para garantizar privacidad y velocidad.
3. **Reconocimiento Automático del Habla (ASR):**
   - Convierte el audio en texto mediante **ASR en streaming**, generando transcripciones parciales en vivo mientras el usuario aún habla para reducir la latencia percibida.
4. **Comprensión del Lenguaje Natural (NLU):**
   - Extrae el significado de la emisión (*utterance*) identificando la **Intención (*Intent*)** (qué quiere hacer el usuario, ej. `reproducir_musica`) y las **Entidades (*Slots*)** (detalles específicos como canción o ciudad).
5. **Gestión del Diálogo (DM) y Agente LLM (Núcleo):**
   - Capa de pensamiento que mantiene el contexto de turnos anteriores, razona sobre la petición, decide si invocar herramientas externas (*Function Calling* / APIs) y formula la acción o respuesta.
6. **Generación de Lenguaje Natural (NLG):**
   - Formula el texto final coherente y contextual. En arquitecturas con LLM, las capas NLG y DM están fusionadas.
7. **Síntesis de Voz (TTS):**
   - Convierte el texto en audio mediante **TTS en streaming**, comenzando a generar voz antes de que el LLM termine de escribir toda la respuesta.
8. **Reproducción y *Barge-in* (Salida):**
   - Reproduce el audio al usuario permitiendo el ***Barge-in*** (interrupción natural): si el usuario empieza a hablar mientras el asistente responde, el sistema detiene inmediatamente el TTS y reactiva el ASR.

### El Secreto del Diseño Moderno: Latencia, Streaming y Asincronía
- **Arquitectura productor-consumidor:** Etapas asíncronas sin bloqueo entre sí.
- **Streaming bidireccional:** ASR en streaming (texto parcial mientras habla) y TTS en streaming (audio parcial mientras genera).
- **Objetivo de latencia:** Tiempo inferior a **700 ms** desde que el usuario termina de hablar hasta el primer audio percibido.

---

## Fundamentos Técnicos: ASR, NLU y TTS

### Datasets de Referencia para ASR Moderno
- **Common Voice (Mozilla):** +80 idiomas, +20,000 horas validadas, código abierto con metadatos demográficos.
- **VoxPopuli:** 15 idiomas europeos, ~1,800 horas del Parlamento Europeo con alineaciones multilingües.
- **MLS (Multilingual LibriSpeech):** 8 idiomas (incluyendo español e inglés), ~6,000 horas basadas en audiolibros LibriVox.
- **Babel Dataset (IARPA):** ~25 idiomas de bajos recursos (~80 h/idioma) de habla telefónica conversacional.
- **M-AILABS Speech Dataset:** 9 idiomas, ~1,000 horas de audiolibros de dominio público.
- **MediaSpeech:** 8 idiomas (~80 h/idioma) de grabaciones profesionales de noticias.
- **COVOST:** Dataset multilingüe de traducción voz-a-texto basado en Common Voice (11 idiomas origen a inglés; inglés a 15 idiomas destino).

### NLU: De Intents Tradicionales a Comprensión Profunda con LLMs

| Criterio | Enfoque Tradicional | Enfoque Moderno con LLMs |
| :--- | :--- | :--- |
| **Funcionamiento** | Definición manual de intents y slots por adelantado (ej. `OrderPizza` + `{size, topping}`). | *Function calling* automático y extracción dinámica de múltiples parámetros y exclusiones. |
| **Flexibilidad** | Baja tolerancia a variaciones lingüísticas y consultas complejas. | Maneja lenguaje natural sin restricciones y razona sobre información ambigua o faltante. |
| **Contexto y Mantenimiento** | Mantenimiento costoso al añadir nuevos intents; contexto limitado. | Entiende contexto multi-turno y se adapta sin necesidad de reentrenamiento. |

### TTS de Nueva Generación
- **Evolución tecnológica:** Concatenativo (2000s) $\rightarrow$ Paramétrico (2010s) $\rightarrow$ Neural (2015+) $\rightarrow$ Clonación de voz (2023+).
- **Tecnologías actuales:**
  - **ElevenLabs:** Clonación con 1 minuto de audio en más de 29 idiomas.
  - **Google WaveNet:** Más de 220 voces con control SSML.
  - **VALL-E:** Clonación de voz *zero-shot*.
- **Características clave:** Prosodia natural (entonación y pausas contextuales), expresividad emocional, multilingüismo (*code-switching* con el mismo *voice ID*) y personalización de marca.

---

## IA Generativa y Arquitectura Híbrida (2026)

### Modelos Principales de IA Generativa para Voz (2026)
- **GPT-Live:** Modelos de voz en tiempo real (*Realtime 2.0 API*) y traducción.
- **Claude Opus 4.7:** Acepta dictado por voz como entrada (sin salida de voz nativa).
- **Gemini Audio:** Nativamente multimodal, soporta entrada y salida de audio.
- **Qwen 3.6 Max-Preview / Assembly AI:** Especializados en streaming de voz en tiempo real (STT y TTS).

### Arquitectura Híbrida de VUI
Los LLMs puros presentan limitaciones en producción: **costo elevado a escala, comportamiento no determinístico, latencia (500 ms – 2 s) y riesgo de alucinaciones**. La solución es una **Arquitectura Híbrida** gobernada por una *Hybrid Control Layer*:
- **Gestor de Diálogo Tradicional:** Maneja flujos transaccionales simples, llenado estricto de slots y respuestas exactas.
- **Pipeline LLM:** Gestiona consultas complejas, manejo de quejas, razonamiento contextual, personalización y recuperación generativa ante fallos (*Generative Fallback & Repair*).

---

## Principios de Diseño de VUI Modernas

### 1. Diseño de Personalidad
La VUI debe mantener una personalidad consistente y acorde al dominio mediante tono, vocabulario, humor y nivel de empatía.
- *Ejemplo Formal (Banca):* *"Buenos días, banca digital. Confirmo transferencia de 500 soles."*
- *Ejemplo Casual (Pizzería):* *"¡Hola! ¿Listo para algo delicioso? ¡Genial! Tu pizza está en camino."*

### 2. Revelación Progresiva (*Progressive Disclosure*)
Evitar abrumar al usuario listando todas las funciones disponibles desde el inicio.
- **Estrategia:** Comenzar con 2–3 opciones principales, revelar sub-opciones según la elección, permitir interrupciones y ofrecer vías de escape.

### 3. Confirmaciones Inteligentes
Ajustar el nivel de confirmación según el riesgo y la confianza de reconocimiento:
- **Bajo riesgo / Alta confianza:** Confirmación implícita (ej. *"Ok, un helado de chocolate"*).
- **Alto riesgo / Baja confianza:** Confirmación explícita con repetición de datos críticos (ej. *"¿Confirmas cancelar pedido #1234?"*).

### 4. Prevención de Errores (*Error Prevention > Error Handling*)
En voz, corregir es más costoso que en una GUI porque la interacción es secuencial. Se previene restringiendo el *input* abierto mediante:
1. **Defaults inteligentes:** Usar historial reciente (*"Enviando a Jr. Las Flores 123"*).
2. **Validación en tiempo real:** Informar límites inmediatamente (*"Máximo 10 pizzas por pedido"*).
3. **Clarificación proactiva:** Acotar opciones (*"¿Tamaño personal, mediana o familiar?"*).

### 5. Memoria Conversacional
- **Memoria Inmediata:** Contexto de los últimos 1–5 turnos de la sesión.
- **Memoria de Sesión:** Contexto completo de la conversación actual.
- **Memoria Persistente:** Recordatorios entre sesiones (requiere transparencia, control de costos y cumplimiento de privacidad como **GDPR** con opción de borrado).

### 6. Multimodalidad Inteligente
Combinar voz (ideal para *input* rápido y manos libres) con pantallas (ideal para información densa y selección múltiple):
- **Voz + Pantalla:** Mostrar opciones visuales (ej. Alexa Show / Google Hub) y seleccionar por voz (*"La del medio"*).
- **Voz $\rightarrow$ Mobile:** Ejecutar orden por voz en auto y enviar recibo/tracking a la app.
- **App $\rightarrow$ Voz:** Transferir al asistente de voz cuando el usuario enfrenta dificultad en la interfaz gráfica.

---

## Resumen Final

- Las interfaces de voz evolucionaron desde sistemas rígidos basados en *intents* y *slots* hacia arquitecturas conversacionales impulsadas por **LLMs multimodales**.
- Un pipeline VUI moderno consta de **8 etapas asíncronas** (Captura de audio, Wake Word, ASR, NLU, DM/LLM, NLG, TTS y Reproducción con *Barge-in*) optimizadas mediante **streaming** para lograr una latencia **menor a 700 ms**.
- En entornos productivos, las **arquitecturas híbridas** equilibran la precisión determinística de los gestores tradicionales con el razonamiento flexible de los LLMs.
- La IA generativa no reemplaza los fundamentos del diseño conversacional (personalidad, *progressive disclosure*, confirmaciones por riesgo, prevención de errores, memoria y multimodalidad), sino que los potencia.

---

## Referencias Bibliográficas

1. **UNI — Facultad de Ciencias.** *CC451 Interacción Humano Computadora — Sesión 1: Interfaces de Voz y IA (Fundamentos y Tecnología)*. Semestre 2026-1.
2. **Ardila, Rosana et al.** *Common Voice: A Massively-Multilingual Speech Corpus*. Mozilla / LREC, 2020.
3. **Wang, Changhan et al.** *VoxPopuli: A Large-Scale Multilingual Speech Corpus for Representation Learning, Semi-Supervised Learning and Interpretation*. ACL, 2021.
4. **Pratap, Vineel et al.** *MLS: A Large-Scale Multilingual Dataset for Speech Research*. Interspeech, 2020.
5. **Wang, Chengyi et al.** *Neural Codec Language Models are Zero-Shot Text to Speech Synthesizers (VALL-E)*. Microsoft Research, 2023.