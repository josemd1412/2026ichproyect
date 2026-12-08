# SafeMine Hands-Free – Especificación de lo desarrollado

**Fecha:** 07/12/2026 · Describe lo que existe hoy en el código (rama `dev`). Cómo probarlo: [`guia-de-uso.md`](guia-de-uso.md).

## 1. Qué es

Aplicación web progresiva (PWA) para reportar riesgos por voz en minería y construcción, pensada para operarios con guantes, casco y ruido. El operario habla, la IA estructura y clasifica el reporte, la pantalla muestra un semáforo y el supervisor recibe la alerta en tiempo real.

## 2. Roles

Hay **5 roles** en el sistema y **3 interfaces**.

| Rol | Quién es | Interfaz que ve | Sala | Puede hacer |
| :--- | :--- | :--- | :---: | :--- |
| `operario` | Trabajador de campo | Operario (`/operario`), siempre de celular | Sí | Reportar, corregir, deshacer, emergencia, pedir ayuda, ver sus reportes, su perfil |
| `supervisor` | Responsable de zona y turno | Supervisor (`/supervisor`), celular o escritorio | Sí | Ver alertas de la sala, recibir, asignar, cerrar, anular, cambiar severidad, reconocer |
| `hse` | Ingeniero de seguridad | Indicadores (`/hse`, escritorio) y supervisor | No | Todo lo del supervisor, indicadores, exportar CSV, telemetría |
| `brigada` | Brigada de emergencia | Interfaz de supervisor | No (canal de brigada) | Recibir alertas rojas y dar acuse. **No puede listar las alertas** (ver §11) |
| `admin` | Soporte técnico | Interfaz HSE | No | Indicadores y telemetría. No gestiona reportes |

Además de los roles hay un **sistema externo**: el modelo de lenguaje (LLM).

Perfil de cada usuario: velocidad y volumen de voz, modo silencio, tema, reporte anónimo por defecto, adaptación emocional, consentimientos (voz, emociones, vocabulario), vocabulario aprendido, racha e insignias.

## 3. Pantallas

| ID | Pantalla | Ruta | Rol | Qué hace |
| :--- | :--- | :--- | :--- | :--- |
| P00 | Consentimiento | `/bienvenida` | Todos | Primer uso; tres permisos por separado |
| P01 | Inicio de turno | `/ingreso` | Todos | Código + PIN en teclado grande, o QR |
| P02 | Principal | `/operario` | Operario | Botón "Toca para hablar", Ayuda y Emergencia |
| P03 | Escuchando | (estado de P02) | Operario | Transcripción en vivo y tiempo (máx. 30 s) |
| P04 | Semáforo | `/operario/semaforo` | Operario | Color, forma, texto, protocolo, Enviar / Corregir / Cancelar |
| P04b | Aclaración | `/operario/aclaracion` | Operario | Pide la zona |
| P05 | Enviado | `/operario/enviado` | Operario | Resumen, reconocimiento, insignias, Deshacer 10 s |
| P06 | Emergencia | `/operario/emergencia` | Operario | Instrucciones, acuse, "Fue falsa alarma" |
| P07 | Mis reportes | `/operario/reportes` | Operario | Lista con estado |
| P08 | Ayuda | `/operario/ayuda` | Operario | 3 ejemplos, 6 tarjetas de riesgo, avisar al supervisor |
| P09 | Perfil | `/perfil` | Todos | Preferencias, "Lo que aprendí de ti", "Mis insignias" |
| S01 | Alertas del turno | `/supervisor` | Supervisor, HSE | Lista por severidad; en escritorio (≥ 1280 px) 3 columnas con filtros y teclado |
| S02 | Alerta entrante | (sobre S01 y S03) | Supervisor | Roja: pantalla completa que exige "Recibido" |
| S03 | Detalle | `/supervisor/reporte/:id` | Supervisor, HSE | Acciones sobre el reporte |
| H01 | Indicadores | `/hse` | HSE, admin | Gráficos, precisión de la IA, calidad de la conversación, CSV (escritorio y celular) |

No existe la pantalla H02 (administrar protocolos y vocabulario).

## 4. Funcionalidades

### Reporte por voz
- Tocar, hablar y volver a tocar; menos de 1 s se descarta y a los 30 s se cierra solo.
- El asistente responde de inmediato ("Entendido…") mientras clasifica, y se le puede interrumpir.
- La IA extrae tipo, zona, ubicación, descripción, personas, severidad y confianza.
- **Tipos de riesgo:** derrame, caída de objetos, derrumbe, incendio, eléctrico, gas, acto inseguro, condición insegura, falta de EPP, persona herida, otro.
- **Severidad:** verde (menor), ámbar (puede causar lesión), rojo (riesgo para la vida).
- **Confirmación:** automática (verde con confianza alta), explícita, o aclaración si falta un dato o la confianza es baja.
- Corrección por voz o tocando (zona, tipo, lugar). Cancelar ofrece deshacer 10 s.
- El protocolo sale de un catálogo (28) y se cita por su código. La IA no inventa protocolos.
- Si el LLM falla o tarda, clasifica un conjunto de reglas y se marca "provisional".

### Emergencia
Mantener 2 s el botón, o decir "emergencia" / "auxilio". Envía sin confirmar y sin usar la IA a la sala y a la brigada. Si nadie confirma en 30 s, se reenvía (hasta 3 veces).

### Supervisión en tiempo real
Salas por zona y turno (3 zonas × 2 turnos), presencia de conectados, acuse al operario por voz y vibración, historial de cada cambio. Los reportes no se borran: se anulan.

**Estados:** BORRADOR → ENVIADO → RECIBIDO → EN_ATENCION → CERRADO. ANULADO desde cualquiera salvo CERRADO.

### Personalización y diseño emocional
- Aprende un término cuando se corrige igual en 2 reportes.
- Registra emociones declaradas o inferidas (con permiso); con estrés antepone "Primero ponte a salvo".
- **Insignias:** Primer aviso; Ojo de halcón (5 en 7 días); Guardián de la zona (3 cerrados en la zona); Respaldo del equipo (3 reconocimientos).
- Mensajes variados, sin culpa; resumen del turno al cerrar sesión.

### Sin conexión
La app abre sin red y guarda los reportes en el celular para enviarlos al volver la señal. **La emergencia sin red no está bien resuelta** (§11).

### Accesibilidad
Semáforo con color, forma, texto y vibración; botones grandes; 3 temas (claro por defecto, oscuro y sol; se cambian en Perfil); velocidad de voz y modo silencio; texto de todo lo que se dice.

### Indicadores HSE
Totales, tiempos de acuse y cierre, reportes por zona, tipo y severidad, serie diaria, coincidencia entre la severidad de la IA y la final, fallos por etapa de la conversación y exportación CSV.

## 5. Comandos de voz

| Intención | Ejemplos |
| :--- | :--- |
| Emergencia | "emergencia", "auxilio" |
| Confirmar | "sí", "envíalo", "confirmo", "dale" |
| No / cancelar | "no", "cancelar", "olvídalo" |
| Corregir | "corregir, la zona es 2", "cambiar el lugar a…" |
| Ayuda | "ayuda", "qué puedo decir" |
| Detalles | "más detalles" |
| Estado | "qué pasó con mi reporte" |
| Velocidad | "habla más lento", "habla más rápido" |

Cualquier otra frase se toma como descripción de un riesgo.

## 6. Arquitectura

Monolito modular en TypeScript (`shared/`, `backend/`, `frontend/`).

| Capa | Tecnología |
| :--- | :--- |
| Frontend | React, Vite, PWA (Workbox), Zustand, IndexedDB |
| Voz | Web Speech API (reconocimiento y síntesis del navegador) |
| Backend | Node 22, Fastify, Socket.IO, Zod |
| Base de datos | PostgreSQL con Prisma |
| LLM | `mock`, `ollama` o `anthropic`, según `LLM_PROVIDER` |
| Despliegue | Frontend en Vercel; backend en Render |

**Módulos del backend:** auth, profile, personalization, realtime, llm-gateway, triage, protocols, reports, alerts, recognition, zones, analytics, telemetry, system.

**Datos:** Area, Zone, Shift, Room, User, Profile, Report, ReportEvent, CorrectiveAction, Protocol, VocabTerm, Recognition, TelemetryEvent.

Más detalle: [`../desing/arquitectura.md`](../desing/arquitectura.md).

## 7. API (`/api`)

| Grupo | Rutas | Acceso |
| :--- | :--- | :--- |
| Sesión | `POST /auth/pin`, `/auth/qr` | Público |
| Perfil | `GET/PATCH /me/profile`, `GET/DELETE /me/vocab`, `GET /me/recognitions`, `GET /me/shift-summary` | Con sesión |
| Reportar | `POST /reports/draft`, `PATCH /reports/:id`, `POST /reports/:id/{confirm,undo,cancel}`, `POST /reports/emergency`, `PATCH /reports/:id/emergency`, `GET /reports`, `POST /rooms/me/help` | Operario |
| Gestionar | `GET /rooms/:id/reports`, `POST /reports/:id/{assign,close,void,recognize}`, `PATCH /reports/:id/severity`, `GET /users/:id/recognitions` | Supervisor, HSE |
| Acuse | `POST /reports/:id/ack` | Supervisor, HSE, brigada |
| Catálogos | `GET /zones`, `GET /protocols`, `GET /protocols/:id` | Con sesión |
| Indicadores | `GET /analytics`, `/analytics/export.csv`, `/telemetry/summary` | HSE, admin |
| Otros | `POST /telemetry`, `GET /health` | Con sesión / público |

**Tiempo real:** `room:join`, `room:presence`, `report:new`, `report:updated`, `report:voided`, `alert:emergency`, `help:request`, `recognition:new`.

## 8. Seguridad y privacidad
- Sesión con token de 12 h; permisos por rol en cada ruta.
- Tras 3 PIN equivocados, pausa de 1 minuto (el QR sigue funcionando).
- No se guarda audio, solo texto. Consentimientos separados y borrables.
- Telemetría anónima. El reporte anónimo oculta el autor a la sala; HSE lo ve.

## 9. Configuración

| Variable | Para qué |
| :--- | :--- |
| `LLM_PROVIDER` | `mock`, `ollama` o `anthropic` |
| `LLM_MODEL`, `OLLAMA_URL`, `ANTHROPIC_API_KEY` | Modelo y acceso |
| `LLM_TIMEOUT_MS` | Espera máxima antes de usar las reglas |
| `DATABASE_URL` | PostgreSQL |
| `JWT_SECRET`, `PORT` | Sesiones y puerto |

El despliegue en Render respondía el 07/12/2026 con `LLM_PROVIDER=mock`: **no usa una IA real**.

## 10. Calidad medida
- 706 pruebas automáticas (2 omitidas, requieren Ollama).
- Rendimiento en laboratorio: 50 clientes sin errores; Lighthouse móvil 95–97 en rendimiento y 100 en accesibilidad ([detalle](../evaluacion/ev1-pruebas-tecnicas.md)).
- Con Ollama en CPU, clasificar tarda unos 15 s (la meta era 4 s).
- No hubo pruebas con usuarios reales, ni medición del reconocimiento de voz con ruido o acentos.

## 11. Fallos y límites conocidos

| # | Problema | Gravedad |
| :-: | :--- | :--- |
| 1 | Una **emergencia sin señal no se guarda**: se pierde al salir de la pantalla. | Alta |
| 2 | Si el servidor no responde, la emergencia dice "AYUDA EN CAMINO" sin haberse enviado. | Alta |
| 3 | En P04, Enviar, Corregir y Cancelar quedan fuera de la pantalla del celular (hay que desplazarse). | Alta |
| 4 | La brigada ve la pantalla del supervisor, pero la API le niega la lista de alertas. | Media |
| 5 | Algunos botones están muy juntos, hay letra de 12 px y con texto al 200 % se desborda. | Media |
| 6 | No se puede decir "estoy en zona 4" para cambiar de zona. | Baja |
| 7 | No implementado: H02, escritura de protocolos y vocabulario, `/stt` (Whisper) y adjuntar foto. Algunas rutas figuran en el contrato pero responden 404 o error. | Baja |
| 8 | El reconocimiento de voz depende de Chrome o Edge y de internet. | Límite |
| 9 | El permiso "usar mi voz" no se aplica: sin él, el micrófono se abre igual. | Media |
