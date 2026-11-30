# CC451 – Interacción Humano Computador
## Práctica Calificada 03 – Reporte de Avance del Proyecto (Parte 03)

# SafeMine Hands-Free – Prototipo funcional

| Campo | Valor |
| :--- | :--- |
| Curso | CC451 Interacción Humano Computador |
| Docente | Ciro Núñez Iturri |
| Semestre | 2026-2 |
| Tema | 18 – SafeMine Hands-Free |
| Integrantes | _Integrante 1_, _Integrante 2_, _Integrante 3_ |
| Repositorio | ⬜ `https://github.com/<organizacion>/safemine-handsfree` |
| Versión | 0.3 (avance PC3, meta 80 %) |

> **Estado de este documento:** plantilla. Las celdas marcadas con ⬜ se completan con enlaces y capturas reales a medida que los nodos del [grafo](../grafo.md) reciben bandera verde.
> **Enlaces al código y capturas (PQ1):** la columna *Código* apunta a `https://github.com/josemd1412/2026ichproyect/tree/main/…`; los enlaces funcionarán cuando se haga *push* de `main`. Las capturas están en [`capturas/`](capturas/) y se regeneran con `npm run capturas` (cómo se simula la voz: [`scripts/capturas/README.md`](../../scripts/capturas/README.md)). "Pendiente de captura manual" marca estados que el navegador *headless* no reproduce de forma fiable.
> Rúbrica: [`labpc3.md`](labpc3.md). Requerimientos y matriz: [`informe-avance-pc2.md`](informe-avance-pc2.md) §4–§6. HU: [`../propuesta.md`](../propuesta.md). Plan: [`../roadmap.md`](../roadmap.md).

---

## 1. Correspondencia con la rúbrica

| Criterio de la PC3 | Puntos | Dónde se evidencia |
| :--- | :---: | :--- |
| 1. Evidencia de módulos que cubren HU, RF/RNF y matriz (código y capturas) | 7 | §3 y §4 |
| 2. Prototipo funcional: ≥ 70 % de pantallas, módulos funcionando, capacidades obligatorias, código publicado | 7 | §2, §5 y §6 |
| 3. Sustentación personal (3 min por integrante, ≤ 9 min) | 4 | §8 |
| 5. Calidad de los entregables y del código | 2 | §7 |

---

## 2. Alcance del avance: meta del 80 %

La rúbrica exige el 70 %; el equipo se propone el **80 %**. Corresponde a la **interfaz celular completa** (prioridad *mobile-first*), con la interfaz desktop y HSE para después de la PC3.

| Medida | Total | En la PC3 | % | Meta |
| :--- | :---: | :---: | :---: | :---: |
| Pantallas programadas (inventario §10.1) | 16 | 14: P00–P09, P04b, S01 (compacto), S02, S03 | **87.5 %** | ≥ 80 % |
| HU Must + Should implementadas | 23 | 21 (todas menos HU-17 completo en desktop y HU-19) | **91 %** | ≥ 80 % |
| Capacidades obligatorias del curso | 7 | 7 | **100 %** | 100 % |

**Margen de recorte:** si hay retraso, HU-10 (offline) y HU-12 (adaptación emocional) pueden pasar a después de la PC3. Quedarían 19/23 HU = 83 %, todavía por encima de la meta.

**Fuera de la PC3:** S01 completo en desktop (FE8), H01 indicadores (FE9, BE11), H02 y las HU *Could* (OP1–OP3).

---

## 3. Evidencia por historia de usuario (criterio 1)

Estados: ⬜ pendiente · 🟡 en curso · ✅ implementado (criterios de aceptación probados). El estado debe coincidir con la columna *Estado* de la matriz (informe PC2 §6).

| HU | RF / RNF | Módulo backend | Módulo frontend | Código | Captura | Estado |
| :--- | :--- | :--- | :--- | :--- | :--- | :---: |
| HU-01 Iniciar turno | RF-01, RF-13, RNF-07, RNF-09 | `modules/auth`, `modules/realtime` | `operario/P00`, `P01` | [`modules/auth`](https://github.com/josemd1412/2026ichproyect/tree/main/backend/src/modules/auth)<br>[`modules/realtime`](https://github.com/josemd1412/2026ichproyect/tree/main/backend/src/modules/realtime)<br>[`features/operario/P00Consent.tsx`](https://github.com/josemd1412/2026ichproyect/tree/main/frontend/src/features/operario/P00Consent.tsx)<br>[`features/operario/P01Login.tsx`](https://github.com/josemd1412/2026ichproyect/tree/main/frontend/src/features/operario/P01Login.tsx)<br>[`core/store`](https://github.com/josemd1412/2026ichproyect/tree/main/frontend/src/core/store) | [`P00.png`](capturas/P00.png), [`P01.png`](capturas/P01.png) | ⬜ |
| HU-02 Reportar hablando | RF-03, RF-04, RNF-01, RNF-04 | — | `core/voice`, `operario/P02`, `P03` | [`core/voice`](https://github.com/josemd1412/2026ichproyect/tree/main/frontend/src/core/voice)<br>[`features/operario/P02Main.tsx`](https://github.com/josemd1412/2026ichproyect/tree/main/frontend/src/features/operario/P02Main.tsx)<br>[`features/operario/P03Listening.tsx`](https://github.com/josemd1412/2026ichproyect/tree/main/frontend/src/features/operario/P03Listening.tsx) | [`P02.png`](capturas/P02.png), [`P03.png`](capturas/P03.png) | ⬜ |
| HU-03 Entender el reporte | RF-05, RNF-18 | `modules/triage`, `llm-gateway` | `operario/P04b` | [`modules/triage`](https://github.com/josemd1412/2026ichproyect/tree/main/backend/src/modules/triage)<br>[`modules/llm-gateway`](https://github.com/josemd1412/2026ichproyect/tree/main/backend/src/modules/llm-gateway)<br>[`features/operario/P04bClarify.tsx`](https://github.com/josemd1412/2026ichproyect/tree/main/frontend/src/features/operario/P04bClarify.tsx) | [`P04b.png`](capturas/P04b.png) | ⬜ |
| HU-04 Semáforo | RF-06, RNF-02, RNF-03 | `modules/triage` | `operario/P04` | [`modules/triage`](https://github.com/josemd1412/2026ichproyect/tree/main/backend/src/modules/triage)<br>[`features/operario/P04Semaphore.tsx`](https://github.com/josemd1412/2026ichproyect/tree/main/frontend/src/features/operario/P04Semaphore.tsx)<br>[`design-system/StatusShape.tsx`](https://github.com/josemd1412/2026ichproyect/tree/main/frontend/src/design-system/StatusShape.tsx) | [`P04-verde.png`](capturas/P04-verde.png), [`P04-ambar.png`](capturas/P04-ambar.png), [`P04-rojo.png`](capturas/P04-rojo.png) | ⬜ |
| HU-05 Protocolo | RF-07, RNF-18 | `modules/protocols` | `operario/P04` | [`modules/protocols`](https://github.com/josemd1412/2026ichproyect/tree/main/backend/src/modules/protocols)<br>[`features/operario/P04Semaphore.tsx`](https://github.com/josemd1412/2026ichproyect/tree/main/frontend/src/features/operario/P04Semaphore.tsx) | [`P04-ambar.png`](capturas/P04-ambar.png), [`P04-rojo.png`](capturas/P04-rojo.png) | ⬜ |
| HU-06 Confirmar / corregir | RF-08, RF-09, RF-28 | `modules/reports` | `operario/P04`, `core/voice` | [`modules/reports`](https://github.com/josemd1412/2026ichproyect/tree/main/backend/src/modules/reports)<br>[`features/operario/reportFlow.ts`](https://github.com/josemd1412/2026ichproyect/tree/main/frontend/src/features/operario/reportFlow.ts)<br>[`core/voice/CommandParser.ts`](https://github.com/josemd1412/2026ichproyect/tree/main/frontend/src/core/voice/CommandParser.ts) | [`P04-verde.png`](capturas/P04-verde.png), [`P04-ambar.png`](capturas/P04-ambar.png) | ⬜ |
| HU-07 Emergencia | RF-10, RF-11, RNF-05 | `modules/alerts` | `operario/P06` | [`modules/alerts`](https://github.com/josemd1412/2026ichproyect/tree/main/backend/src/modules/alerts)<br>[`features/operario/P06Emergency.tsx`](https://github.com/josemd1412/2026ichproyect/tree/main/frontend/src/features/operario/P06Emergency.tsx)<br>[`features/operario/emergency.ts`](https://github.com/josemd1412/2026ichproyect/tree/main/frontend/src/features/operario/emergency.ts) | [`P06.png`](capturas/P06.png) | ⬜ |
| HU-08 Deshacer | RF-25 | `modules/alerts` | `operario/P05` | [`modules/alerts`](https://github.com/josemd1412/2026ichproyect/tree/main/backend/src/modules/alerts)<br>[`modules/reports`](https://github.com/josemd1412/2026ichproyect/tree/main/backend/src/modules/reports)<br>[`features/operario/P05Sent.tsx`](https://github.com/josemd1412/2026ichproyect/tree/main/frontend/src/features/operario/P05Sent.tsx)<br>[`features/operario/undo.ts`](https://github.com/josemd1412/2026ichproyect/tree/main/frontend/src/features/operario/undo.ts) | [`P05.png`](capturas/P05.png) | ⬜ |
| HU-09 Estado de mi reporte | RF-12, RF-15 | `modules/reports` | `operario/P07` | [`modules/reports`](https://github.com/josemd1412/2026ichproyect/tree/main/backend/src/modules/reports)<br>[`features/operario/P07MyReports.tsx`](https://github.com/josemd1412/2026ichproyect/tree/main/frontend/src/features/operario/P07MyReports.tsx) | [`P07.png`](capturas/P07.png) | ⬜ |
| HU-10 Sin señal | RF-20, RNF-06 | — | `core/offline` | [`core/offline`](https://github.com/josemd1412/2026ichproyect/tree/main/frontend/src/core/offline) | pendiente de captura manual (modo avión) | ⬜ |
| HU-11 Vocabulario | RF-16, RNF-12 | `modules/profile/personalization` | `operario/P09` | [`modules/profile/personalization`](https://github.com/josemd1412/2026ichproyect/tree/main/backend/src/modules/profile/personalization)<br>[`features/operario/P09Learned.tsx`](https://github.com/josemd1412/2026ichproyect/tree/main/frontend/src/features/operario/P09Learned.tsx) | [`P09.png`](capturas/P09.png) | ⬜ |
| HU-12 Emoción | RF-17, RNF-10 | `modules/profile/personalization` | `content/microcopy` | [`modules/profile/personalization/emotions.ts`](https://github.com/josemd1412/2026ichproyect/tree/main/backend/src/modules/profile/personalization/emotions.ts)<br>[`features/operario/emotionPacing.ts`](https://github.com/josemd1412/2026ichproyect/tree/main/frontend/src/features/operario/emotionPacing.ts)<br>[`content/microcopy`](https://github.com/josemd1412/2026ichproyect/tree/main/frontend/src/content/microcopy) | pendiente de captura manual (ritmo adaptado a la emoción) | ⬜ |
| HU-13 Reconocimiento | RF-18 | `modules/recognition` | `operario/P05` | [`modules/recognition`](https://github.com/josemd1412/2026ichproyect/tree/main/backend/src/modules/recognition)<br>[`features/operario/P05Sent.tsx`](https://github.com/josemd1412/2026ichproyect/tree/main/frontend/src/features/operario/P05Sent.tsx)<br>[`features/operario/BadgeReveal.tsx`](https://github.com/josemd1412/2026ichproyect/tree/main/frontend/src/features/operario/BadgeReveal.tsx) | [`P05.png`](capturas/P05.png) | ⬜ |
| HU-14 Ayuda | RF-19 | — | `operario/P08` | [`features/operario/P08Help.tsx`](https://github.com/josemd1412/2026ichproyect/tree/main/frontend/src/features/operario/P08Help.tsx)<br>[`content/microcopy/help.ts`](https://github.com/josemd1412/2026ichproyect/tree/main/frontend/src/content/microcopy/help.ts) | [`P08.png`](capturas/P08.png) | ⬜ |
| HU-15 Alertas | RF-11, RF-13 | `modules/alerts`, `modules/realtime` | `supervisor/S01`, `S02` | [`modules/alerts`](https://github.com/josemd1412/2026ichproyect/tree/main/backend/src/modules/alerts)<br>[`modules/realtime`](https://github.com/josemd1412/2026ichproyect/tree/main/backend/src/modules/realtime)<br>[`features/supervisor/S01Dashboard.tsx`](https://github.com/josemd1412/2026ichproyect/tree/main/frontend/src/features/supervisor/S01Dashboard.tsx)<br>[`features/supervisor/S02AlertOverlay.tsx`](https://github.com/josemd1412/2026ichproyect/tree/main/frontend/src/features/supervisor/S02AlertOverlay.tsx)<br>[`core/realtime`](https://github.com/josemd1412/2026ichproyect/tree/main/frontend/src/core/realtime) | [`S01-movil.png`](capturas/S01-movil.png), [`S02.png`](capturas/S02.png) | ⬜ |
| HU-16 Gestionar | RF-12, RNF-08, RNF-11 | `modules/alerts` | `supervisor/S03` | [`modules/alerts`](https://github.com/josemd1412/2026ichproyect/tree/main/backend/src/modules/alerts)<br>[`modules/reports/supervisor.ts`](https://github.com/josemd1412/2026ichproyect/tree/main/backend/src/modules/reports/supervisor.ts)<br>[`features/supervisor/S03ReportDetail.tsx`](https://github.com/josemd1412/2026ichproyect/tree/main/frontend/src/features/supervisor/S03ReportDetail.tsx)<br>[`features/supervisor/actions.ts`](https://github.com/josemd1412/2026ichproyect/tree/main/frontend/src/features/supervisor/actions.ts) | [`S03.png`](capturas/S03.png), [`S03-completo.png`](capturas/S03-completo.png) | ⬜ |
| HU-17 Dashboard (compacto) | RF-14 | `modules/reports` | `supervisor/S01` | [`modules/reports`](https://github.com/josemd1412/2026ichproyect/tree/main/backend/src/modules/reports)<br>[`features/supervisor/S01Dashboard.tsx`](https://github.com/josemd1412/2026ichproyect/tree/main/frontend/src/features/supervisor/S01Dashboard.tsx)<br>[`features/supervisor/desktop`](https://github.com/josemd1412/2026ichproyect/tree/main/frontend/src/features/supervisor/desktop) | [`S01-movil.png`](capturas/S01-movil.png), [`S01-desktop.png`](capturas/S01-desktop.png) | ⬜ |
| HU-18 Reconocer | RF-18 | `modules/recognition` | `supervisor/Recognize` | [`modules/recognition`](https://github.com/josemd1412/2026ichproyect/tree/main/backend/src/modules/recognition)<br>[`features/supervisor/RecognizeButton.tsx`](https://github.com/josemd1412/2026ichproyect/tree/main/frontend/src/features/supervisor/RecognizeButton.tsx) | [`S03-completo.png`](capturas/S03-completo.png) | ⬜ |
| HU-21 Proveedor LLM | RF-23, RNF-14 | `modules/llm-gateway` | — | [`modules/llm-gateway`](https://github.com/josemd1412/2026ichproyect/tree/main/backend/src/modules/llm-gateway)<br>[`config/env.ts`](https://github.com/josemd1412/2026ichproyect/tree/main/backend/src/config/env.ts)<br>[`plugins/health.ts`](https://github.com/josemd1412/2026ichproyect/tree/main/backend/src/plugins/health.ts) | pendiente de captura manual (`.env` + `/api/health`) | ⬜ |
| HU-22 Datos simulados | RF-21 | `prisma/seed`, `scripts/simulate` | — | [`backend/prisma/seed`](https://github.com/josemd1412/2026ichproyect/tree/main/backend/prisma/seed)<br>[`backend/scripts/simulate.ts`](https://github.com/josemd1412/2026ichproyect/tree/main/backend/scripts/simulate.ts) | [`S01-desktop.png`](capturas/S01-desktop.png), [`H01.png`](capturas/H01.png) | ⬜ |
| HU-24 Voz y tema | RF-02, RNF-03 | `modules/profile` | `operario/P09` | [`modules/profile`](https://github.com/josemd1412/2026ichproyect/tree/main/backend/src/modules/profile)<br>[`features/operario/P09Profile.tsx`](https://github.com/josemd1412/2026ichproyect/tree/main/frontend/src/features/operario/P09Profile.tsx)<br>[`design-system/themes.ts`](https://github.com/josemd1412/2026ichproyect/tree/main/frontend/src/design-system/themes.ts) | [`P09.png`](capturas/P09.png), [`temas-oscuro.png`](capturas/temas-oscuro.png), [`temas-claro.png`](capturas/temas-claro.png), [`temas-sol.png`](capturas/temas-sol.png) | ⬜ |
| HU-26 Fallos por etapa | RNF-19, RNF-20 | `modules/telemetry` | — | [`modules/telemetry`](https://github.com/josemd1412/2026ichproyect/tree/main/backend/src/modules/telemetry)<br>[`core/telemetry`](https://github.com/josemd1412/2026ichproyect/tree/main/frontend/src/core/telemetry)<br>[`features/hse/ConversationQuality.tsx`](https://github.com/josemd1412/2026ichproyect/tree/main/frontend/src/features/hse/ConversationQuality.tsx) | [`H01-completo.png`](capturas/H01-completo.png) | ⬜ |

---

## 4. Avance de la matriz de trazabilidad

Resumen que se actualiza al cierre de la PC3. El detalle por requerimiento está en la matriz del informe PC2 §6.

| Tipo | Total | Implementado | Verificado | % |
| :--- | :---: | :---: | :---: | :---: |
| RF (M) | ⬜ | ⬜ | ⬜ | ⬜ |
| RF (S) | ⬜ | ⬜ | ⬜ | ⬜ |
| RNF | ⬜ | ⬜ | ⬜ | ⬜ |

---

## 5. Demostración de las capacidades obligatorias (criterio 2)

| Capacidad obligatoria (curso) | Cómo se cumple en SafeMine | Módulos | Se demuestra en | Evidencia |
| :--- | :--- | :--- | :--- | :--- |
| **Interfaz de voz** | *Push-to-talk*, ASR en *streaming*, TTS, comandos por voz y *barge-in* | `core/voice`, `CommandParser` | Flujo 1 | ⬜ video / captura |
| **LLM con capa de abstracción** | Triage con `LlmProvider` (Anthropic / Ollama / Mock), JSON validado, RAG ligero de protocolos | `llm-gateway`, `triage`, `protocols` | Cambiar `LLM_PROVIDER` en vivo | ⬜ |
| **PWA** | Instalable en el celular, *service worker*, funciona offline | `vite-plugin-pwa`, `core/offline` | Instalar + modo avión (Flujo 3) | ⬜ Lighthouse |
| **Personalización continua** | Vocabulario aprendido, preferencias de voz y tema, emociones declaradas, racha | `profile/personalization`, P09 | Corregir 2 veces un término y ver que se aprende | ⬜ |
| **Multiusuario** | Salas por zona y turno, alertas en tiempo real, presencia | `realtime`, `alerts`, S01–S03 | Operario y supervisor en 2 celulares | ⬜ |
| **Diseño emocional (Norman)** | Visceral: estética industrial y semáforo. Conductual: un botón, < 30 s. Reflexivo: reconocimiento, insignias, tono calmado | `recognition`, `content/microcopy`, P05 | Flujo 1 (pasos 7–11) | ⬜ |
| **Ayuda contextual** | "Ayuda" por voz, 3 ejemplos por pantalla, tarjetas de riesgo y derivación al supervisor | P08 | Flujo 4 | ⬜ |

---

## 6. Pantallas programadas

| ID | Pantalla | Interfaz | Programada | Captura |
| :--- | :--- | :--- | :---: | :--- |
| P00 | Consentimiento | 📱 | ✅ | [`P00.png`](capturas/P00.png) |
| P01 | Inicio de turno | 📱 💻 | ✅ | [`P01.png`](capturas/P01.png) |
| P02 | Mantén para hablar | 📱 | ✅ | [`P02.png`](capturas/P02.png) |
| P03 | Escuchando / procesando | 📱 | ✅ | [`P03.png`](capturas/P03.png) |
| P04 | Semáforo + resumen | 📱 | ✅ | [`P04-verde.png`](capturas/P04-verde.png), [`P04-ambar.png`](capturas/P04-ambar.png), [`P04-rojo.png`](capturas/P04-rojo.png) |
| P04b | Aclaración | 📱 | ✅ | [`P04b.png`](capturas/P04b.png) |
| P05 | Enviado + reconocimiento | 📱 | ✅ | [`P05.png`](capturas/P05.png) |
| P06 | Emergencia | 📱 | ✅ | [`P06.png`](capturas/P06.png) |
| P07 | Mis reportes | 📱 | ✅ | [`P07.png`](capturas/P07.png) |
| P08 | Ayuda contextual | 📱 | ✅ | [`P08.png`](capturas/P08.png) |
| P09 | Perfil y preferencias | 📱 | ✅ | [`P09.png`](capturas/P09.png) |
| S01 | Dashboard del turno (compacto) | 📱 | ✅ | [`S01-movil.png`](capturas/S01-movil.png) |
| S02 | Alerta entrante | 📱 💻 | ✅ | [`S02.png`](capturas/S02.png) |
| S03 | Detalle del reporte | 📱 💻 | ✅ | [`S03.png`](capturas/S03.png), [`S03-completo.png`](capturas/S03-completo.png) |
| S01 | Dashboard completo | 💻 | ✅ (adelantada; fuera del alcance de la PC3) | [`S01-desktop.png`](capturas/S01-desktop.png) |
| H01 | Indicadores | 💻 | ✅ (adelantada; fuera del alcance de la PC3) | [`H01.png`](capturas/H01.png), [`H01-completo.png`](capturas/H01-completo.png) |
| H02 | Protocolos | 💻 | — (opcional) | — |

---

## 7. Calidad de los entregables y del código (criterio 5)

| Aspecto | Práctica | Evidencia |
| :--- | :--- | :--- |
| Código publicado | Repositorio público en GitHub con la rama `main` al día | ⬜ enlace |
| Estilo | ESLint + Prettier; `npm run lint` sin errores | ⬜ salida del comando |
| Tipos | TypeScript estricto; `npm run build` sin errores | ⬜ |
| Pruebas | Vitest: pruebas de los criterios de aceptación de cada nodo; `npm test` en verde | ⬜ cobertura |
| Documentación | README, guía de instalación, C4, guía de voz y plan de evaluación al día | ⬜ |
| Licencia y datos | `LICENSE` (MIT) y `npm run seed` con datos simulados | ⬜ |
| Evaluación formativa | Heurística + *axe-core* antes de la PC3, con severidad *S* (plan de evaluación §4) | ⬜ hallazgos y correcciones |

---

## 8. Aplicación de la teoría (Lecciones 10–13)

| Lección | Aplicación | Documento |
| :--- | :--- | :--- |
| 10 – Interfaces de voz y IA | Pipeline VUI de 8 etapas, presupuesto de latencia (≤ 700 ms primer audio), arquitectura híbrida, *barge-in* | [Guía de voz](../desing/guia-de-voz.md) §1–§2, [arquitectura](../desing/arquitectura.md) §5.1 |
| 11 – Diseño de VUI con IA | Personalidad (OCEAN y ecualización), confirmaciones según riesgo, revelación progresiva, RAG ligero, marco de Wharton, ética y Ley 29733 | [Guía de voz](../desing/guia-de-voz.md) §3–§9 |
| 12 – Introducción a la evaluación | Marco DECIDE, tipos de evaluación, validez ecológica y efecto Hawthorne, 11 pasos | [Plan de evaluación](../evaluacion/plan-evaluacion.md) §1–§3, §6 |
| 13 – Evaluación UX con IA | Proceso híbrido IA + experto, fórmula de severidad, NASA-TLX, *axe-core*, Fitts en voz | [Plan de evaluación](../evaluacion/plan-evaluacion.md) §4–§5, [guía de voz](../desing/guia-de-voz.md) §8 |

---

## 9. Sustentación (video)

3 minutos por integrante, **≤ 9 minutos** en total (3 integrantes). Cada integrante expone y **demuestra** su parte de la aplicación funcionando.

| Integrante | Tema | Demo | Duración |
| :--- | :--- | :--- | :---: |
| _Integrante 1_ | Voz y reporte del operario | Flujos 1 y 4 en el celular: voz, semáforo, confirmación según riesgo, *barge-in*, ayuda | 3 min |
| _Integrante 2_ | Supervisor, multiusuario y diseño emocional | Flujo 2 y gestión de alertas en 2 celulares; reconocimiento e insignias | 3 min |
| _Integrante 3_ | Backend, LLM y personalización | Cambio de proveedor LLM, RAG de protocolos, vocabulario aprendido, offline (Flujo 3), telemetría | 3 min |

---

## 10. Entrega

- [ ] Zip `CC451-PCL03-Proy-<Nombre_apellido>.zip` (la rúbrica menciona también `CC451-PC03-Proy-…`; confirmar el nombre con el docente).
- [ ] `mi-aporte-nombre-apellido.doc` de cada integrante.
- [ ] Video de ≤ 9 min.
- [ ] Este informe completo (sin celdas ⬜) y el enlace al repositorio.
