# SafeMine Hands-Free – Grafo de tareas (DAG) para orquestar agentes

Grafo acíclico dirigido construido a partir de [`roadmap.md`](roadmap.md). Cada **nodo** es una feature o un desarrollo concreto. Una **arista A → B** significa que B solo puede empezar cuando A tiene **bandera verde** 🟢.

- Los nodos sin dependencias pendientes se pueden asignar **en paralelo** a distintos agentes.
- Cuando un agente termina su nodo y cumple el criterio de bandera verde (§4), el orquestador lo marca 🟢 en la tabla de estado (§5) y lanza los nodos que quedaron desbloqueados.
- La compuerta **G3** marca el **80 % para la PC3** (interfaz celular completa); de ella salen los entregables de la PC3 ([`labpc3.md`](entregables/labpc3.md)).

**Leyenda de ejecutores:** 🤖 = lo puede hacer un agente · 👤 = requiere personas (entrevistas, Figma, video, entrega) · 🤝 = mixto (un agente prepara y una persona ejecuta o valida) · 🏁 = compuerta o hito (no tiene trabajo, solo espera a sus dependencias).

---

## 1. Grafo completo

```mermaid
flowchart LR
    %% ---------- Fase 1: Cierre PC2 ----------
    subgraph F1["Fase 1 – Cierre de la PC2"]
        PC1["PC1 👤 Validar stakeholders,<br/>personas y suposiciones"]
        PC2["PC2 🤝 Revisar MoSCoW<br/>y cobertura de la matriz"]
        PC3["PC3 👤 Nombres y fechas<br/>del Gantt"]
        PC4["PC4 👤 Bocetos visuales<br/>alternativas A, B, C"]
        PC5["PC5 👤 Prototipo Figma<br/>celular primero"]
        PC6["PC6 🤖 Repo GitHub +<br/>LICENSE + README inicial"]
        PC7["PC7 👤 Video simulación<br/>Flujos 1–4"]
        PC8["PC8 👤 mi-aporte.doc"]
        PC9["PC9 👤 Video sustentación"]
        M1{{"🏁 M1 Entrega PC2"}}
        PC5 --> PC7
        PC1 & PC2 & PC3 & PC4 & PC7 --> PC9
        PC1 & PC2 & PC3 & PC4 & PC7 --> PC8
        PC6 & PC8 & PC9 --> M1
    end

    %% ---------- Fase 2: Base ----------
    subgraph F2["Fase 2 – Base del proyecto"]
        B1["B1 🤖 Monorepo + tooling"]
        B2["B2 🤖 shared/ esquemas Zod"]
        B3["B3 🤖 Backend base<br/>Fastify + Socket.IO"]
        B4["B4 🤖 Prisma schema<br/>+ migración"]
        B5["B5 🤖 Frontend base PWA<br/>shells + temas"]
        G1{{"🏁 G1 Base lista"}}
        B1 --> B2 & B3 & B4 & B5
        B2 & B3 & B4 & B5 --> G1
    end
    PC6 --> B1
    M1 -. calendario .-> B1

    %% ---------- Fase 3: Backend ----------
    subgraph F3B["Fase 3 – Backend"]
        BE1["BE1 🤖 Auth + perfil API"]
        BE2["BE2 🤖 Salas tiempo real"]
        BE3["BE3 🤖 LLM gateway<br/>Mock/Anthropic/Ollama"]
        BE4["BE4 🤖 Clasificador<br/>por reglas"]
        BE5["BE5 🤖 Protocolos<br/>catálogo"]
        BE6["BE6 🤖 Triage"]
        BE7["BE7 🤖 Reports API"]
        BE8["BE8 🤖 Alertas, gestión<br/>supervisor, emergencia"]
        BE9["BE9 🤖 Personalización<br/>continua"]
        BE10["BE10 🤖 Reconocimiento"]
        BE11["BE11 🤖 Analytics + CSV"]
        BE12["BE12 🤖 Seed completo<br/>+ simulate"]
        BE13["BE13 🤖 Telemetría<br/>conversacional"]
    end

    %% ---------- Fase 3: Frontend ----------
    subgraph F3F["Fase 3 – Frontend (celular primero)"]
        FE1["FE1 🤖 Voz core<br/>STT/TTS/háptica"]
        FE2["FE2 🤖 Login y perfil<br/>P00 P01 P09"]
        FE3["FE3 🤖 Reporte por voz<br/>P02–P05 P04b"]
        FE4["FE4 🤖 Supervisor celular<br/>S01c S02 S03"]
        FE5["FE5 🤖 Emergencia, mis<br/>reportes, deshacer"]
        FE6["FE6 🤖 Offline"]
        FE7["FE7 🤖 Emocional + ayuda<br/>+ Reconocer"]
        FE8["FE8 🤖 Desktop shell<br/>S01 completo"]
        FE9["FE9 🤖 HSE H01"]
    end

    B2 & B3 & B4 --> BE1
    BE1 --> BE2
    B2 & B3 --> BE3
    B2 --> BE4
    B4 --> BE5
    BE3 & BE4 & BE5 --> BE6
    BE6 & BE1 --> BE7
    BE7 & BE2 --> BE8
    BE7 --> BE9
    BE8 --> BE10
    BE7 --> BE11
    BE8 & BE5 --> BE12
    BE7 --> BE13

    B2 & B5 --> FE1
    B5 & BE1 --> FE2
    FE1 & FE2 & BE7 --> FE3
    FE2 & BE8 --> FE4
    FE3 & BE8 --> FE5
    FE3 & BE4 --> FE6
    FE3 & FE4 & BE9 & BE10 --> FE7
    FE4 --> FE8
    FE8 & BE11 --> FE9

    subgraph FPC3["Entrega PC3 – avance 80 %"]
        EVF["EVF 🤝 Evaluación formativa<br/>heurística + axe-core"]
        G3{{"🏁 G3 80 %: celular completo"}}
        PQ1["PQ1 🤖 Capturas 360 px<br/>+ enlaces al código"]
        PQ2["PQ2 🤝 Informe PC3"]
        PQ3["PQ3 👤 Video 3 min c/u"]
        PQ4["PQ4 👤 mi-aporte.doc"]
        M3{{"🏁 M3 Entrega PC3"}}
        EVF --> G3
        G3 --> PQ1
        PQ1 --> PQ2
        PQ2 --> PQ4
        G3 --> PQ3
        PQ2 & PQ3 & PQ4 --> M3
    end
    FE3 & FE4 --> EVF
    FE4 & FE5 & FE6 & FE7 & BE12 & BE13 --> G3

    G2{{"🏁 G2 MVP (todas las Must)"}}
    G1 & G3 & FE9 --> G2

    subgraph OPT["Opcionales (Could) – no bloquean G2"]
        OP1["OP1 🤖 H02 protocolos<br/>y vocabulario"]
        OP2["OP2 🤖 Reporte anónimo"]
        OP3["OP3 🤖 Adjuntar foto"]
    end
    FE9 & BE5 --> OP1
    FE5 --> OP2
    FE3 --> OP3

    %% ---------- Fase 4-6 ----------
    subgraph F4["Fase 4 – Evaluación"]
        EV1["EV1 🤖 Pruebas técnicas<br/>latencia, carga, Lighthouse"]
        EV2["EV2 🤝 Precisión IA<br/>vs experto"]
        EV3["EV3 👤 Prueba de usabilidad"]
        EV4["EV4 🤝 Accesibilidad<br/>4 condiciones"]
        EV5["EV5 🤖 Informe de evaluación"]
        EV1 & EV2 & EV3 & EV4 --> EV5
    end
    G2 --> EV1 & EV2 & EV3 & EV4

    subgraph F5["Fase 5 – Iteración"]
        IT1["IT1 🤖 Correcciones<br/>(se divide en N nodos)"]
        IT2["IT2 🤝 Re-medición"]
        IT1 --> IT2
    end
    EV5 --> IT1

    subgraph F6["Fase 6 – Cierre"]
        EN1["EN1 🤖 README final"]
        EN2["EN2 🤖 Guía de instalación"]
        EN3["EN3 🤖 C4 actualizado"]
        EN4["EN4 🤖 Matriz final"]
        EN5["EN5 👤 Video final"]
        M2{{"🏁 M2 Entrega final"}}
        EN1 & EN2 & EN3 & EN4 --> EN5
        EN5 --> M2
    end
    IT2 --> EN1 & EN2 & EN3 & EN4

    classDef human fill:#fde68a,stroke:#b45309,color:#000
    classDef mixed fill:#c7d2fe,stroke:#4338ca,color:#000
    classDef gate fill:#1f2937,stroke:#000,color:#fff
    classDef opt fill:#e5e7eb,stroke:#6b7280,color:#000,stroke-dasharray: 4 3
    class PC1,PC3,PC4,PC5,PC7,PC8,PC9,EV3,EN5,PQ3,PQ4 human
    class PC2,EV2,EV4,IT2,EVF,PQ2 mixed
    class M1,G1,G2,G3,M2,M3 gate
    class OP1,OP2,OP3 opt
```

> La arista **M1 → B1** es punteada porque es una restricción de **calendario** (el roadmap ubica la Fase 2 después de la PC2), no técnica. Técnicamente, B1 solo necesita el repositorio (PC6). Si el equipo quiere adelantar el código, el orquestador puede ignorar esa arista.

---

## 2. Olas de ejecución en paralelo (orden topológico)

Cada ola contiene los nodos cuyas dependencias ya tienen 🟢 cuando terminó la ola anterior. **Todos los nodos de una ola pueden correr a la vez**, cada uno con su propio agente.

**Fase 1** (casi todo es trabajo de personas):

| Ola | Nodos en paralelo | Agentes |
| :---: | :--- | :---: |
| 1-A | PC1, PC2, PC3, PC4, PC5, PC6 | 1 🤖 + personas |
| 1-B | PC7 | personas |
| 1-C | PC8, PC9 | personas |
| 1-D | 🏁 M1 | — |

**Fases 2 y 3 + PC3** (construcción, aquí rinde el paralelismo de agentes):

| Ola | Nodos en paralelo | Máx. agentes |
| :---: | :--- | :---: |
| W0 | B1 | 1 |
| W1 | B2, B3, B4, B5 | 4 |
| W2 | BE1, BE3, BE4, BE5, FE1 · 🏁 G1 | 5 |
| W3 | BE2, BE6, FE2 | 3 |
| W4 | BE7 | 1 ⚠️ cuello de botella |
| W5 | BE8, BE9, BE11, BE13, FE3 | 5 |
| W6 | BE10, BE12, FE4, FE5, FE6 · OP3 | 5 (+1 opc.) |
| W7 | FE7, FE8, EVF 🤝 · OP2 | 3 (+1 opc.) |
| W8 | FE9 · 🏁 **G3 (80 %, PC3)** | 1 |
| W9 | PQ1, PQ3 👤 · 🏁 G2 · OP1 | 1 + personas (+1 opc.) |
| W10 | PQ2 🤝 (en paralelo con EV1–EV4) | 1 |
| W11 | PQ4 👤 | personas |
| W12 | 🏁 **M3 Entrega PC3** | — |

**Fases 4 a 6:**

| Ola | Nodos en paralelo | Agentes |
| :---: | :--- | :---: |
| E1 | EV1, EV2, EV3, EV4 | 1–2 🤖 + personas |
| E2 | EV5 | 1 |
| E3 | IT1 → se divide en N nodos de corrección independientes | N |
| E4 | IT2 | 1 + personas |
| E5 | EN1, EN2, EN3, EN4 | 4 |
| E6 | EN5 → 🏁 M2 | personas |

### Caminos críticos

Hay dos metas con caminos críticos distintos (calculados sobre el grafo):

| Meta | Camino crítico | Olas |
| :--- | :--- | :---: |
| **G3 – 80 % para la PC3** | `B1 → {B2 → BE4 \| B3 → BE3 \| B4 → BE5} → BE6 → BE7 → BE8 → BE10 → FE7 → G3` | W0–W8 |
| **G2 – MVP** | `B1 → {…} → BE6 → BE7 → BE8 → FE4 → FE8 → FE9 → G2` | W0–W9 |

- **Para la PC3 lo crítico es la rama emocional:** BE10 (reconocimiento) → FE7 (emocional + ayuda). Si se retrasa, se retrasa la PC3. Conviene asignarle los agentes más capaces cuando BE8 tenga 🟢.
- La rama desktop (FE8 → FE9) es crítica para el MVP, pero **no** para la PC3: puede correr en paralelo sin bloquearla.
- EVF corre en W7 junto a FE7, así que las correcciones con *S* ≥ 4 deben terminar antes de G3.
- Entre llaves: las tres ramas tienen la misma longitud y deben terminar en W2 para que BE6 arranque en W3.

**BE7 (Reports API)** es el cuello de botella: 4 nodos dependen directamente de él (BE8, BE9, BE11, FE3) y, a través de ellos, todo el resto de la construcción. Para reducir el riesgo, su contrato (rutas y esquemas en `shared/`) queda definido desde **B2**, y así FE3 puede maquetar las pantallas contra ese contrato mientras espera.

---

## 3. Especificación de los nodos

Cada fila es el *brief* que recibe el agente:
- **Archivos propios:** solo el agente del nodo los modifica, para evitar conflictos entre agentes en paralelo.
- **Bandera verde:** criterio para marcar el nodo como terminado. Siempre incluye además el criterio común de §4.

### 3.1 Fase 2 – Base

| Nodo | Depende de | Entrega | Archivos propios | Bandera verde |
| :--- | :--- | :--- | :--- | :--- |
| **B1** Monorepo + tooling | PC6 | npm workspaces (`frontend`, `backend`, `shared`), `tsconfig` base, Vitest, scripts `dev/build/start/test`, `.env.example`, `LICENSE` MIT, ESLint + Prettier (`npm run lint`) | `package.json`, `tsconfig*.json`, `.env.example`, `LICENSE`, `vitest.config.ts` (raíz, con `test.projects`), `eslint.config.*`, `.prettierrc` | `npm install`, `npm test` (vacío) y `npm run lint` pasan |
| **B2** `shared/` | B1 | Esquemas Zod y tipos: enums (tipo de riesgo, severidad, estado), `TriageResult`, **contrato de la API REST** (incluido `/telemetry`) y eventos WebSocket (arquitectura §5 y §8) | `shared/src/**` | Tipos compilan y los tests de los esquemas pasan |
| **B3** Backend base | B1 | Fastify + `fastify-type-provider-zod` + plugins `@fastify/*`, Socket.IO, `config/env.ts`, `/api/health` y **registro automático de módulos** (cada módulo exporta `src/modules/<m>/routes.ts`, sin editar `server.ts`) | `backend/src/server.ts`, `backend/src/app.ts`, `backend/src/config/**`, `backend/src/plugins/**`, `backend/tsup.config.ts` | `/api/health` responde 200 |
| **B4** Prisma | B1 | `schema.prisma` **completo** según el modelo de datos (arquitectura §7), migración inicial y seed mínimo (zonas, turnos, 1 usuario por rol) | `backend/prisma/**`, `backend/prisma.config.ts`, `backend/src/db/**` | `prisma migrate dev` y seed mínimo sin errores |
| **B5** Frontend base | B1 | Vite + `vite-plugin-pwa`, `MobileShell` / `DesktopShell`, router por rol y plataforma con **registro de rutas por feature**, tokens de diseño y 3 temas, HTTPS con `mkcert` | `frontend/vite.config.ts`, `frontend/src/app/**`, `frontend/src/layouts/**`, `frontend/src/design-system/**` | La PWA abre en un celular por HTTPS y Lighthouse la marca instalable |

### 3.2 Fase 3 – Backend

| Nodo | Depende de | HU / RF | Entrega | Archivos propios | Bandera verde |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **BE1** Auth + perfil | B2, B3, B4 | HU-01, HU-24 · RF-01, RF-02, RNF-07 | `/auth/pin`, `/auth/qr`, JWT con roles, *guards*, `GET/PATCH /me/profile`, *rate limit* | `backend/src/modules/auth/**`, `modules/profile/routes*` | Criterios de HU-01 (2–3) y HU-24 (1–2) en tests; 401/403 correctos |
| **BE2** Salas | BE1 | HU-01, HU-15 · RF-13 | `room:join` autenticado, sala `zona-turno`, `room:presence`, cambio de zona | `backend/src/modules/realtime/**` | Test con 2 clientes: unirse, presencia y aislamiento entre salas |
| **BE3** LLM gateway | B2, B3 | HU-21 · RF-23, RNF-14 | Interfaz `LlmProvider`, fábrica por `.env`, `MockProvider`, `AnthropicProvider`, `OllamaProvider`, *timeout* de 8 s | `backend/src/modules/llm-gateway/**` | Tests con `mock`. Cambiar `LLM_PROVIDER` no toca el código de negocio |
| **BE4** Reglas | B2 | HU-03, HU-10 · RNF-06, RNF-18 | Clasificador por palabras clave en `shared/` (se usa en el backend y offline en el cliente) | `shared/src/rules-classifier/**` | Clasifica correctamente ≥ 80 % de un set de 30 frases de prueba |
| **BE5** Protocolos | B4 | HU-05 · RF-07 | Módulo de catálogo por tipo de riesgo (lectura) y ≥ 20 protocolos semilla | `backend/src/modules/protocols/**`, `backend/prisma/seed/protocols*` | Cada tipo de riesgo tiene protocolo. Sin protocolo, se devuelve la instrucción genérica |
| **BE6** Triage | BE3, BE4, BE5 | HU-03, HU-04, HU-05 · RF-05, RF-06, RF-07, RNF-18 | *Prompt*, temperatura 0, validación Zod, reintento, respaldo por reglas, **RAG ligero** (recupera el protocolo del catálogo y cita su identificador), `faltantes` y `confianza` | `backend/src/modules/triage/**` | Criterios de HU-03 (1–3) y HU-05 (4) con `mock`. Nunca devuelve un protocolo fuera del catálogo |
| **BE7** Reports API | BE6, BE1 | HU-02, HU-06 · RF-05, RF-08, RF-09 | `/reports/draft`, `PATCH /reports/:id`, `/confirm`, máquina de estados, `report_events` | `backend/src/modules/reports/**` | Borrador → corrección → confirmado probado. Cada transición se registra |
| **BE8** Alertas y supervisor | BE7, BE2 | HU-07, HU-08, HU-15, HU-16 · RF-10, RF-11, RF-12, RF-25, RNF-05, RNF-08, RNF-11 | Eventos `report:new`, `alert:emergency`, `report:updated`, `report:voided`; ack, asignar, cerrar, anular, `/undo` (10 s), `/reports/emergency`, escalamiento a los 30 s, severidad original vs final | `backend/src/modules/alerts/**`, `modules/reports/supervisor*` | Emisión ≤ 2 s en test. Criterios de HU-16 (1–4) y HU-08 (1–3) |
| **BE9** Personalización | BE7 | HU-11, HU-12 · RF-16, RF-17 | CU-12: vocabulario tras 2 correcciones, palabras por minuto, emoción declarada o inferida, opción para desactivarla, ver y borrar términos | `backend/src/modules/profile/personalization/**` | Criterios de HU-11 (1–4) y HU-12 (1, 4) |
| **BE10** Reconocimiento | BE8 | HU-13, HU-18 · RF-18 | Racha, insignias, `/reports/:id/recognize`, `recognition:new`, resumen del turno | `backend/src/modules/recognition/**` | Criterios de HU-13 (2–4) y HU-18 (1–2) |
| **BE11** Analytics | BE7 | HU-19 · RF-24 | `/analytics`, `/analytics/export.csv`, precisión de la IA (severidad original vs final) | `backend/src/modules/analytics/**` | CSV con todos los campos. Indicadores correctos sobre datos de prueba |
| **BE12** Seed + simulate | BE8, BE5 | HU-22 · RF-21, RNF-12 | `npm run seed` (≥ 10 usuarios, 3 zonas, 2 turnos, ≥ 60 reportes, ≥ 100 términos) y `npm run simulate` | `backend/prisma/seed/**` (excepto protocolos), `backend/scripts/simulate*` | Criterios de HU-22 (1–2) |
| **BE13** Telemetría | BE7 | HU-26 · RNF-05, RNF-19, RNF-20 | Módulo `telemetry`: `POST /telemetry` (eventos anónimos del cliente), registro por etapa (ASR, LLM, lógica), turnos, latencias y `GET /telemetry/summary` (D14) | `backend/src/modules/telemetry/**` | Criterios de HU-26 (1–2). Ningún evento contiene datos personales |

### 3.3 Fase 3 – Frontend (celular primero)

| Nodo | Depende de | HU / RF | Entrega | Archivos propios | Bandera verde |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **FE1** Voz core | B2, B5 | HU-02, HU-06 · RF-03, RF-04, RF-28, RNF-02, RNF-05, RNF-16 | `SpeechInput` (Web Speech y Whisper), `SpeechOutput` (TTS 0.8×–1.3×, `cancel()` para *barge-in*), **capa de control híbrida** (`CommandParser` determinista: emergencia, sí, corregir, cancelar, ayuda; funciona sin red), *backchannel* local, patrones de vibración (corta, doble, larga) y envío de eventos de telemetría | `frontend/src/core/voice/**`, `frontend/src/core/feedback/**` | Tests del parser. Demo en el celular: bip y vibración en ≤ 300 ms, *backchannel* ≤ 700 ms, *barge-in* ≤ 200 ms |
| **FE2** Login y perfil | B5, BE1 | HU-01, HU-24 · RF-01, RF-02, RNF-09 | P00 consentimiento granular (Ley 29733), P01 PIN o QR, P09 preferencias (voz, modo silencio, tema), indicador de micrófono activo, cliente API, *store* de sesión | `frontend/src/features/operario/{P00,P01,P09}*`, `frontend/src/core/{api,store}/**` | Criterios de HU-01 (1–4) y HU-24 (1–3) en 360 px |
| **FE3** Reporte por voz | FE1, FE2, BE7 | HU-02 a HU-06 · RF-03 a RF-09, RNF-01 a RNF-03 | P02 *push-to-talk*, P03, P04 semáforo (color + forma + texto), P04b, P05, corrección por voz y **confirmación según riesgo** (guía de voz §4) | `frontend/src/features/operario/{P02..P05,P04b}*` | Flujo 1 (§10.3) completo con `mock`. Criterios de HU-06 (1–7). Objetivos ≥ 20 mm y contraste ≥ 7:1 |
| **FE4** Supervisor celular | FE2, BE8 | HU-15, HU-16, HU-17 (compacto) · RF-11, RF-12, RF-14 | Cliente Socket.IO, S01 compacto, S02 *overlay*, S03 (Recibido, Asignar, Cerrar, Anular, etiqueta "Sugerido por IA") | `frontend/src/core/realtime/**`, `frontend/src/features/supervisor/**` (vista móvil) | Criterios de HU-15 (1–5) y HU-16 en 360 px |
| **FE5** Emergencia y más | FE3, BE8 | HU-07, HU-08, HU-09 · RF-10, RF-15, RF-25 | P06, mantener presionado 2 s, comando "emergencia", P07 mis reportes, acuses, deshacer 10 s | `frontend/src/features/operario/{P06,P07}*`, `EmergencyHold*` | Flujo 2 (§10.3) completo. Criterios de HU-07, HU-08 y HU-09 |
| **FE6** Offline | FE3, BE4 | HU-10 · RF-20, RNF-06 | Cola en IndexedDB, *background sync*, clasificador por reglas en el cliente, indicadores "Sin señal" y "Pendiente" | `frontend/src/core/offline/**`, `frontend/src/sw*` | Flujo 3 (§10.3) en modo avión. Criterios de HU-10 (1–3) |
| **FE7** Emocional y ayuda | FE3, FE4, BE9, BE10 | HU-11 a HU-14, HU-18 · RF-16 a RF-19, RNF-10 | Mensajes de reconocimiento en P05, P08 ayuda + tarjetas de riesgo + derivación al supervisor, vocabulario y emoción en P09 (con *opt-out* y borrado), botón "Reconocer" en S03, catálogo de *microcopy* según la [guía de voz](desing/guia-de-voz.md) (≥ 3 variantes por intención) | `frontend/src/features/operario/{P08}*`, `frontend/src/content/microcopy*`, `features/supervisor/Recognize*` | Flujo 4 (§10.3). Criterios de HU-14 (1–4). *Microcopy* sin términos prohibidos (RNF-10) |
| **FE8** Desktop shell | FE4 | HU-17 · RF-14, RNF-13 | `DesktopShell` con varias columnas (lista + detalle), filtros, navegación por teclado | `frontend/src/features/supervisor/desktop/**` | Criterios de HU-17 (1–4) en 1280 px. Navegación por teclado (WCAG 2.2 AA) |
| **FE9** HSE H01 | FE8, BE11 | HU-19 · RF-24 | H01: gráficos, filtros por rango y exportación CSV | `frontend/src/features/hse/**` | Criterios de HU-19 (1–3) |

### 3.4 Opcionales (Could)

| Nodo | Depende de | HU | Entrega |
| :--- | :--- | :--- | :--- |
| **OP1** H02 | FE9, BE5 | HU-20 (CU-10) | CRUD de protocolos y vocabulario por área |
| **OP2** Anónimo | FE5 | HU-23 | Modo anónimo, con identidad visible solo para HSE |
| **OP3** Foto | FE3 | HU-25 | Cámara opcional en P05 |

### 3.5 Entrega PC3 (avance 80 %)

| Nodo | Depende de | Entrega | Bandera verde |
| :--- | :--- | :--- | :--- |
| **EVF** 🤝 Evaluación formativa | FE3, FE4 | Pre-filtrado con IA + *axe-core* + Lighthouse, revisión heurística (Nielsen + VUI) y recorrido cognitivo de los Flujos 1–4 ([plan de evaluación](evaluacion/plan-evaluacion.md) §4). Los hallazgos con *S* ≥ 4 se convierten en nodos de corrección EVF.n | Todos los hallazgos con *S* ≥ 4 corregidos |
| **G3** 🏁 80 %: celular completo | FE4, FE5, FE6, FE7, BE12, BE13, EVF | — (compuerta) | 14/16 pantallas y ≥ 80 % de HU Must + Should cumplen sus criterios (informe PC3 §2) |
| **PQ1** 🤖 Capturas y enlaces | G3 | Script que captura las 14 pantallas en 360 px con datos simulados, y tabla de enlaces al código por módulo | Capturas en `documentation/entregables/capturas/` y enlaces válidos |
| **PQ2** 🤝 Informe PC3 | PQ1 | Completar [`informe-avance-pc3.md`](entregables/informe-avance-pc3.md) (§3–§7) y la columna *Estado* de la matriz | Sin celdas ⬜. Revisado por el equipo |
| **PQ3** 👤 Video | G3 | 3 min por integrante, ≤ 9 min, con demo en vivo (informe PC3 §9) | Duración ≤ 9 min |
| **PQ4** 👤 mi-aporte | PQ2 | `mi-aporte-nombre-apellido.doc` por integrante | Uno por integrante |
| **M3** 🏁 Entrega PC3 | PQ2, PQ3, PQ4 | Zip `CC451-PCL03-Proy-<Nombre_apellido>.zip` | Entregado antes del plazo |

### 3.6 Fases 4 a 6

| Nodo | Depende de | Entrega | Bandera verde |
| :--- | :--- | :--- | :--- |
| **EV1** 🤖 Pruebas técnicas | G2 | Scripts: latencia p90 (RNF-05), carga de 50 clientes en 5 salas (RNF-15), Lighthouse en celular y desktop (RNF-13), modo avión (RNF-06), WER con 30 frases y ruido (RNF-04) | Resultados registrados frente a cada umbral |
| **EV2** 🤝 Precisión de la IA y sesgo del ASR | G2 | Script de comparación (agente) con etiquetas del experto (persona), y auditoría de WER por acento y género con hablantes reales (RNF-20) | Coincidencia ≥ 80 % y diferencia de WER ≤ 5 p.p. |
| **EV3** 👤 Usabilidad | G2 | Prueba con 5–8 participantes y 6 tareas según el [plan de evaluación](evaluacion/plan-evaluacion.md) (DECIDE), usando los materiales del curso (cuando se habiliten) | Métricas de §8.1 del informe, SUS y NASA-TLX |
| **EV4** 🤝 Accesibilidad | G2 | Tareas en las 4 condiciones de §2.3 | 100 % de tareas completadas o problemas registrados |
| **EV5** 🤖 Informe de evaluación | EV1–EV4 | Consolidado de resultados y lista de problemas con severidad | Cada problema tiene severidad y nodo de corrección propuesto |
| **IT1** 🤖 Correcciones | EV5 | El orquestador **crea un nodo IT1.n por problema** (las correcciones independientes corren en paralelo) | Cada IT1.n pasa sus tests |
| **IT2** 🤝 Re-medición | IT1 (todos los IT1.n) | Repetir las mediciones que fallaron | Umbrales cumplidos o la desviación queda justificada |
| **EN1** 🤖 README final | IT2 | Descripción, capturas, funcionalidades, stack y enlaces | Revisión del equipo |
| **EN2** 🤖 Guía de instalación | IT2 | Paso a paso, modos `mock`, `ollama` y `anthropic`, HTTPS local | Una persona instala desde cero siguiendo la guía |
| **EN3** 🤖 C4 actualizado | IT2 | `arquitectura.md` actualizado con la implementación real | Diagramas válidos (`mmdc`) |
| **EN4** 🤖 Matriz final | IT2 | Columna *Estado* de §6 con Implementado o Verificado | Todos los RF y RNF Must están Verificados |
| **EN5** 👤 Video final | EN1–EN4 | Demo de los Flujos 1–4 | — |

---

## 4. Protocolo de bandera verde y orquestación

### 4.1 Criterio común de bandera verde (todos los nodos 🤖)

Un nodo pasa a 🟢 solo si se cumplen **todas** estas condiciones:
1. Cumple su criterio específico de bandera verde (§3).
2. `npm run build`, `npm test` y `npm run lint` pasan en todo el monorepo (no solo en sus archivos).
3. Solo modificó sus **archivos propios**. Si necesitó tocar un archivo de otro nodo, lo pidió al orquestador en lugar de hacerlo.
4. Actualizó la documentación:
   - columna *Estado* de la matriz (informe §6) a **Implementado** en los RF y RNF que cubre;
   - entrada en `modificaciones/<mes>/<día>mod.md`;
   - el documento afectado, si el diseño cambió.
5. Su rama (o *worktree*) está integrada en la rama principal sin conflictos y publicada en GitHub (la PC3 evalúa el código publicado).
6. Si escribe frases del asistente, siguen la [guía de voz](desing/guia-de-voz.md).

### 4.2 Ciclo del orquestador

```mermaid
flowchart TD
    A["Leer tabla de estado (§5)"] --> B{"¿Hay nodos ⬜ con<br/>todas sus dependencias 🟢?"}
    B -- Sí --> C["Lanzar 1 agente por nodo listo<br/>(worktree aislado), marcar 🟡"]
    C --> D["Esperar a que un agente termine"]
    D --> E{"¿Cumple el criterio<br/>de bandera verde?"}
    E -- Sí --> F["Integrar a main, marcar 🟢,<br/>registrar en modificaciones/"]
    E -- No --> G["Marcar 🔴 con el motivo:<br/>reintentar o escalar a una persona"]
    F --> A
    G --> A
    B -- No --> H{"¿Quedan nodos 🟡?"}
    H -- Sí --> D
    H -- No --> I["Fin de fase / hito"]
```

### 4.3 Reglas para trabajar en paralelo sin conflictos

- **Un nodo = un agente = un *worktree*.** El agente recibe como *brief* la fila del nodo en §3 más los documentos que cita (HU, RF y pantallas).
- **Archivos compartidos con un solo dueño:**
  - `schema.prisma` lo escribe completo B4. Si un nodo posterior necesita cambiarlo, el orquestador **serializa** ese cambio (no corre en paralelo con otro cambio de esquema).
  - `server.ts` y el router del frontend usan **registro automático**, así que los módulos y features se agregan sin editarlos.
  - Los contratos en `shared/` los define B2. Cambiarlos después exige revisar a todos sus consumidores.
- **Los nodos 👤 y 🤝** no se asignan a agentes de forma autónoma. El orquestador avisa a la persona responsable y espera su 🟢.
- **Prioridad cuando hay menos agentes que nodos listos:**
  1. Nodos del camino crítico.
  2. Must celular.
  3. Must desktop.
  4. Should.
  5. Could (OP1–OP3).

---

## 5. Tabla de estado (la actualiza el orquestador)

Estados: ⬜ pendiente · 🟡 en curso · 🟢 bandera verde · 🔴 bloqueado.

| Nodo | Ejecutor | Depende de | Estado | Responsable / agente | Nota |
| :--- | :---: | :--- | :---: | :--- | :--- |
| PC1 | 👤 | — | ⬜ | | |
| PC2 | 🤝 | — | ⬜ | | |
| PC3 | 👤 | — | ⬜ | | |
| PC4 | 👤 | — | ⬜ | | |
| PC5 | 👤 | — | ⬜ | | |
| PC6 | 🤖 | — | 🟢 | orquestador | Repo en GitHub (origin) + README y LICENSE creados en B1 |
| PC7 | 👤 | PC5 | ⬜ | | |
| PC8 | 👤 | PC1, PC2, PC3, PC4, PC7 | ⬜ | | |
| PC9 | 👤 | PC1, PC2, PC3, PC4, PC7 | ⬜ | | |
| M1 | 🏁 | PC6, PC8, PC9 | ⬜ | | |
| B1 | 🤖 | PC6 (+ M1 calendario) | 🟢 | agente W0 | Arista de calendario ignorada por decisión del equipo. TS 6, Vitest 5, ESLint 10, Vite 8, Zod 4, Fastify 5, Prisma 7 |
| B2 | 🤖 | B1 | 🟢 | agente W1 | 32 endpoints en `apiContract`, eventos WS tipados, `confirmationMode`, `canTransition`. 52 tests |
| B3 | 🤖 | B1 | 🟢 | agente W1 | Cargador propio de módulos (`src/modules/<m>/routes.ts`) en lugar de `@fastify/autoload` (falla en Vitest). Decoradores `authenticate`, `requireRole`, `io`, `health.register`. 18 tests |
| B4 | 🤖 | B1 | 🟢 | agente W1 | Prisma 7 + `@prisma/adapter-better-sqlite3`, `prisma.config.ts`, migración `init` (con corrección manual de *defaults* Json), seed modular `seed/NN-*.ts`. Usuarios demo OP001/1111, SUP001/2222, HSE001/3333, ADM001/4444 |
| B5 | 🤖 | B1 | 🟢 | agente W1 | PWA (manifest + SW), shells, router con `import.meta.glob`, 3 temas (`oscuro`, `claro`, `sol`) con contraste ≥ 7:1 probado. **Pendiente:** Lighthouse y prueba en un celular real (se verifican en EVF) |
| G1 | 🏁 | B2, B3, B4, B5 | 🟢 | orquestador | 128 tests en verde en `main` |
| BE1 | 🤖 | B2, B3, B4 | 🟢 | agente W2 | PIN/QR con JWT de 12 h, bloqueo tras 3 fallos (en memoria), perfil con modo silencio y consentimientos, rol `brigada` (BRI001/5555), health `db`. Sin *refresh token* |
| BE2 | 🤖 | BE1 | 🟢 | agente W3 | `room:join` con autorización por rol, presencia, cambio de zona, `emitToRoom`/`emitToBrigade`/`emitToUser`. Canal `room:{slug}` (p. ej. `room:zona-1-dia`); el cliente debe enviar `room:join` y tomar la sala del ack |
| BE3 | 🤖 | B2, B3 | 🟢 | agente W2 | `app.llm` con mock/Ollama/Anthropic, *timeout* 8 s. ⚠️ Ollama `qwen2.5:3b` en CPU: 13–18 s con el modelo cargado (bajo carga) |
| BE4 | 🤖 | B2 | 🟢 | agente W2 | `classifyByRules` en `shared`. 100 % de tipo y severidad en el set de 30 frases (optimista: set y diccionario escritos juntos; 3 fallos corregidos con frases nuevas). 18 tests |
| BE5 | 🤖 | B4 | 🟢 | agente W2 | 28 protocolos (todos los tipos), `findProtocol`, `formatCitation`, genérico `P-GEN-00`, seed `10-protocols.ts` |
| BE6 | 🤖 | BE3, BE4, BE5 | 🟢 | agente W3 | `triage(texto, contexto, deps)` nunca lanza; reintento por esquema, respaldo por reglas, RAG con cita, red de seguridad de reglas sobre la severidad del LLM. Ollama en caliente: 12–16 s y tiende a subestimar la severidad (lo corrige la red de seguridad) |
| BE7 | 🤖 | BE6, BE1 | 🟢 | agente W4 | draft/PATCH/confirm/GET, idempotencia por `clientId`, bus `onReportEvent`, `transitionReport` transaccional. Pendiente en `shared`: `clientId` en `DraftRequest` y `EmptyBody` → `nullish` |
| BE8 | 🤖 | BE7, BE2 | 🟢 | agente W5 | ack/assign/close/void, `GET /rooms/:id/reports` ordenado, undo (10 s; rojo → falsa alarma), cancel, emergencia sin LLM + `PATCH /reports/:id/emergency`, escalamiento 30 s (×3), `help:request` |
| BE9 | 🤖 | BE7 | 🟢 | agente W5 | Vocabulario aprendido tras el mismo par en 2 reportes (con consentimiento), emociones declaradas/inferidas, horas de uso y ppm (`duracionAudioMs`), `GET/DELETE /me/vocab` |
| BE10 | 🤖 | BE8 | 🟢 | agente W6 | Racha de 7 días, 4 insignias, mensajes variados, `POST /reports/:id/recognize` (supervisor y HSE), `/me/recognitions`, `/me/shift-summary`. Se integra con confirm vía hook, sin tocar BE7 |
| BE11 | 🤖 | BE7 | 🟢 | agente W5 | `/analytics` (conteos, tiempos de acuse y cierre, precisión IA con matriz 3×3, serie diaria) y CSV (BOM, `;`, anti-fórmulas). Hora del sitio UTC−5 |
| BE12 | 🤖 | BE8, BE5 | 🟢 | agente W6 | 19 usuarios, 64 reportes, 268 eventos, 164 términos, 247 eventos de telemetría, semilla fija; `npm run simulate` probado contra el servidor real (mock). Personas Rubén (OP002), Lucía (SUP002), Jorge (HSE002) |
| BE13 | 🤖 | BE7 | 🟢 | agente W5 | `POST /telemetry` estricto (sin datos personales), listener del triage, resumen con p50/p90, fallos por etapa, turnos, WER por grupo y equidad ≤ 5 pp. WER y reintentos guardados como etapas internas (sin columnas en el esquema) |
| FE1 | 🤖 | B2, B5 | 🟢 | agente W2 | `SpeechInput`, `SpeechOutput` (*barge-in*), `parseCommand` (~60 casos), `usePushToTalk`, feedback, telemetría. Teclas de volumen no llegan a la web en Android/iOS. Falta medir en un celular real |
| FE2 | 🤖 | B5, BE1 | 🟢 | agente W3 | Cliente HTTP tipado, *store* de sesión persistido, P00/P01/P09 y `MicIndicator`. Login real probado con curl vía *proxy*. Pendiente para FE3: "habla más lento" (HU-24.3), cambio de zona por voz (HU-01.4) y saludo en texto |
| FE3 | 🤖 | FE1, FE2, BE7 | 🟢 | agente W5 | P02 (con P03 como estado), P04 semáforo con los 4 modos de confirmación, P04b, P05 con hueco de deshacer. Ganchos: `data-slot` ayuda/emergencia/deshacer, `registerUndoHandler`, `discardReport`, `registerZones`. Falta `GET /api/zones` |
| FE4 | 🤖 | FE2, BE8 | 🟢 | agente W6 | `core/realtime` (`useRealtime`), S01 compacto, S02 *overlay* bloqueante para rojos, S03 con acciones y severidad pendiente. `report:new` llegó en 175 ms en la prueba manual. Ganchos: `RecognizeSlot` (FE7), `SupervisorScreen` (FE8) |
| FE5 | 🤖 | FE3, BE8 | 🟢 | agente W6 | Botón de emergencia de 2 s, P06 con acuse y falsa alarma, deshacer, cancelar en servidor, P07, `GET /api/zones`. Acuses por socket propio + *polling* (TODO migrar a `core/realtime`) |
| FE6 | 🤖 | FE3, BE4 | 🟢 | agente W6 | Cola IndexedDB, borrador local por reglas, sincronización con emergencias primero (≤ 10 s), *Background Sync*, contador de pendientes, SW con `NavigationRoute`. `/reports/emergency` aún sin `clientId` |
| FE7 | 🤖 | FE3, FE4, BE9, BE10 | 🟢 | agente W7 | P08 ayuda + 6 tarjetas + derivación al supervisor, insignia animada en P05, `recognition:new`, P09 (vocabulario, insignias, borrar emociones), resumen del turno, botón "Reconocer", catálogo de *microcopy* con auditoría RNF-10. Acuses de FE5 migrados a `core/realtime` |
| FE8 | 🤖 | FE4 | 🟢 | agente W7 | Vista de 3 zonas desde 1280 px (filtros en la URL, grupos por zona, panel de detalle), teclado completo (↑↓, Enter, R/A/C, Esc), foco atrapado en S02, región `aria-live`. Patrón `SupervisorPlatformView` para FE9 |
| FE9 | 🤖 | FE8, BE11 | 🟢 | agente W8 | H01 en `/hse` (desktop): tarjetas, barras/serie/matriz en SVG propio con tabla alternativa, exportar CSV con filtros, calidad de la conversación con equidad de WER. Con el seed: 64 reportes, precisión IA 77,8 % |
| EVF | 🤝 | FE3, FE4 | 🟢 | agente + equipo | 12 hallazgos; EVF.1–EVF.6 corregidos (el equipo aceptó las recomendaciones). axe 0 violaciones; Lighthouse móvil: accesibilidad 100, buenas prácticas 100, rendimiento 97 |
| G3 | 🏁 | FE4, FE5, FE6, FE7, BE12, BE13, EVF | 🟢 | orquestador | **80 % superado:** 15/16 pantallas (todas salvo H02, opcional): interfaz celular completa + desktop + H01. 688 tests en verde |
| PQ1 | 🤖 | G3 | 🟢 | agente PC3 | `npm run capturas` (Chromium + puppeteer-core, voz simulada inyectada): 23 capturas en `entregables/capturas/`; columnas Código y Captura del informe PC3 completas. Pendientes manuales: HU-10, HU-12, HU-21 |
| PQ2 | 🤝 | PQ1 | 🟡 | agente + equipo | Informe PC3 completo con evidencia verificada: 15/16 pantallas, 23/23 HU M+S con código (20 con todos sus criterios probados), matriz 33 Verificado · 9 Implementado · 6 Pendiente. **Esperando revisión del equipo** (sección final del informe) |
| PQ3 | 👤 | G3 | ⬜ | | |
| PQ4 | 👤 | PQ2 | ⬜ | | |
| M3 | 🏁 | PQ2, PQ3, PQ4 | ⬜ | | |
| G2 | 🏁 | G1, G3, FE9 | 🟢 | orquestador | MVP: todas las HU Must implementadas |
| OP1 | 🤖 | FE9, BE5 | ⬜ | | Could |
| OP2 | 🤖 | FE5 | ⬜ | | Could |
| OP3 | 🤖 | FE3 | ⬜ | | Could |
| EV1 | 🤖 | G2 | 🟢 | agente E1 | `evaluacion/ev1-pruebas-tecnicas.md`. Cumple: latencia con mock, 50 clientes, Lighthouse. **No cumple:** emergencia sin señal se pierde (EV1-01, S 4.4), sin límite de tiempo en el cliente (EV1-02, S 4.3), Ollama en CPU p90 15,5 s. WER y equidad sin medir (requieren voces reales) |
| EV2 | 🤝 | G2 | 🟡 | agente + equipo | Set de 60 frases, hoja del experto y scripts (`evaluacion/ev2/`). **Falta:** etiquetas del experto y hablantes para el sesgo del ASR |
| EV3 | 👤 | G2 | ⬜ | equipo | **Bloquea EV5.** Prueba con 5–8 participantes (plan de evaluación §6) |
| EV4 | 🤝 | G2 | 🟡 | orquestador + equipo | `evaluacion/ev4-accesibilidad.md` (probado en Chrome): EV4-01 acciones de P04 fuera de pantalla (S 4.4) y 4 hallazgos más. **Falta:** prueba con personas |
| EV5 | 🤖 | EV1, EV2, EV3, EV4 | ⬜ | | |
| IT1 | 🤖 | EV5 | ⬜ | | Se divide en IT1.n |
| IT2 | 🤝 | IT1 | ⬜ | | |
| EN1 | 🤖 | IT2 | ⬜ | | |
| EN2 | 🤖 | IT2 | ⬜ | | |
| EN3 | 🤖 | IT2 | ⬜ | | |
| EN4 | 🤖 | IT2 | ⬜ | | |
| EN5 | 👤 | EN1, EN2, EN3, EN4 | ⬜ | | |
| M2 | 🏁 | EN5 | ⬜ | | |
