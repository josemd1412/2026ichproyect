# SafeMine Hands-Free – Hoja de ruta (roadmap)

Plan de acción para terminar el proyecto, a partir de la documentación actual.

| Documento | Qué aporta al plan |
| :--- | :--- |
| [`entregables/labpc2.md`](entregables/labpc2.md) · [`entregables/labpc3.md`](entregables/labpc3.md) | Qué se evalúa en la PC2 y en la PC3 |
| [`entregables/informe-avance-pc2.md`](entregables/informe-avance-pc2.md) | Requerimientos (§4), matriz de trazabilidad (§6), criterios de usabilidad (§8), pantallas (§10) y Gantt (§11) |
| [`propuesta.md`](propuesta.md) | Historias de usuario (HU) con prioridad MoSCoW |
| [`requerimentos/casos-de-uso.md`](requerimentos/casos-de-uso.md) | Casos de uso (CU) |
| [`desing/arquitectura.md`](desing/arquitectura.md) | Stack, módulos, API y estructura del repositorio |
| [`desing/guia-de-voz.md`](desing/guia-de-voz.md) | Diseño conversacional (Lecciones 10–11): pipeline VUI, personalidad, confirmaciones, frases |
| [`evaluacion/plan-evaluacion.md`](evaluacion/plan-evaluacion.md) | Plan de evaluación (Lecciones 12–13): DECIDE, proceso híbrido IA + experto, severidad |
| [`entregables/informe-avance-pc3.md`](entregables/informe-avance-pc3.md) | Plantilla del informe de la PC3 (evidencias, capacidades, 80 %) |

> **Fechas:** siguen el Gantt del informe (§11), que es tentativo (inicio 16/11/2026). Si cambia el calendario del curso, se ajustan el Gantt y esta hoja de ruta a la vez.
> ⚠️ **Fecha de la PC3:** la rúbrica dice "miércoles 11 de nov", que ya pasó; parece copiada de otro semestre. Se usa el 29/12 como fecha tentativa hasta confirmar la oficial con el docente.
> **Ejecución con agentes:** el grafo de dependencias, las tareas que pueden ir en paralelo y el protocolo de bandera verde están en [`grafo.md`](grafo.md).
> **Responsables:** _Integrante 1_ (análisis + frontend), _Integrante 2_ (prototipo + frontend) e _Integrante 3_ (backend + LLM), según la tabla de responsables del Gantt.

---

## Resumen de fases

| Fase | Periodo | Objetivo | Hito |
| :--- | :--- | :--- | :--- |
| 1. Cierre de la PC2 | 25/11 → 10/12 | Completar lo que falta del entregable de la PC2 | 🏁 **Entrega PC2 (11/12)** |
| 2. Base del proyecto | 11/12 → 13/12 | Repositorio, herramientas y esqueleto que corre | Esqueleto funcionando |
| 3. Construcción del MVP | 14/12 → 28/12 | Implementar las HU por incrementos, **celular primero** | MVP completo con datos simulados |
| PC3. Avance al 80 % | 24/12 → 28/12 (en paralelo al final de la Fase 3) | Interfaz celular completa, evaluación formativa y entregables de la PC3 | 🏁 **Entrega PC3 (29/12, tentativo)** |
| 4. Evaluación | 29/12 → 02/01 | Medir los criterios de usabilidad y los RNF | Informe de evaluación |
| 5. Iteración | 03/01 → 07/01 | Corregir lo que encontró la evaluación | Versión mejorada |
| 6. Cierre y entrega final | 08/01 → 10/01 | Documentación, README, LICENSE y video | 🏁 **Entrega final (11/01)** |

**Orden de prioridad en todo el proyecto:**
1. HU **Must** en la interfaz **celular**.
2. HU **Must** en la interfaz desktop.
3. HU **Should**.
4. HU **Could**, solo si sobra tiempo.

---

## Fase 1 – Cierre de la PC2 (25/11 → 10/12)

La documentación de análisis y diseño ya existe. Falta lo que no puede generarse automáticamente y los artefactos visuales.

### 1.1 Análisis (rúbrica: 13 pts)
- [ ] **Validar a los stakeholders y las personas** (§2). La rúbrica pide un análisis *no automatizado*: el equipo revisa, discute y ajusta las 6 partes interesadas y las 3 personas. Si es posible, se hacen 2 o 3 entrevistas breves con operarios o supervisores reales (o con conocidos del rubro) y se registran sus aportes.
- [ ] Validar las suposiciones S1–S5 (§1.3) que se puedan comprobar con esas entrevistas.
- [ ] Revisar las prioridades MoSCoW de los RF y RNF (§4) en equipo.
- [ ] Revisar que la matriz de trazabilidad (§6) cubra todos los RF y RNF (5 pts).
- [ ] Reemplazar _Integrante 1/2/3_ por los nombres reales en el informe y en el Gantt.
- [ ] Ajustar las fechas del Gantt (§11) al calendario oficial y a la fecha de entrega de la PC2.

### 1.2 Alternativas de diseño (2 pts)
- [ ] Pasar los bocetos ASCII de las alternativas A, B y C (§9) a bocetos visuales (papel escaneado o Figma), en formato celular.
- [ ] Adjuntar los bocetos al informe y mantener la tabla de evaluación y los Seis Sombreros.

### 1.3 Diseño óptimo de fidelidad media (3 pts)
- [ ] Prototipo en **Figma**, **celular primero**, de las pantallas del inventario (§10.1):
  - Celular: P00–P09 (operario) y S01 compacto, S02 y S03 (supervisor).
  - Desktop: S01 completo, H01 y H02.
- [ ] Aplicar en el prototipo las decisiones de accesibilidad (§2.3):
  - botones ≥ 20 mm;
  - contraste ≥ 7:1;
  - semáforo con forma + texto;
  - 3 temas.
- [ ] Conectar las pantallas en Figma según el diagrama de interacciones (§10.2).
- [ ] Grabar la **simulación completa del flujo** recorriendo los Flujos 1–4 (§10.3) en el prototipo.

### 1.4 Repositorio (parte de los 3 pts de diseño)
- [ ] Crear el repositorio en GitHub con esta documentación.
- [ ] Agregar `LICENSE` (MIT) y un `README.md` inicial: descripción, enlaces a los documentos y estado del proyecto.

### 1.5 Entrega y sustentación (4 pts)
- [ ] Cada integrante redacta su `mi-aporte-nombre-apellido.doc` con evidencias de su aporte.
- [ ] Grabar el video grupal: 2 min por integrante, **≤ 6 min con 3 integrantes**. Debe mostrar stakeholders, HU, RF/RNF, los 3 prototipos, la simulación del mejor prototipo y el Gantt.
- [ ] Empaquetar `CC451-PCL02-Proy-<Nombre_apellido>.zip` y entregarlo antes del plazo.

---

## Fase 2 – Base del proyecto (11/12 → 13/12)

Gantt: *Arquitectura y repositorio base*. Estructura según `arquitectura.md` §9.

- [ ] Monorepo con npm workspaces: `frontend/`, `backend/` y `shared/`, en TypeScript.
- [ ] **Backend:**
  - Fastify + `fastify-type-provider-zod` + Socket.IO + Prisma con SQLite (§1.1 de la arquitectura).
  - Endpoint `/api/health`.
- [ ] **Frontend:**
  - React + Vite + `vite-plugin-pwa` (manifest, *service worker*).
  - `MobileShell` y `DesktopShell` vacíos.
  - Tokens de diseño: colores del semáforo, tipografía y 3 temas.
- [ ] **`shared/`:** esquemas Zod iniciales (`TriageResult`, eventos de WebSocket).
- [ ] `prisma/schema.prisma` con el modelo de datos (arquitectura §7) y una primera migración.
- [ ] `.env.example` con `LLM_PROVIDER`, `LLM_MODEL`, `ANTHROPIC_API_KEY`, `OLLAMA_URL` y `JWT_SECRET`.
- [ ] ESLint + Prettier (calidad del código, criterio 5 de la PC3).
- [ ] Scripts `npm run dev`, `npm run build`, `npm start`, `npm test` (Vitest) y `npm run lint`. HTTPS local con `mkcert` para probar el micrófono en el celular.

**Criterio de terminado:** `npm run dev` levanta todo; la PWA abre en un celular de la red local por HTTPS y muestra la pantalla vacía de P02; `/api/health` responde.

---

## Fase 3 – Construcción del MVP (14/12 → 28/12)

Se construye por **incrementos verticales** (cada uno funciona de punta a punta), **celular primero**. Los incrementos 3.2 y 3.3 avanzan en paralelo entre el frontend (Integrantes 1 y 2) y el backend (Integrante 3).

### 3.1 Inicio de turno y salas (14/12 → 16/12)
- **HU:** HU-01 (M), HU-24 (M) · **RF/RNF:** RF-01, RF-02, RF-13, RNF-07, RNF-09 · **CU:** CU-01 · **Pantallas:** P00, P01, P09
- [ ] Login con PIN o QR, JWT con roles y redirección según el rol.
- [ ] Consentimiento en el primer uso (P00).
- [ ] Unirse automáticamente a la sala `zona-turno` y mostrar la presencia.
- [ ] Perfil con preferencias de voz, **modo silencio** y tema, persistidas en el servidor.
- [ ] Consentimiento granular (voz, emociones, vocabulario por separado) e indicador de micrófono activo (Ley 29733, RNF-09).

### 3.2 Reporte por voz de punta a punta (14/12 → 20/12) · *núcleo del producto*
- **HU:** HU-02, HU-03, HU-04, HU-05, HU-06 (todas M) · **RF/RNF:** RF-03 a RF-09, RF-23, RF-28, RNF-01 a RNF-05, RNF-14, RNF-18 · **CU:** CU-02, CU-03 · **Pantallas:** P02, P03, P04, P04b, P05
- [ ] Frontend: `SpeechInput` con Web Speech (y Whisper como alternativa si da el tiempo), `PushToTalkButton`, transcripción en vivo y patrones de vibración.
- [ ] **Capa de control híbrida** (guía de voz §2): `CommandParser` determinista para emergencia, sí, cancelar, corregir y ayuda (funciona sin red); el lenguaje libre va al LLM.
- [ ] ***Backchannel*** local ≤ 700 ms y ***barge-in*** (RF-28): presionar el botón corta el TTS en ≤ 200 ms.
- [ ] Backend: módulo `triage` + `llm-gateway` con `MockProvider` primero, luego `AnthropicProvider` y `OllamaProvider`. Validación Zod con reintento y `rules-classifier` como respaldo.
- [ ] Catálogo de protocolos en la base de datos y **RAG ligero**: recuperación por tipo + palabras clave y cita del identificador en la respuesta (RF-07). Triage con temperatura 0.
- [ ] Semáforo a pantalla completa (color + forma + texto), resumen por TTS y en texto, y **confirmación según riesgo** (implícita para verde con confianza ≥ 0.8; explícita en los demás casos, RF-08).
- [ ] Corrección por campo (CU-03).

### 3.3 Supervisor en tiempo real (celular), emergencia y deshacer (18/12 → 23/12)
- **HU:** HU-07 (M), HU-15 (M), HU-16 (M), HU-08 (S), HU-09 (S) · **RF/RNF:** RF-10, RF-11, RF-12, RF-14 (vista compacta), RF-15, RF-25, RNF-05, RNF-08, RNF-11 · **CU:** CU-04, CU-05, CU-07 · **Pantallas:** P06, P07, S01 (compacto), S02, S03
- [ ] Eventos `report:new`, `alert:emergency`, `report:updated` y `report:voided`.
- [ ] *Overlay* de alerta (S02) y detalle (S03) con Recibido, Asignar, Cerrar y Anular. Cada transición se registra en `report_events`.
- [ ] Acuse al operario por voz y vibración, y P07 "Mis reportes".
- [ ] Emergencia: mantener presionado 2 s o decir "emergencia", sin confirmación, a la sala y a la brigada.
- [ ] Deshacer durante 10 s.

### 3.4 Offline (21/12 → 23/12)
- **HU:** HU-10 (S) · **RF/RNF:** RF-20, RNF-06 · **CU:** CU-13
- [ ] Cola en IndexedDB y clasificador por reglas en el cliente (desde `shared/`).
- [ ] Sincronización al reconectar, con las emergencias primero, y aviso "Tu reporte ya fue enviado".

### 3.5 Personalización y diseño emocional (21/12 → 26/12)
- **HU:** HU-11 (M), HU-13 (M), HU-14 (M), HU-12 (S), HU-18 (S) · **RF/RNF:** RF-16 a RF-19, RNF-10, RNF-12 · **CU:** CU-06, CU-08, CU-12 · **Pantallas:** P05, P08, P09
- [ ] Vocabulario aprendido: se agrega tras 2 correcciones y se puede ver y borrar en P09.
- [ ] Emoción declarada o inferida, con adaptación de tono, longitud y velocidad. Se puede desactivar.
- [ ] Reconocimiento: mensajes variados, racha, insignias y botón **"Reconocer"** del supervisor.
- [ ] Ayuda contextual por voz y cuadrícula de tarjetas de riesgo (P08).
- [ ] Catálogo de *microcopy* según la [guía de voz](desing/guia-de-voz.md): personalidad, ≥ 3 variantes por intención y pautas de Shneiderman (RNF-10).
- [ ] Derivación al supervisor tras 2 fallos o frustración (RF-19).
- [ ] *Opt-out* y borrado de emociones y vocabulario en P09.

### 3.6 Interfaz desktop, HSE y datos simulados (24/12 → 28/12)
- **HU:** HU-17 (M), HU-21 (M), HU-22 (M), HU-19 (S) · **RF/RNF:** RF-14 (vista completa), RF-21, RF-23, RF-24, RNF-13, RNF-17 · **CU:** CU-09, CU-11 · **Pantallas:** S01 completo, S03, H01
- [ ] `DesktopShell` con varias columnas (lista + detalle), filtros y navegación por teclado (WCAG 2.2 AA).
- [ ] H01: indicadores por zona, tipo, severidad y tiempo de cierre, precisión de la IA y exportación CSV.
- [ ] `npm run seed`: ≥ 10 usuarios, 3 zonas, 2 turnos, ≥ 20 protocolos, ≥ 60 reportes y ≥ 100 términos de vocabulario.
- [ ] `npm run simulate`: reportes en vivo para la demostración.
- [ ] Cambio de proveedor de LLM por `.env`, verificado con los 3 adaptadores.

### 3.7 Telemetría conversacional (21/12 → 23/12)
- **HU:** HU-26 (S) · **RF/RNF:** RNF-05, RNF-19, RNF-20
- [ ] Módulo `telemetry`: eventos anónimos por etapa (ASR, LLM, lógica), turnos por diálogo y latencias.
- [ ] Endpoint `/telemetry/summary` con fallos por etapa, latencias p90 y WER por grupo de auditoría.

### 3.8 Opcionales (solo si sobra tiempo)
- HU-20 (C) Protocolos y vocabulario (H02, CU-10), HU-23 (C) reporte anónimo, HU-25 (C) adjuntar foto.

**Criterio de terminado de la fase:** todas las HU **Must** cumplen sus criterios de aceptación en celular, y en desktop las que aplican. Los Flujos 1–4 del informe (§10.3) funcionan con datos simulados.

---

## Entrega PC3 – Prototipo funcional al 80 % (24/12 → 28/12)

Rúbrica: [`labpc3.md`](entregables/labpc3.md). Informe: [`informe-avance-pc3.md`](entregables/informe-avance-pc3.md). La PC3 corresponde a la **interfaz celular completa**: incrementos 3.1 a 3.5 y 3.7, más el seed de 3.6.

**Meta del 80 %:** 14/16 pantallas (87.5 %) y 21/23 HU Must + Should (91 %). Si hay retraso, se pueden recortar HU-10 y HU-12 y queda en 83 %.

**Alcanzado (30/11/2026):** 15/16 pantallas (93.8 %) y 23/23 HU Must + Should con código (20 con todos sus criterios probados; HU-01, HU-11 y HU-12 parciales). Detalle en el [informe PC3](entregables/informe-avance-pc3.md) §2–§4.

### PC3.1 Evaluación formativa (24/12 → 25/12)
- [x] Pre-filtrado con IA de las capturas + escaneo *axe-core* y Lighthouse (plan de evaluación §4).
- [x] Revisión heurística (Nielsen + heurísticas VUI de la guía de voz) y recorrido cognitivo de los Flujos 1–4.
- [x] Calcular la severidad *S* de cada hallazgo y corregir los de *S* ≥ 4 antes de la entrega.

### PC3.2 Evidencias y entrega (27/12 → 28/12)
- [x] Capturas de las 14 pantallas en 360 px (script automático) y enlaces al código de cada módulo.
- [x] Completar el informe PC3 (pendiente la revisión del equipo): evidencia por HU (§3), avance de la matriz (§4), capacidades obligatorias (§5), pantallas (§6), calidad (§7).
- [x] Actualizar la columna *Estado* de la matriz (informe PC2 §6) a Implementado o Verificado.
- [ ] Publicar el código en GitHub (`main` al día, `lint`, `build` y `test` en verde).
- [ ] Video: **3 min por integrante, ≤ 9 min**, cada uno demostrando su parte funcionando (informe PC3 §9).
- [ ] `mi-aporte-nombre-apellido.doc` de cada integrante y zip `CC451-PCL03-Proy-<Nombre_apellido>.zip` (confirmar el nombre con el docente).

---

## Fase 4 – Evaluación (29/12 → 02/01)

Se mide contra los criterios de usabilidad del informe (§8.1) y los RNF medibles, siguiendo el [plan de evaluación](evaluacion/plan-evaluacion.md) (marco DECIDE, Lección 12; proceso híbrido IA + experto, Lección 13).

- [ ] **Prueba de usabilidad** con 5–8 participantes y 6 tareas basadas en los Flujos 1–4. Se usarán los materiales de evaluación del curso (`MATERIALES/`) cuando se habiliten para esta etapa.
- [ ] Métricas a obtener:
  - % de reportes completos (≥ 90 %);
  - tiempo por reporte (≤ 30 s);
  - tiempo de emergencia (≤ 5 s);
  - primer reporte sin ayuda (≤ 2 min);
  - SUS (≥ 75);
  - NASA-TLX (≤ 40) y turnos por diálogo (≤ 3).
- [ ] **Accesibilidad:** completar las tareas en las 4 condiciones de §2.3 (guantes, TTS silenciado, simulación de baja visión y de daltonismo).
- [ ] **RNF técnicos:**
  - WER con ruido de 85 dB (RNF-04);
  - latencia p90 (RNF-05);
  - prueba con 50 clientes en 5 salas (RNF-15);
  - modo avión (RNF-06);
  - Lighthouse PWA en celular y desktop (RNF-13).
- [ ] **Precisión de la IA:** comparar la severidad del LLM con la de un experto sobre los reportes simulados (meta ≥ 80 %, matriz RF-06).
- [ ] **Auditoría de sesgo del ASR:** WER por acento (costa, sierra, selva) y género; diferencia ≤ 5 p.p. (RNF-20).
- [ ] Registrar los resultados y los problemas encontrados, con la severidad *S* de la Lección 13.

## Fase 5 – Iteración (03/01 → 07/01)

- [ ] Priorizar los problemas por severidad e impacto en las métricas que no se cumplieron.
- [ ] Corregir y volver a medir los criterios que fallaron.
- [ ] Actualizar los documentos afectados (HU, RNF, pantallas) si cambia el diseño.

## Fase 6 – Cierre y entrega final (08/01 → 10/01)

- [ ] `README.md` final: descripción, capturas, funcionalidades, stack y enlaces a la documentación.
- [ ] Guía de instalación paso a paso: Node, `npm install`, `.env`, `seed`, `dev` y HTTPS local. Incluir los modos `mock`, `ollama` y `anthropic`.
- [ ] Diagramas C4 actualizados con la implementación real.
- [ ] Matriz de trazabilidad con el estado final de cada requerimiento.
- [ ] `LICENSE` (MIT) y datos simulados incluidos en el repositorio.
- [ ] Video final de demostración.

---

## Reglas de trabajo durante todo el proyecto

- **Trazabilidad:** al terminar una HU, se actualiza la columna *Estado* de la matriz (§6) con este ciclo: Especificado → Diseñado → **Implementado** → **Verificado** (verificado = criterios de aceptación probados).
- **Coherencia:** un cambio en un RF, RNF, HU, CU o pantalla se propaga a los demás documentos (ver `CLAUDE.md`).
- **Registro:** cada cambio queda anotado en `modificaciones/<mes>/<día>mod.md`.
- **Celular primero:** cada pantalla nueva se diseña y prueba en 360 px antes de adaptarla a desktop.
- **Sin credenciales:** la demo y las pruebas automáticas corren con `LLM_PROVIDER=mock`.
- **Frases del asistente:** toda frase nueva sigue la [guía de voz](desing/guia-de-voz.md).

## Riesgos y mitigaciones

| Riesgo | Impacto | Mitigación |
| :--- | :--- | :--- |
| Web Speech API no disponible (Firefox) o sin internet | No hay reconocimiento de voz | Whisper local como alternativa (D7) y cuadrícula de tarjetas de riesgo (P08) |
| El micrófono exige HTTPS en el celular | No se puede hacer la demo en el celular | `mkcert` o túnel desde la Fase 2 |
| Costo, límites o caída de la API del LLM | Clasificación lenta o fallida | Adaptador `mock` / `ollama` y clasificador por reglas (D6, D8) |
| Reconocimiento de voz pobre con ruido | No se cumple RNF-04 | *Push-to-talk*, vocabulario como contexto y corrección por campo |
| Feriados (24–25/12 y 01/01) dentro de la Fase 3–4 | Retraso del MVP | Asegurar primero las HU Must del celular y dejar las Could como opcionales |
| Alcance mayor que el tiempo | MVP incompleto | Cortar por MoSCoW: primero quedan fuera las Could, luego las Should |
| Fecha oficial de la PC3 desconocida (la rúbrica dice 11 de nov.) | Llegar sin el 80 % | Confirmar la fecha con el docente; si es antes, priorizar el camino crítico de G3 en el grafo y recortar HU-10 y HU-12 |
| La latencia del LLM supera los 700 ms | El asistente parece "colgado" | *Backchannel* local inmediato y respaldo por reglas (guía de voz §1.1) |
