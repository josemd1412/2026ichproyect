# SafeMine Hands-Free – Guía de voz y diseño conversacional (VUI)

Aplica las Lecciones 10 (*Interfaces de voz y IA*) y 11 (*Diseño de VUI con IA*) al asistente de SafeMine. Es la referencia obligatoria para escribir cualquier frase que diga o muestre el asistente, y para implementar el módulo de voz.

> Relacionado: requerimientos RF-03 a RF-09, RF-17 a RF-19, RF-28, RNF-05, RNF-09, RNF-10 y RNF-18 ([informe](../entregables/informe-avance-pc2.md) §4); arquitectura §5 y §5.1 ([arquitectura](arquitectura.md)).

---

## 1. Pipeline VUI de SafeMine (Lección 10)

La Lección 10 describe un pipeline moderno de 8 etapas. Así se implementa cada una en SafeMine:

| # | Etapa (Lección 10) | Implementación en SafeMine | Dónde |
| :---: | :--- | :--- | :--- |
| 1 | Captura y preprocesamiento (AEC, VAD, reducción de ruido) | `getUserMedia` con `echoCancellation`, `noiseSuppression` y `autoGainControl` activados. El *push-to-talk* actúa como VAD explícito: el usuario marca el inicio y el fin. | Frontend `core/voice` |
| 2 | Palabra de activación (*wake word*) | **Opcional y desactivada por defecto** ("Safe, reporto"), para ahorrar batería y por privacidad (RNF-16). El *push-to-talk* es el modo principal. | Frontend `core/voice` |
| 3 | ASR en *streaming* | Web Speech API con resultados parciales (transcripción en vivo en P03). Whisper como alternativa (D7). | Frontend / `/api/stt` |
| 4 | NLU (intención + entidades) | **Híbrido** (§2): comandos cortos con reglas deterministas; lenguaje libre al LLM, que extrae entidades (`tipo`, `zona`, `ubicacion`, `personasAfectadas`). | `CommandParser` + `triage` |
| 5 | Gestión del diálogo (DM) | Máquina de estados del reporte (`BORRADOR → ENVIADO…`) más los campos `faltantes` y `confianza` que deciden si se pregunta, se confirma o se envía. | Backend `reports`, frontend *store* |
| 6 | NLG | Plantillas revisadas del catálogo de *microcopy* (§7). El LLM solo redacta variaciones si está disponible; nunca inventa protocolos. | `content/microcopy` + `triage` |
| 7 | TTS en *streaming* | `speechSynthesis` del navegador, con velocidad 0.8×–1.3× y volumen del perfil. El *backchannel* ("Entendido…") se reproduce mientras se espera al LLM. | Frontend `core/voice` |
| 8 | Reproducción con *barge-in* | Presionar el botón o decir un comando mientras habla el TTS lo detiene en ≤ 200 ms y abre el micrófono (RF-28). | Frontend `core/voice` |

### 1.1 Presupuesto de latencia

La Lección 10 fija como objetivo < 700 ms hasta el primer audio. Con un LLM remoto de por medio, SafeMine divide la respuesta en tres momentos (RNF-05):

| Momento | Meta | Cómo se logra |
| :--- | :---: | :--- |
| Retroalimentación local (bip, vibración, borde) | ≤ 300 ms | No depende de la red |
| **Primera respuesta audible** (*backchannel*: "Entendido, lo reviso…") | **≤ 700 ms** | Frase local del catálogo, sin esperar al LLM |
| Semáforo y resumen completos | ≤ 4 s (p90) | LLM con *timeout* de 8 s y respaldo por reglas |

---

## 2. Arquitectura híbrida: reglas + LLM (Lecciones 10 y 11)

La Lección 11 recomienda un *intent router* determinista para operaciones críticas y un LLM para el lenguaje abierto. En SafeMine esto es un requisito de seguridad: **una emergencia nunca puede depender de un LLM**.

| Entrada | Se resuelve con | Motivo |
| :--- | :--- | :--- |
| "emergencia", "auxilio" o mantener presionado 2 s | **Reglas** (cliente) | Crítico: debe funcionar sin red y sin LLM |
| "sí", "envía", "confirmo", "cancelar", "corregir…", "ayuda", "más detalles", "habla más lento" | **Reglas** (`CommandParser`) | Respuesta inmediata y predecible |
| "¿qué pasó con mi reporte?" | **Reglas** + consulta a la API | Intención fija |
| Descripción libre del riesgo | **LLM** (triage) con validación Zod | Requiere comprensión del lenguaje natural |
| LLM caído, *timeout* o sin red | **Clasificador por reglas** (`rules-classifier`) | Respaldo; el reporte queda como "clasificación provisional" |

### 2.1 Recuperación de protocolos (RAG ligero, Lección 11)

Los protocolos no los genera el LLM: se **recuperan** del catálogo aprobado por HSE y se **citan**.

1. El LLM clasifica el `tipo` de riesgo.
2. Se recuperan del catálogo los protocolos de ese tipo, ordenados por coincidencia de palabras clave con la transcripción.
3. Se le entrega al LLM solo el protocolo recuperado para que lo resuma en ≤ 3 pasos, sin agregar contenido.
4. La respuesta cita la fuente: *"Según el protocolo P-DER-01: señaliza el área…"*.

Para un proyecto académico no hace falta una base de datos vectorial: el catálogo es pequeño (≥ 20 protocolos) y está indexado por `tipo`. Si crece, se pueden agregar *embeddings* sin cambiar la interfaz (arquitectura D13).

---

## 3. Personalidad del asistente (Lección 11)

**Nombre:** *Safe*. **Rol:** un compañero de seguridad con experiencia, calmado y confiable. No es un jefe ni un amigo bromista.

### 3.1 Modelo Big 5 (OCEAN)

| Rasgo | Nivel | Cómo se nota |
| :--- | :---: | :--- |
| Apertura (*Openness*) | Bajo-medio | No improvisa: usa frases conocidas y protocolos aprobados |
| Escrupulosidad (*Conscientiousness*) | **Alto** | Repite los datos críticos (zona, severidad) y confirma antes de enviar si hay riesgo |
| Extroversión (*Extroversion*) | Medio | Habla poco y claro; no rellena silencios |
| Amabilidad (*Agreeableness*) | **Alto** | Agradece, reconoce y nunca culpa |
| Neuroticismo (*Neuroticism*) | **Muy bajo** | Tono estable y calmado, sobre todo en emergencias |

### 3.2 Modelo de ecualización del tono

| Dimensión | Escala | Posición de Safe |
| :--- | :--- | :--- |
| *Willingness* | Severo ↔ Cauteloso ↔ Divertido | **Cauteloso** (más cerca de severo en emergencias) |
| *Style* | Rígido ↔ Cortés ↔ Casual | **Cortés**, con tuteo y palabras de obra o mina |
| *Manner* | Descarado ↔ Considerado ↔ Servil | **Considerado** |
| *Mood* | Apático ↔ Alegre ↔ Extático | **Alegre moderado** al reconocer; neutro al informar; calmado en emergencias |

### 3.3 Reglas de estilo

- Frases de ≤ 12 palabras. Primero lo esencial y luego el detalle si se pide (respuesta jerárquica).
- Tutea y usa el nombre del operario con moderación (como máximo 1 vez por interacción).
- Vocabulario del área (chute, shotcrete, andamio) según el perfil (RF-16).
- Sin palabras culpabilizadoras ni condescendientes, sin MAYÚSCULAS y sin "error", "inválido" ni "fatal" (Shneiderman, RNF-10).
- Siempre se identifica como asistente de IA en el primer uso y en la ayuda (transparencia).

---

## 4. Confirmaciones según el riesgo (Lecciones 10 y 11)

| | Confianza ≥ 0.8 | Confianza < 0.8 |
| :--- | :--- | :--- |
| **Verde** (bajo riesgo) | **Implícita:** "Listo, observación en zona 3. Lo envío." + deshacer 10 s | **Explícita:** "¿Es una observación en zona 3? ¿La envío?" |
| **Ámbar** | **Explícita:** "Derrame en zona 3, severidad media. ¿Lo envío?" | **Explícita + clarificación:** "¿Derrame de aceite o de agua?" |
| **Rojo** | **Explícita breve:** "Peligro en zona 3. ¿Envío la alerta?" | **Explícita breve** (si la confianza es < 0.6 o faltan datos: **aclaración** breve, como en cualquier severidad) |
| **Emergencia** | **Sin confirmación** (envía al instante; luego permite marcar "falsa alarma") | **Sin confirmación** |

La emergencia es la única excepción a la regla "más riesgo = más confirmación": ahí el costo de retrasar la ayuda es mayor que el de una falsa alarma.

---

## 5. Prevención de errores, revelación progresiva y memoria

**Prevención de errores > corrección** (en voz corregir es caro porque la interacción es secuencial):
- ***Defaults* inteligentes:** si el operario no dice la zona, se propone su zona actual: "¿Es en zona 3, donde estás?".
- **Validación en tiempo real:** "La zona 9 no existe en tu turno. ¿Zona 3 o 4?".
- **Clarificación proactiva con opciones cerradas:** máximo 3 opciones, también como botones grandes (P04b).
- **Corrección por campo:** "corregir, la zona es 4" cambia solo ese campo.

**Revelación progresiva:**
- La ayuda ofrece 3 ejemplos según la pantalla, no la lista completa de comandos.
- El protocolo se lee en ≤ 3 pasos y "más detalles" lee el resto.
- Siempre hay una vía de escape: "cancelar" o "¿qué más puedo hacer?".

**Memoria conversacional:**

| Nivel | Qué recuerda | Dónde | Control del usuario |
| :--- | :--- | :--- | :--- |
| Inmediata | El reporte en curso y los últimos turnos (para "corregir…") | *Store* del frontend | Se borra al enviar o cancelar |
| Sesión | Zona y turno actuales, reportes del turno | Sesión + sala | Se borra al cerrar sesión |
| Persistente | Vocabulario aprendido, preferencias de voz, emociones declaradas, racha | Perfil (BD) | Ver y borrar en P09; *opt-out* de emociones (Ley 29733) |

---

## 6. Contexto, emoción, frustración y derivación a una persona

- **Contexto físico:** ruido → respuestas más cortas y siempre con texto en pantalla; modo silencio si el operario lo activa.
- **Contexto emocional:** si declara o se infiere estrés → voz más lenta, frases más cortas y "Primero ponte a salvo" antes de cualquier instrucción (RF-17).
- **Frustración:** tras 2 fallos seguidos, se ofrece la ayuda; si vuelve a fallar, *"¿Quieres que avise a tu supervisor?"* (RF-19). Nunca se deja al operario en un bucle.
- **Marco de Wharton (Lección 11):** SafeMine corresponde a la **Situación 2, "IA con supervisión humana"**. La IA estructura y clasifica, y el supervisor valida, corrige la severidad y decide la acción (RNF-11). No es la Situación 1 (solo IA), porque hay riesgo para la vida.

---

## 7. Catálogo de frases con variedad conversacional

Cada intención tiene al menos 3 variantes, para evitar la monotonía (Lección 11). Se elige una al azar sin repetir la anterior.

| Intención | Variantes |
| :--- | :--- |
| *Backchannel* (mientras procesa) | "Entendido, lo reviso…" · "Ok, dame un segundo…" · "Recibido, lo estoy ordenando…" |
| Enviado + reconocimiento | "Enviado. Gracias por cuidar a tu equipo." · "Listo, ya le llegó a {supervisor}." · "Enviado. Es tu {n}.º reporte esta semana." |
| No entendió (1.ª vez) | "No logré entender la zona. ¿Me la repites?" · "Se cortó un poco. ¿Lo dices otra vez?" · "No te escuché bien. ¿Qué zona es?" |
| No entendió (2.ª vez) | "Te muestro unas opciones." (abre P08 o P04b) |
| Emergencia | "Alerta enviada. Primero ponte a salvo." · "Ayuda en camino. Aléjate del peligro." · "Ya avisé a {supervisor} y a la brigada." |
| Sin señal | "Sin señal. Lo guardé y lo envío apenas haya conexión." · "No hay conexión; tu reporte está a salvo en el celular." · "Lo envío en cuanto vuelva la señal." |
| Acuse del supervisor | "{Supervisor} recibió tu reporte." · "{Supervisor} ya está en eso." · "{Supervisor} asignó la limpieza." |

---

## 8. Comandos de voz distinguibles (Ley de Fitts aplicada a voz, Lección 13)

En voz, la "distancia" es la distancia semántica entre comandos y el "ancho" es qué tan distinto suena cada uno. Para reducir confusiones:
- Los comandos críticos son palabras **largas y fonéticamente distintas**: "emergencia", "cancelar", "corregir", "ayuda".
- Se aceptan sinónimos para confirmar ("sí", "envía", "confirmo", "dale"). Un "sí" aislado con baja confianza del ASR pide repetir.
- Ningún comando corto activa una acción irreversible. La emergencia por voz exige la palabra completa "emergencia".

---

## 9. Checklist ético y de privacidad (Lecciones 11 y 13)

- [ ] El asistente se identifica como IA (P00 y ayuda). Las clasificaciones muestran "Sugerido por IA".
- [ ] Indicador visible siempre que el micrófono está activo. Sin escucha continua salvo que se active la palabra de activación.
- [ ] Consentimiento granular en P00: voz, adaptación emocional y vocabulario, por separado.
- [ ] Retención mínima: no se guarda audio; las transcripciones se asocian al reporte y los *logs* de telemetría son anónimos (RNF-19).
- [ ] *Opt-out* y borrado de emociones y vocabulario aprendido en P09 (Ley N.° 29733).
- [ ] Auditoría de sesgo del ASR por acento y género (RNF-20).
- [ ] Cifrado en tránsito (HTTPS / WSS).
- [ ] Consistencia: triage con temperatura 0 o semilla fija. Modo silencio disponible.
