# SafeMine Hands-Free – Propuesta de arquitectura

> Estilo: **monolito modular**, con un **frontend PWA** y un **backend** en el mismo repositorio, desplegados como **un solo proceso** (el backend sirve la API, el WebSocket y los archivos estáticos de la PWA).
> Requerimientos referenciados: [`../entregables/informe-avance-pc2.md`](../entregables/informe-avance-pc2.md) §4. Historias de usuario: [`../propuesta.md`](../propuesta.md). Casos de uso: [`../requerimentos/casos-de-uso.md`](../requerimentos/casos-de-uso.md).

---

## 1. Decisiones principales

| #   | Decisión                                                                                                                                     | Alternativa descartada                                            | Motivo                                                                                                                                                                                                                                                                                     |
| :-- | :------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | **Monolito modular** (1 repo, 1 servidor, módulos por dominio)                                                                               | Microservicios                                                    | Equipo pequeño y MVP académico. Se despliega con un solo comando. Los módulos con límites claros permiten separarlos después si hiciera falta.                                                                                                                                             |
| D2  | **TypeScript en frontend y backend**                                                                                                         | Python en backend                                                 | Un solo lenguaje y tipos compartidos (`shared/`) para el contrato de la API y los eventos de WebSocket.                                                                                                                                                                                    |
| D3  | **Frontend: React + Vite + `vite-plugin-pwa`**                                                                                               | Flutter / React Native                                            | El requisito del curso es una PWA, y la Web Speech API, la vibración y el *service worker* están disponibles en el navegador.                                                                                                                                                              |
| D4  | **Backend: Node.js + Fastify + Socket.IO** (detalle en §1.1)                                                                                 | Supabase / Firebase; Express, NestJS, Hono                        | Control total y funciona offline en LAN (por ejemplo, el campamento minero). Socket.IO resuelve las salas (`zona-turno`) y la reconexión. Fastify trae soporte nativo de TypeScript y validación con Zod.                                                                                  |
| D5  | **BD: PostgreSQL con Prisma** en desarrollo, pruebas y producción                                                                            | SQLite; MongoDB                                                   | Datos relacionales (reportes, eventos, usuarios, salas). El despliegue usa un PostgreSQL gestionado (Supabase) y en local se usa el mismo motor, sin Docker (`npm run db:setup`), para que no haya diferencias entre entornos. Se empezó con SQLite y se cambió al preparar el despliegue. |
| D6  | **Capa de abstracción del LLM** (`LlmProvider`) con adaptadores: Anthropic (Claude), Ollama (local) y *Mock*                                 | Llamar al SDK directo                                             | RF-23 / RNF-14: cambiar de proveedor por `.env`. El *mock* permite hacer la demo y los tests sin API key.                                                                                                                                                                                  |
| D7  | **Voz en el cliente**: Web Speech API (STT y TTS) + **Whisper como alternativa en el servidor** (`/api/stt`)                                 | Solo Whisper                                                      | Web Speech tiene latencia baja y no tiene costo. No está disponible en todos los navegadores (por ejemplo, Firefox) y en Chrome usa un servicio en línea, así que Whisper (whisper.cpp / faster-whisper) cubre esos casos y el modo local.                                                 |
| D8  | **Salida del LLM en JSON validado con Zod** + **clasificador por reglas** como *fallback*                                                    | Texto libre                                                       | RNF-18: evitar alucinaciones. Los protocolos salen solo del catálogo de la base de datos.                                                                                                                                                                                                  |
| D9  | **Offline-first en el operario**: *service worker* + IndexedDB (cola de reportes)                                                            | Solo en línea                                                     | RNF-06: interior mina sin señal.                                                                                                                                                                                                                                                           |
| D10 | **Sin Docker**: se ejecuta directamente con Node.js (`npm run dev` / `npm start`)                                                            | Docker / docker-compose                                           | Proyecto académico: menos configuración y menos requisitos para instalar y evaluar. Solo se requiere PostgreSQL instalado (los scripts `db:*` manejan un clúster propio del proyecto); Ollama y Whisper son opcionales y se instalan aparte.                                               |
| D11 | **Una PWA con 2 interfaces, *mobile-first***: celular (prioritaria) y desktop, elegidas por rol y ancho de pantalla                          | Dos apps separadas (frontend-mobile y frontend-desktop)           | Mismo código, despliegue, voz, API y tipos. El celular es el uso principal (operario y supervisor en campo), y el desktop se usa para gestión y análisis (supervisor en la caseta y HSE). Detalle en §4.2.                                                                                 |
| D12 | **Capa de control híbrida**: comandos críticos y cortos por reglas deterministas (`CommandParser`), lenguaje libre al LLM                    | Todo por LLM                                                      | Lecciones 10 y 11: una emergencia no puede depender de un LLM (latencia, costo, no determinismo). Detalle en §5.1 y en la [guía de voz](guia-de-voz.md) §2.                                                                                                                                |
| D13 | **RAG ligero para protocolos**: recuperación del catálogo por `tipo` + palabras clave, y cita del identificador; sin base de datos vectorial | Base vectorial con *embeddings* / protocolos generados por el LLM | Lección 11: respuestas fundamentadas y sin alucinaciones. El catálogo es pequeño; se pueden agregar *embeddings* después sin cambiar la interfaz.                                                                                                                                          |
| D14 | **Telemetría conversacional anonimizada** (módulo `telemetry`)                                                                               | Sin registros / *logs* con datos personales                       | Lección 11 (*testing* conversacional) y Lección 13: medir turnos, fallos por etapa y latencias (RNF-19, RNF-20) cumpliendo la Ley 29733 (RNF-09).                                                                                                                                          |

### 1.1 Librerías del backend (TypeScript)

| Necesidad | Librería | Motivo |
| :--- | :--- | :--- |
| Servidor HTTP | `fastify` + `fastify-type-provider-zod` | Rápido, con tipos nativos. Valida las peticiones y respuestas con los mismos esquemas Zod. |
| Plugins | `@fastify/jwt`, `@fastify/static`, `@fastify/rate-limit`, `@fastify/cors` | JWT y roles (RNF-07), servir la PWA desde el mismo proceso (D1), proteger el login y CORS en desarrollo. |
| Tiempo real | `socket.io` | Salas por zona y turno, presencia (*awareness*) y reconexión automática. |
| Validación | `zod` | Esquemas compartidos con el frontend (`shared/`) y validación de la salida del LLM (RNF-18). |
| Base de datos | `prisma` | ORM tipado y migraciones sobre PostgreSQL con `@prisma/adapter-pg` (D5). |
| LLM | `@anthropic-ai/sdk`, `ollama` | Adaptadores detrás de la interfaz `LlmProvider` (D6). |
| Ejecución en desarrollo | `tsx` | Ejecuta TypeScript sin paso de compilación. |
| Pruebas | `vitest` | Rápido y compatible con TypeScript y Vite (también se usa en el frontend). |

**Alternativas evaluadas:** Express (muy conocida, pero los tipos van aparte y no trae validación), NestJS (muy estructurada, pero pesada y con una curva de aprendizaje alta para un MVP académico) y Hono (ligera y tipada, pero con menos plugins y ejemplos con Socket.IO). Si el equipo ya domina Express, puede reemplazar Fastify sin que cambie la arquitectura: solo cambia la capa de rutas.

---

## 2. Diagrama C4 – Nivel 1: Contexto

```mermaid
flowchart TB
    op["👷 Operario<br/>[Persona]<br/>Reporta riesgos por voz<br/>con guantes y casco"]
    sup["🦺 Supervisor de turno<br/>[Persona]<br/>Recibe y gestiona alertas"]
    hse["📊 Ingeniero HSE<br/>[Persona]<br/>Indicadores y protocolos"]
    bri["🚑 Brigada de emergencia<br/>[Persona]<br/>Recibe alertas rojas"]

    sys["<b>SafeMine Hands-Free</b><br/>[Sistema de software]<br/>PWA de reporte de riesgos por voz,<br/>clasificación con IA y alertas multiusuario"]

    llm["Proveedor LLM<br/>[Sistema externo]<br/>Claude API / Ollama local"]
    stt["Servicio de voz<br/>[Sistema externo]<br/>Web Speech API del navegador /<br/>Whisper local"]

    op -->|"Habla, confirma, recibe semáforo<br/>[HTTPS / WSS]"| sys
    sup -->|"Recibe alertas, asigna, cierra<br/>[HTTPS / WSS]"| sys
    hse -->|"Consulta indicadores, exporta CSV,<br/>edita protocolos [HTTPS]"| sys
    sys -->|"Alertas rojas [WSS]"| bri
    sys -->|"Estructura y clasifica reportes<br/>[HTTPS / JSON]"| llm
    sys -->|"Transcripción y síntesis de voz"| stt

    classDef person fill:#08427b,color:#fff,stroke:#052e56
    classDef system fill:#1168bd,color:#fff,stroke:#0b4884
    classDef ext fill:#999,color:#fff,stroke:#6b6b6b
    class op,sup,hse,bri person
    class sys system
    class llm,stt ext
```

---

## 3. Diagrama C4 – Nivel 2: Contenedores

```mermaid
flowchart TB
    op["👷 Operario"]
    sup["🦺 Supervisor / HSE"]

    subgraph boundary["SafeMine Hands-Free (un solo despliegue)"]
        direction TB
        pwa["<b>PWA Frontend</b><br/>[React + Vite + TypeScript]<br/>Pantallas del operario, supervisor y HSE.<br/>Módulo de voz, semáforo, cola offline"]
        sw["<b>Service Worker</b><br/>[Workbox]<br/>Caché de la app, background sync"]
        idb[("<b>IndexedDB</b><br/>[Navegador]<br/>Cola de reportes offline,<br/>perfil en caché")]
        api["<b>Backend monolito</b><br/>[Node.js + Fastify + Socket.IO]<br/>API REST, WebSocket de salas,<br/>sirve los estáticos de la PWA"]
        db[("<b>Base de datos</b><br/>[PostgreSQL, Prisma]<br/>Usuarios, salas, reportes,<br/>eventos, perfiles, protocolos")]
        whisper["<b>Whisper (opcional)</b><br/>[whisper.cpp / faster-whisper]<br/>STT local alternativo"]
    end

    llm["Proveedor LLM<br/>Claude API / Ollama / Mock"]

    op -->|HTTPS| pwa
    sup -->|HTTPS| pwa
    pwa <-->|"REST JSON [HTTPS]<br/>eventos [WSS / Socket.IO]"| api
    pwa --- sw
    sw --- idb
    api -->|"Prisma [SQL]"| db
    api -->|"HTTP"| whisper
    api -->|"HTTPS JSON"| llm
```

| Contenedor | Responsabilidad | Tecnología |
| :--- | :--- | :--- |
| PWA Frontend | UI no convencional (semáforo, *push-to-talk*), STT/TTS en el navegador, vibración, ayuda contextual, dashboard | React 19, Vite, TypeScript, Zustand (estado), Socket.IO client, `vite-plugin-pwa` |
| Service Worker + IndexedDB | Funcionamiento offline, cola de reportes y sincronización | Workbox, `idb` |
| Backend monolito | Autenticación, reportes, triage con LLM, salas en tiempo real, personalización, reconocimiento e indicadores | Node 22 LTS, Fastify, Socket.IO, Zod, Prisma |
| Base de datos | Persistencia y auditoría | PostgreSQL (clúster local en desarrollo; gestionado en producción) |
| Whisper (opcional) | STT local cuando no hay Web Speech o se necesita privacidad o funcionamiento offline en LAN | whisper.cpp server o faster-whisper |
| Proveedor LLM | Estructurar, clasificar y adaptar el tono | Claude API, Ollama (Llama / Qwen / Gemma / Mistral) o *Mock* |

---

## 4. Diagrama C4 – Nivel 3: Componentes del backend

```mermaid
flowchart TB
    subgraph backend["Backend monolito (Fastify)"]
        direction TB
        http["HTTP Routes<br/>/api/*"]
        ws["Realtime Gateway<br/>Socket.IO · salas zona-turno"]

        auth["auth<br/>PIN / QR, JWT, roles"]
        reports["reports<br/>crear, confirmar, corregir,<br/>deshacer, estados, eventos"]
        triage["triage<br/>orquesta la clasificación:<br/>prompt + esquema + reglas"]
        llmgw["llm-gateway<br/>interfaz LlmProvider"]
        rules["rules-classifier<br/>fallback por palabras clave"]
        protocols["protocols<br/>catálogo y vocabulario por área"]
        profile["profile<br/>personalización continua,<br/>emociones, preferencias"]
        recog["recognition<br/>rachas, insignias,<br/>reconocimientos del supervisor"]
        alerts["alerts<br/>emitir a sala / brigada,<br/>escalamiento"]
        analytics["analytics<br/>indicadores, export CSV"]
        voice["voice<br/>proxy STT Whisper (opcional)"]
        telemetry["telemetry<br/>eventos anónimos por etapa<br/>(ASR / LLM / lógica), turnos, latencias"]
        repo["persistence<br/>Prisma client"]
    end

    subgraph adapters["Adaptadores LLM"]
        anth["AnthropicProvider"]
        oll["OllamaProvider"]
        mock["MockProvider"]
    end

    http --> auth & reports & profile & analytics & protocols & voice & telemetry
    triage --> telemetry
    ws --> auth
    reports --> triage
    triage --> llmgw
    triage --> rules
    triage --> protocols
    triage --> profile
    reports --> alerts
    reports --> recog
    reports --> profile
    alerts --> ws
    recog --> ws
    llmgw --> anth & oll & mock
    reports & profile & recog & protocols & analytics & auth & telemetry --> repo
```

### 4.1 Componentes del frontend

```mermaid
flowchart LR
    subgraph pwa["PWA (React)"]
        router["Router por rol<br/>operario / supervisor / hse"]
        shells["layouts/<br/>MobileShell 📱 (prioritaria)<br/>DesktopShell 💻"]
        subgraph operario["features/operario"]
            ptt["PushToTalkButton"]
            semaforo["SemaforoScreen"]
            emerg["EmergencyHold"]
            help["ContextHelp + RiskCards"]
            mine["MisReportes"]
        end
        subgraph supervisor["features/supervisor"]
            dash["Dashboard"]
            overlay["AlertOverlay"]
            detail["ReportDetail"]
        end
        subgraph hse["features/hse"]
            kpi["Indicadores + CSV"]
            proto["Protocolos"]
        end
        subgraph core["core"]
            voiceSvc["voice/<br/>SpeechInput (WebSpeech | Whisper)<br/>SpeechOutput (TTS)<br/>CommandParser"]
            haptics["feedback/<br/>patrones de vibración (corta/doble/larga),<br/>sonidos, animaciones"]
            apiClient["api/ REST client"]
            socket["realtime/ Socket.IO client"]
            offline["offline/ cola IndexedDB"]
            store["store/ Zustand<br/>sesión, perfil, reporte actual"]
        end
    end
    router --> shells
    shells --> operario & supervisor & hse
    operario --> voiceSvc & haptics & apiClient & offline & store
    supervisor --> socket & apiClient & haptics
    hse --> apiClient
```

### 4.2 Plataformas: interfaz celular y desktop

Una sola PWA, diseñada primero para celular (*mobile-first*): los estilos base son los del celular y la interfaz desktop se agrega con *media queries* desde 1280 px. El `router` elige el *shell* según el rol y el ancho de pantalla.

| Interfaz | Prioridad | Usuarios | Pantallas | Características |
| :--- | :--- | :--- | :--- | :--- |
| 📱 Celular (`MobileShell`) | **Alta**: se diseña y construye primero | Operario; supervisor en campo | P00–P09; S01 compacto, S02, S03 | Una columna, botones ≥ 20 mm, voz, vibración y offline. Instalable desde el navegador del celular. |
| 💻 Desktop (`DesktopShell`) | Secundaria | Supervisor en la caseta; ingeniero HSE | S01 completo, S02, S03; H01, H02 (H01 también en celular, en una columna) | Varias columnas (lista + detalle), filtros, gráficos, exportación CSV y navegación por teclado (WCAG 2.2 AA). |

Las features (`operario`, `supervisor`, `hse`) y el `core` (voz, API, tiempo real) son los mismos en las dos interfaces. Solo cambian el *layout* y la densidad de información.

`SpeechInput` es una interfaz con dos implementaciones (`WebSpeechInput`, `WhisperInput`). Se elige en tiempo de ejecución según la disponibilidad del navegador y la preferencia del usuario, con la misma idea que la capa de abstracción del LLM.

---

## 5. Capa de abstracción del LLM

```ts
// backend/src/modules/llm-gateway/LlmProvider.ts
export interface LlmProvider {
  readonly name: 'anthropic' | 'ollama' | 'mock';
  /** Devuelve JSON que el llamador valida con un esquema Zod. */
  completeJson(input: {
    system: string;
    user: string;
    jsonSchema: object;      // esquema derivado del Zod schema
    timeoutMs: number;       // p.ej. 8000
  }): Promise<unknown>;
  health(): Promise<boolean>;
}

// Fábrica: el único punto que lee la configuración
export function createLlmProvider(env: Env): LlmProvider {
  switch (env.LLM_PROVIDER) {
    case 'anthropic': return new AnthropicProvider(env.ANTHROPIC_API_KEY, env.LLM_MODEL);
    case 'ollama':    return new OllamaProvider(env.OLLAMA_URL, env.LLM_MODEL);
    default:          return new MockProvider();   // reglas deterministas para demo/tests
  }
}
```

**Esquema de salida del triage (Zod):**

```ts
export const TriageResult = z.object({
  tipo: z.enum(['derrame','caida_objetos','derrumbe','incendio','electrico','gas',
                'acto_inseguro','condicion_insegura','epp_faltante','persona_herida','otro']),
  zona: z.string().nullable(),            // null → el asistente pregunta la zona
  ubicacion: z.string().nullable(),
  descripcion: z.string().max(500),
  personasAfectadas: z.number().int().min(0).nullable(),
  severidad: z.enum(['verde','ambar','rojo']),
  esEmergencia: z.boolean(),
  confianza: z.number().min(0).max(1),
  emocionInferida: z.enum(['calma','apuro','estres','miedo']).nullable(),
  faltantes: z.array(z.enum(['zona','tipo','descripcion'])),
});
```

**Flujo del triage:** el *prompt* del sistema incluye el rol, las reglas de severidad, el vocabulario del área y del usuario y la lista de tipos válidos → `completeJson` → validación Zod → si no es válido, reintento 1 vez → si vuelve a fallar o hay *timeout*, `rules-classifier`. Luego `protocols` busca el protocolo por `tipo` en la base de datos (nunca lo genera el LLM). El triage se llama con **temperatura 0** en Ollama y con **salida estructurada** en Anthropic (su API actual no acepta `temperature`) para respuestas consistentes (RNF-18). La `confianza` decide el diálogo según la [guía de voz](guia-de-voz.md) §4: si `confianza < 0.6` o `faltantes` no está vacío, el frontend pide una aclaración (P04b); entre 0.6 y 0.8, o si es ámbar o rojo, confirmación explícita; verde con ≥ 0.8, confirmación implícita con deshacer (RF-08).

Un segundo uso del LLM, opcional y barato, redacta el **mensaje del asistente** (resumen + reconocimiento) adaptado al perfil (tono, longitud y emoción). Si falla, se usan plantillas de *microcopy* revisadas (RNF-10).

### 5.1 Capa de control híbrida y pipeline VUI

Aplica las Lecciones 10 y 11. El mapeo completo de las 8 etapas del pipeline VUI está en la [guía de voz](guia-de-voz.md) §1.

```mermaid
flowchart LR
    mic["🎤 Push-to-talk<br/>(AEC, ruido, VAD explícito)"] --> asr["ASR streaming<br/>Web Speech / Whisper"]
    asr --> router{"CommandParser<br/>¿comando conocido?"}
    router -- "emergencia · sí · cancelar ·<br/>corregir · ayuda" --> det["Acción determinista<br/>(sin LLM)"]
    router -- "lenguaje libre" --> back["Backchannel local<br/>≤ 700 ms"]
    back --> triage["triage (LLM, temp. 0)<br/>+ validación Zod"]
    triage -- "falla / timeout" --> rules["rules-classifier"]
    triage --> rag["RAG ligero:<br/>protocolo del catálogo + cita"]
    rules --> rag
    rag --> dm["Gestión del diálogo<br/>confirmación según riesgo"]
    det --> dm
    dm --> tts["TTS + texto + vibración<br/>(barge-in activo)"]
    tts -. "usuario presiona botón" .-> mic
```

- **Determinista primero:** los comandos críticos se resuelven en el cliente, también sin red (D12).
- **Presupuesto de latencia:** ≤ 300 ms local, ≤ 700 ms primer audio (*backchannel*) y ≤ 4 s semáforo (RNF-05).
- ***Barge-in*:** `SpeechOutput.cancel()` se ejecuta al presionar el botón o al detectar un comando (RF-28).
- **Telemetría:** cada etapa registra su latencia y, si falla, en qué etapa falló (D14).

---

## 6. Secuencia: reporte por voz (CU-02)

```mermaid
sequenceDiagram
    actor Op as Operario
    participant UI as PWA (Operario)
    participant STT as SpeechInput
    participant API as Backend /api/reports
    participant TR as triage
    participant LLM as LlmProvider
    participant DB as DB
    participant WS as Socket.IO sala zona-turno
    participant Sup as PWA (Supervisor)

    Op->>UI: Toca el botón
    UI->>STT: start()
    UI-->>Op: bip + vibración + borde pulsante (≤300 ms)
    Op->>STT: "Reporto derrame de aceite en zona 3"
    STT-->>UI: transcripción parcial / final
    Op->>UI: Toca el botón otra vez
    UI->>API: POST /api/reports/draft {texto, zonaActual}
    API->>TR: classify(texto, perfil)
    TR->>LLM: completeJson(system, user, schema)
    LLM-->>TR: JSON
    TR->>TR: valida con Zod (reintento / reglas)
    TR->>DB: protocolo por tipo
    TR-->>API: TriageResult + protocolo + mensaje
    API->>DB: guarda borrador
    API-->>UI: 200 {draftId, severidad, resumen, protocolo}
    UI-->>Op: Semáforo ámbar + TTS "¿Lo envío?"
    Op->>UI: "Sí"
    UI->>API: POST /api/reports/{id}/confirm
    API->>DB: estado ENVIADO + evento + perfil + racha
    API->>WS: emit report:new
    WS-->>Sup: alerta ámbar (≤2 s)
    API-->>UI: 200 {reconocimiento}
    UI-->>Op: Check + "Gracias, Rubén…" + Deshacer (10 s)
```

---

## 7. Modelo de datos (simplificado)

```mermaid
erDiagram
    USER ||--o{ REPORT : crea
    USER ||--|| PROFILE : tiene
    USER }o--|| ROLE : es
    ZONE ||--o{ REPORT : ocurre_en
    ZONE ||--o{ ROOM : define
    SHIFT ||--o{ ROOM : define
    ROOM ||--o{ USER : agrupa
    REPORT ||--o{ REPORT_EVENT : registra
    REPORT ||--o{ TELEMETRY_EVENT : mide
    REPORT }o--o| PROTOCOL : sugiere
    REPORT ||--o{ CORRECTIVE_ACTION : genera
    USER ||--o{ RECOGNITION : recibe
    AREA ||--o{ ZONE : contiene
    AREA ||--o{ VOCAB_TERM : vocabulario
    PROFILE ||--o{ VOCAB_TERM : personal

    USER {
        string id PK
        string nombre
        string pinHash
        string qrToken
        string rol
        string areaId
    }
    PROFILE {
        string userId PK
        float ttsRate
        float ttsVolume
        string tema
        bool adaptarEmocion
        bool anonimoPorDefecto
        float palabrasPorMinuto
        int racha
        json insignias
        json emociones
    }
    REPORT {
        string id PK
        string autorId
        string zonaId
        string tipo
        string descripcion
        string transcripcion
        string severidadIA
        string severidadFinal
        float confianza
        bool emergencia
        bool anonimo
        string estado
        datetime creadoEn
    }
    REPORT_EVENT {
        string id PK
        string reportId
        string actorId
        string deEstado
        string aEstado
        string nota
        datetime en
    }
    PROTOCOL {
        string id PK
        string tipo
        string pasosInmediatos
        string detalle
        bool activo
    }
    CORRECTIVE_ACTION {
        string id PK
        string reportId
        string responsable
        string accion
        string estado
    }
    VOCAB_TERM {
        string id PK
        string termino
        string normalizado
        int frecuencia
    }
    RECOGNITION {
        string id PK
        string userId
        string tipo
        string deUserId
        datetime en
    }
    ROOM {
        string id PK
        string zonaId
        string turnoId
    }
    TELEMETRY_EVENT {
        string id PK
        string reportId
        string sesionAnonima
        string etapa
        bool fallo
        int latenciaMs
        int turno
        float confianza
        string grupoAuditoria
        datetime en
    }
```

**Estados del reporte:** `BORRADOR → ENVIADO → RECIBIDO → EN_ATENCION → CERRADO`, con `ANULADO` (deshacer, falsa alarma o duplicado) desde cualquier estado distinto de `CERRADO`. Cada transición se registra en `REPORT_EVENT` (RNF-08). El audio **no** se persiste (RNF-09).

---

## 8. API y eventos

**REST (`/api`)**

| Método | Ruta | Rol | Descripción |
| :--- | :--- | :--- | :--- |
| POST | `/auth/pin` · `/auth/qr` | público | Login, devuelve JWT + perfil |
| GET / PATCH | `/me/profile` | todos | Perfil y preferencias |
| POST | `/reports/draft` | operario | Texto → triage → borrador |
| PATCH | `/reports/:id` | operario | Corregir campo |
| POST | `/reports/:id/confirm` | operario | Enviar |
| POST | `/reports/:id/undo` | operario | Deshacer (≤ 10 s) |
| POST | `/reports/emergency` | operario | Emergencia inmediata |
| GET | `/reports?mine=1` | operario | Mis reportes |
| GET | `/rooms/:id/reports` | supervisor | Reportes de la sala |
| POST | `/reports/:id/ack` · `/assign` · `/close` · `/void` | supervisor | Gestión de estados |
| POST | `/reports/:id/recognize` | supervisor | Reconocer al operario (botón "Reconocer") |
| GET | `/analytics?from&to` · `/analytics/export.csv` | hse | Indicadores y exportación |
| CRUD | `/protocols` · `/vocab` | hse | Catálogos |
| POST | `/stt` | todos | Audio → texto con Whisper (opcional) |
| POST | `/telemetry` | todos | Eventos anónimos del cliente (latencia y fallos de ASR, *barge-in*) |
| GET | `/telemetry/summary` | hse | Fallos por etapa, turnos por diálogo, latencias p90 y WER por grupo (HU-26) |
| GET | `/health` | público | Estado de la BD y del LLM |

**WebSocket (Socket.IO), sala = `room:{zona}-{turno}`**

| Evento | Dirección | Contenido |
| :--- | :--- | :--- |
| `room:join` / `room:presence` | C→S / S→C | Unirse y lista de conectados (*awareness*) |
| `report:new` | S→C (sala) | Reporte confirmado |
| `alert:emergency` | S→C (sala + brigada) | Alerta roja |
| `report:updated` | S→C (sala + autor) | Cambio de estado (acuse al operario) |
| `report:voided` | S→C (sala) | Deshacer o anulación |
| `recognition:new` | S→C (autor) | Reconocimiento del supervisor o insignia |

---

## 9. Estructura del repositorio propuesta

```
safemine-handsfree/
├── README.md
├── LICENSE                     # MIT
├── .env.example                # LLM_PROVIDER, LLM_MODEL, ANTHROPIC_API_KEY, OLLAMA_URL, JWT_SECRET...
├── package.json                # npm workspaces: frontend, backend, shared
├── docs/                       # (documentation/ actual) informes, C4, guía de instalación
├── shared/                     # tipos y esquemas Zod compartidos (TriageResult, eventos WS)
├── frontend/
│   ├── vite.config.ts          # vite-plugin-pwa (manifest, workbox)
│   └── src/
│       ├── app/                # router por rol y plataforma, providers
│       ├── layouts/            # MobileShell (prioritaria), DesktopShell
│       ├── core/               # voice/, feedback/, api/, realtime/, offline/, store/
│       ├── features/
│       │   ├── operario/       # P00–P09
│       │   ├── supervisor/     # S01–S03
│       │   └── hse/            # H01–H02
│       └── design-system/      # tokens (colores semáforo, tipografía, temas oscuro/claro/sol), Button, StatusShape
└── backend/
    ├── prisma/
    │   ├── schema.prisma
    │   └── seed/               # datos simulados: usuarios, zonas, turnos, protocolos, 60+ reportes
    └── src/
        ├── server.ts           # Fastify + Socket.IO + estáticos del frontend
        ├── config/env.ts
        └── modules/
            ├── auth/  reports/  triage/  llm-gateway/  rules-classifier/
            ├── protocols/  profile/  recognition/  alerts/  analytics/  voice/  telemetry/
            └── realtime/
```

**Regla de dependencias entre módulos:** las rutas llaman a los servicios del módulo, y los módulos se comunican solo por su interfaz pública (`index.ts`). Solo `persistence` toca Prisma y solo `llm-gateway` conoce a los proveedores.

---

## 10. Despliegue y ejecución

```mermaid
flowchart LR
    subgraph laptop["Laptop / servidor de campamento"]
        node["Node.js<br/>backend + PWA estática<br/>:443 (HTTPS)"]
        pg[("PostgreSQL<br/>:5433 (local)")]
        ollama["Ollama (opcional)<br/>:11434"]
        wh["Whisper (opcional)<br/>:9000"]
        node --- pg
        node -.-> ollama
        node -.-> wh
    end
    cel["📱 Interfaz celular<br/>operarios y supervisor en campo<br/>PWA instalada"] -->|WiFi / 4G| node
    tab["💻 Interfaz desktop<br/>supervisor en caseta, HSE"] -->|WiFi| node
    node -.->|internet opcional| claude["Claude API"]
```

- **Desarrollo:** `npm install && cp .env.example .env && npm run db:setup && npm run dev` (Vite en :5173 con *proxy* al backend en :3000). Las pruebas (`npm test`) levantan su propio PostgreSQL desechable.
- **Demo / producción:** `npm run build && npm start` → un solo proceso sirve todo. HTTPS es obligatorio para el micrófono en dispositivos móviles (certificado local con `mkcert` o un túnel como `cloudflared`).
- **Modo 100 % local (sin internet):** `LLM_PROVIDER=ollama` + Whisper. Es útil en campamentos mineros sin conexión.
- **Modo demo sin credenciales:** `LLM_PROVIDER=mock`.

---

## 11. Atributos de calidad → tácticas

| RNF | Táctica arquitectónica |
| :--- | :--- |
| RNF-05 Latencia | Retroalimentación local inmediata (≤ 300 ms) desacoplada del LLM. *Backchannel* local ≤ 700 ms mientras responde el LLM. *Timeout* de 8 s con *fallback* por reglas. Modelos pequeños o rápidos para el triage. |
| RNF-06 Offline | Service worker (caché de la app), cola en IndexedDB, Background Sync y clasificador por reglas también en el cliente (`shared/`). |
| RNF-07 Seguridad | JWT corto + *refresh*, *guard* de rol por ruta y en `room:join`, *rate limit* en `/auth`, HTTPS. |
| RNF-08 Trazabilidad | Tabla de eventos sin borrado; los reportes solo se anulan. |
| RNF-09 Privacidad | Audio solo en memoria. Emociones opcionales y borrables. Consentimiento granular en P00. Indicador de micrófono activo. Telemetría sin identificadores personales (`sesionAnonima`). Ley N.° 29733. |
| RNF-14 Mantenibilidad | `LlmProvider` y `SpeechInput` como puertos con adaptadores. Esquemas compartidos en `shared/`. |
| RNF-15 Escalabilidad | Salas de Socket.IO. Si se necesitara más, adaptador Redis de Socket.IO + PostgreSQL sin cambiar los módulos. |
| RNF-18 Fiabilidad IA | Esquema estricto, catálogo cerrado de tipos y protocolos (RAG ligero con cita, D13), temperatura 0, confianza mínima y *human-in-the-loop* del supervisor (marco de Wharton, situación 2). |
| RNF-19 Observabilidad | Módulo `telemetry` con eventos por etapa y endpoint de resumen (D14). |
| RNF-20 Equidad del ASR | Campo `grupoAuditoria` (acento y género declarados solo en sesiones de auditoría) para comparar el WER por grupo. |


## 
7 video usando
2 de cada uno 8 entrevistas. 
Si se puede más.
