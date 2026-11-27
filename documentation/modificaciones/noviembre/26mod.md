# Modificaciones – 26/11/2026

## Prompt 1 – Actualización para la PC3 (80 %) y Lecciones 10–13

**Análisis:** se leyeron las Lecciones 10 (interfaces de voz e IA), 11 (diseño de VUI con IA), 12 (introducción a la evaluación) y 13 (evaluación UX con IA), y la rúbrica `entregables/labpc3.md`. Meta acordada: **80 %** (la rúbrica pide 70 %).

**Requerimientos (`entregables/informe-avance-pc2.md`):**
- RF-02: modo silencio.
- RF-07: el protocolo se recupera del catálogo y se cita su identificador (RAG ligero).
- RF-08: confirmación según riesgo (implícita para verde con confianza ≥ 0.8; explícita en los demás casos).
- RF-19: derivación al supervisor tras 2 fallos o frustración.
- **Nuevo RF-28:** *barge-in*.
- RNF-05: primer audio ≤ 700 ms. RNF-09: Ley 29733, consentimiento granular, *opt-out*, indicador de micrófono. RNF-18: temperatura 0.
- **Nuevos RNF-19** (observabilidad conversacional) y **RNF-20** (equidad del ASR por acento y género).
- Matriz y resumen §5 actualizados (HU-26). §8.1: métricas VUI (turnos, éxito conversacional, NASA-TLX, latencia). §8.2: principios VUI y marco de Wharton.
- Gantt: telemetría, evaluación formativa y hito **Entrega PC3** (tentativo 29/12).

**Historias y casos de uso:**
- `propuesta.md`: HU-05 (cita del protocolo), HU-06 (confirmación según riesgo, *barge-in*; criterios renumerados 1–7), HU-14 (derivación), HU-24 (modo silencio) y **nueva HU-26** (fallos de la conversación por etapa).
- `requerimentos/casos-de-uso.md`: CU-02 (confirmación implícita, *barge-in*) y CU-06 (derivación).

**Documentos nuevos:**
- `desing/guia-de-voz.md`: pipeline VUI de 8 etapas, presupuesto de latencia, control híbrido, RAG ligero, personalidad (OCEAN y ecualización), confirmaciones, memoria, frases con variantes, Fitts en voz y checklist ético.
- `evaluacion/plan-evaluacion.md`: evaluación formativa y sumativa, DECIDE, proceso híbrido IA + experto, fórmula de severidad *S*, 11 pasos.
- `entregables/informe-avance-pc3.md`: plantilla de la PC3 con alcance del 80 % (14/16 pantallas, 21/23 HU), evidencia por HU, capacidades obligatorias, calidad del código, teoría y video.

**Arquitectura (`desing/arquitectura.md`):** decisiones D12 (control híbrido), D13 (RAG ligero) y D14 (telemetría); nueva §5.1 con diagrama del pipeline; módulo `telemetry`; endpoints `/telemetry` y `/telemetry/summary`; entidad `TELEMETRY_EVENT`; tácticas para RNF-19 y RNF-20.

**Roadmap:** nueva sección "Entrega PC3 – 80 %" (evaluación formativa, evidencias, video de 3 min por integrante); tareas VUI en 3.2 y 3.5; nuevo incremento 3.7 de telemetría; lint en la Fase 2; DECIDE, NASA-TLX y sesgo del ASR en la Fase 4; riesgos nuevos (fecha de la PC3, latencia).

**Grafo:** 62 nodos (antes 54).
- Nuevos: BE13 (telemetría), EVF (evaluación formativa), G3 (compuerta del 80 %), PQ1–PQ4 (entregables PC3) y M3 (entrega PC3).
- G2 ahora depende de G1, G3 y FE9.
- Nodos B1, B2, BE6, FE1, FE2, FE3, FE7, EV2 y EV3 ampliados.
- El criterio común exige `lint` y código publicado.
- Olas y caminos críticos recalculados con script: para la PC3 el camino crítico pasa por BE10 → FE7.

**`CLAUDE.md`:** mapa con la PC3, la guía de voz y el plan de evaluación, y regla de coherencia del alcance del 80 %.

**Verificación:** grafo acíclico y tabla = diagrama; 13 diagramas Mermaid válidos; todos los enlaces `.md` resuelven; RF-01–28, RNF-01–20 y HU-01–26 presentes en §4, la matriz, §5 y `propuesta.md`.

## Prompt 2 – Ejecución del grafo por olas con subagentes
- Decisiones del usuario: arrancar la construcción sin esperar la PC2 (se ignora la arista de calendario M1 → B1), *commits* y *merges* locales, *push* solo al final previa consulta, LLM con Ollama (modelo pendiente de descarga; mientras tanto, `mock`).
- **W0 – B1 🟢:** monorepo con npm workspaces, TypeScript, ESLint + Prettier, Vitest, LICENSE MIT, README y `.env.example`. Verificado en `main` (`build`, `test` y `lint` en verde). PC6 marcado 🟢 (el repositorio ya existía).
- `grafo.md`: estados de PC6 y B1; archivo de Vitest corregido (`vitest.config.ts` con `test.projects`).
- `CLAUDE.md`: comandos reales del proyecto y solución para los *timeouts* de npm.
- Ollama: modelo `qwen2.5:3b` descargado y probado (JSON válido; ~7 s por clasificación con el modelo cargado, por encima de la meta de 4 s de RNF-05: se mitiga con *backchannel*, *keep-alive* y respaldo por reglas). `.env.example` → `LLM_MODEL=qwen2.5:3b`; `.env` local con `LLM_PROVIDER=ollama` (ignorado por git).
- **W1 – B2 🟢:** `shared/` con enums, `TriageResult`, entidades, contrato de la API (32 endpoints), eventos WebSocket tipados, `canTransition` y `confirmationMode`; 52 tests. Campos agregados que B4 debe reflejar en Prisma: `provisional`, `protocoloId`, `codigo` del protocolo, `modoSilencio`, `zonaHabitualId`, `bargeIn`, `mensaje`.
- Los *worktrees* de W1 partieron de un commit anterior a B1; se avisó a B3, B4 y B5 para que fusionen `main`.
- ESLint y Prettier ignoran `.claude/` (los *worktrees* de los agentes rompían el *lint*).
- `guia-de-voz.md` §4: rojo con confianza < 0.6 → aclaración (coherente con la arquitectura y con `confirmationMode`).
- **W1 – B3 🟢:** backend base con `buildApp()`, configuración validada con Zod, JWT (`authenticate`, `requireRole`), Socket.IO autenticado (`app.io`), registro de *health checks*, SPA estática y registro automático de módulos (`src/modules/<m>/routes.ts`, cargador propio porque `@fastify/autoload` falla en Vitest). 18 tests; total en `main`: 70.
- Pendiente para BE1: unificar roles. B3 usa localmente `brigada`, que no está en el enum `Role` de `shared/`; se agregará a `shared/` (la brigada recibe alertas rojas, D-C4).
- **W1 – B5 🟢:** PWA con manifest y *service worker*, `MobileShell`/`DesktopShell` elegidos por rol y ancho, router con registro automático (`src/features/<f>/routes.tsx`), *tokens* y 3 temas con contraste ≥ 7:1 verificado por test, `Button` y `StatusShape`, HTTPS opcional con mkcert. Lighthouse y prueba en celular real quedan para EVF. Total en `main`: 122 tests.
- Lanzados en paralelo: **BE3** (LLM gateway) y **BE4** (clasificador por reglas), y luego **FE1** (núcleo de voz), apenas sus dependencias quedaron en 🟢.
- **W1 – B4 🟢:** esquema Prisma completo (alineado con los campos de B2), migración inicial, seed modular (`backend/prisma/seed/NN-*.ts`, idempotente) y `src/db` (`getPrisma`, `checkDb`, `hashPin`/`verifyPin`). Prisma 7 exige *driver adapter* (`@prisma/adapter-better-sqlite3`) y `prisma.config.ts`. `.prettierignore` excluye el cliente generado.
- **G1 🟢 (base lista):** 128 tests, `build`, `lint` y `format:check` en verde.
- Lanzados: **BE1** (auth + perfil; agrega el rol `brigada` en `shared` y en Prisma como único cambio de esquema de esta ventana) y **BE5** (catálogo de protocolos y su seed).
- **W2 – BE4 🟢:** clasificador por reglas en `shared/` (`classifyByRules`, vocabulario extra, negaciones, errores típicos de ASR, zona y personas afectadas). Precisión del 100 % en el set de 30 frases; el agente advierte que es optimista porque el set y el diccionario se escribieron juntos, así que se volverá a medir en EV2 con frases reales. Total en `main`: 146 tests.
- **W2 completa (BE1, BE3, BE4, BE5, FE1 🟢).** En `main`: 331 tests, `build`, `lint` y `format:check` en verde.
  - BE1: login por PIN/QR, perfil, rol `brigada`, health `db`.
  - BE3: LLM gateway; la API de Anthropic ya no acepta `temperature` → RNF-18 y arquitectura §5 ajustados a "temperatura 0 en Ollama, salida estructurada en Anthropic".
  - BE5: 28 protocolos y RAG ligero.
  - FE1: núcleo de voz y capa de control híbrida.
- Ajustes del orquestador en `shared/`: lectura de protocolos abierta a cualquier usuario autenticado; `HealthResponse` alineado con el backend (`ok | down | unknown`).
- ⚠️ Latencia de Ollama (`qwen2.5:3b`, solo CPU): 13–18 s con el modelo cargado según BE3, bajo carga de otros agentes; con el *timeout* de 8 s el triage caería siempre al clasificador por reglas. Se consulta al usuario.
- Lanzada **W3**: BE2 (salas en tiempo real), BE6 (triage) y FE2 (login y perfil).
- **Decisión del usuario sobre Ollama:** se mantiene `qwen2.5:3b` y se sube el límite a `LLM_TIMEOUT_MS=15000` en el `.env` local (`.env.example` documenta la variable con 8000 por defecto). RNF-05 registra la desviación: ~7–15 s en CPU; los 4 s se cumplen con Anthropic o GPU.
- **W3 – BE2 🟢:** salas en tiempo real con autorización por rol, presencia y servicio de emisión para BE8/BE10. Canales `room:{slug}` (más legibles que `roomName(zonaId, turnoId)` con ids cuid). Total en `main`: 342 tests.
- **W3 – BE6 🟢:** triage con prompt corto, validación Zod, reintento, respaldo por reglas, RAG ligero con cita, modo de confirmación y mensaje según la guía de voz. **Red de seguridad agregada:** las reglas impiden que el LLM rebaje un disparador rojo y fuerzan confirmación explícita si el LLM dice verde y las reglas ven más riesgo. Con Ollama en caliente: 12–16 s por reporte, JSON válido a la primera, pero confianza casi siempre 1 y severidad subestimada. Total en `main`: 370 tests.
- Lanzado **BE7** (API de reportes, W4).
- **W3 completa (BE2, BE6, FE2 🟢).** FE2: cliente HTTP con `apiContract`, *store* de sesión (Zustand persistido), P00 con consentimientos separados, P01 con teclado propio de 76 px y QR, P09 con controles −/+ aptos para guantes. Login real verificado con curl a través del *proxy* de Vite. Total en `main`: 395 tests.
- **W4 – BE7 🟢:** API de reportes (borrador con triage, corrección por campo, confirmación idempotente, listado propio), bus de eventos de dominio y `transitionReport`. Pendientes en `shared`: agregar `clientId` a `DraftRequest` y cambiar `EmptyBody` a `nullish`.
- **Pausa por límite de uso.** Siguiente paso: lanzar la W5 (BE8, BE9, BE11, BE13 y FE3, que ya tienen sus dependencias en 🟢).
- Reanudación tras la pausa: `shared` ahora incluye `clientId` en `DraftRequest` y `EmptyBody` acepta `null` (pendientes de BE7); `reports/routes.ts` usa los esquemas del contrato. 418 tests en verde. Lanzada la **W5**: BE8, BE9, BE11, BE13 y FE3.

## Prompt 3 – Análisis del estado actual frente al objetivo
- Solo análisis: no se modificó código ni se cambiaron los documentos del proyecto (únicamente este registro).
- En `main`: 418 tests en verde (2 omitidos); `build` y `lint` correctos.
- La W5 (BE8, BE9, BE11, BE13 y FE3) tiene trabajo parcial sin *commit* en sus *worktrees*.
- Pendientes detectados: `main` está 44 *commits* por delante de `origin/main` (según la referencia local); la matriz (informe PC2 §6) no marca ningún requerimiento como Implementado; el `README.md` todavía describe solo el nodo B1.
- **W5 – BE11 🟢** (indicadores HSE y CSV), **BE9 🟢** (vocabulario aprendido, emociones con consentimiento, ritmo de habla, `/me/vocab`) y **BE13 🟢** (telemetría anónima y resumen con WER por grupo). Total en `main`: 479 tests.
- Pendientes de alineación en `shared` (se harán al cerrar la W5): acceso de `admin` en `/analytics` y `/telemetry/summary`, `AnalyticsQuery` con fechas opcionales y `turnoId`, y campos extra del resumen de telemetría.
- Pendiente señalado por BE9: con `adaptarEmocion` desactivado, el triage todavía guarda `Report.emocionInferida` (HU-12.4 al pie de la letra requiere ajustar BE7).
- **W5 – BE8 🟢:** alertas a la sala y a la brigada, gestión del supervisor con acuse al autor, deshacer y falsa alarma, cancelación de borradores, emergencia directa sin LLM, escalamiento a los 30 s y aviso de ayuda (`help:request`). Total en `main`: 503 tests.
- `shared` alineado: `/analytics`, `/analytics/export.csv` y `/telemetry/summary` admiten `hse` y `admin`; `AnalyticsQuery` con fechas opcionales y `turnoId`.
- Lanzados de la W6: **BE10** (reconocimiento), **BE12** (seed completo + simulate) y **FE4** (supervisor en el celular). FE5 y FE6 esperan a FE3.
- **W5 completa – FE3 🟢:** pantallas del reporte por voz (P02–P05, P04b) con confirmación según riesgo, corrección por voz, *barge-in*, *backchannel*, "habla más lento" y telemetría. Flujo 1 probado con tests y con curl. Total en `main`: 519 tests.
- Lanzados de la W6: **FE5** (emergencia, mis reportes, deshacer; también agrega `GET /api/zones` y conecta "cancelar" con `/reports/:id/cancel`) y **FE6** (offline).
- **W6 – BE10 🟢:** reconocimiento (racha, insignias, "Reconocer", resumen del turno), con 4 insignias que nunca se pierden. `main` en verde.
- **Pausa por límite de uso.** Quedan corriendo o pendientes de integrar: BE12, FE4, FE5 y FE6 (W6). Al retomar: fusionar sus ramas `worktree-agent-*`, verificar y lanzar FE7, FE8 y EVF hacia G3.
