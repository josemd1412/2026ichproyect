# SafeMine Hands-Free – Evaluación formativa (nodo EVF)

Resultado del nodo **EVF 🤝** del [grafo de tareas](../grafo.md): pre-filtrado automático y revisión experta asistida por IA, antes de la PC3. Sigue el [plan de evaluación](plan-evaluacion.md) §1, §3, §4 y §5 (Lecciones 12 y 13).

> **Estado:** borrador para revisión del equipo. La Lección 13 indica que la IA hace el pre-filtrado y el experto humano decide. Las severidades de este informe son una **propuesta**: el equipo debe confirmarlas, descartarlas o ajustarlas (ver la [sección final](#9-para-revisión-del-equipo)).
>
> Fecha: 2026-11-27. Base revisada: rama de EVF sobre `main` en el commit "docs: FE7 en verde" (P00–P09, P04b, S01–S03 en celular y desktop, H01).

---

## 1. Método (DECIDE abreviado)

| Paso | Aplicación en esta evaluación |
| :--- | :--- |
| **Objetivos** | 1) Detectar violaciones de accesibilidad WCAG 2.2 A/AA en todas las pantallas programadas. 2) Encontrar problemas de usabilidad y de diseño conversacional que se puedan corregir antes de la demo al 80 %. 3) Verificar en el código las 4 condiciones de accesibilidad de [informe PC2](../entregables/informe-avance-pc2.md) §2.3 y los *checks* de la experiencia con IA (plan §5). |
| **Preguntas** | ¿Hay errores de ARIA, nombres o estructura que un lector de pantalla note? ¿El operario puede ver o escuchar lo que el sistema entendió en cada paso (golfo de evaluación)? ¿Sabe qué hacer en cada paso (golfo de ejecución)? ¿Algún comando corto produce una acción irreversible? ¿Todo lo hablado también se muestra como texto? |
| **Métodos** | (a) Escaneo automático con *axe-core* 4.14 en jsdom. (b) Lighthouse 12.8 sobre el *build* servido. (c) Evaluación heurística experta (10 heurísticas de Nielsen + heurísticas VUI de la [guía de voz](../desing/guia-de-voz.md): confirmaciones según riesgo §4, prevención de errores y revelación progresiva §5, *barge-in* §1, personalidad §3, comandos distinguibles §8, checklist ético §9). (d) Recorrido cognitivo de los Flujos 1–4 (informe §10.3) con los golfos de Norman. (e) Puntuación con la fórmula de severidad de la Lección 13. |
| **Problemas prácticos** | Sin usuarios reales ni celular físico en esta etapa (ver §7). La revisión se hizo sobre el código y los tests, no sobre capturas. |
| **Ética** | No participan personas. No se graba audio. |
| **Interpretación** | *S* = I·0.4 + F·0.3 + R·0.2 + C·0.1 (escalas 1–5 del plan §4). *S* ≥ 4: corregir antes de la PC3; 3 ≤ *S* < 4: iteración; *S* < 3: *backlog*. |

---

## 2. Escaneo automático con *axe-core*

**Test:** [`frontend/src/__a11y__/axe.test.tsx`](../../frontend/src/__a11y__/axe.test.tsx). Renderiza la app real (router, sesión, tema y *shells*) con `fetch` y tiempo real simulados, prepara los *stores* de cada pantalla y ejecuta `axe.run` con las etiquetas `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa` y `best-practice`. Una violación nueva hace fallar el test; las aceptadas como pendientes irían en la constante `KNOWN` (hoy vacía).

```bash
npx vitest run frontend/src/__a11y__/axe.test.tsx               # verificación
A11Y_REPORT=1 npx vitest run frontend/src/__a11y__/axe.test.tsx  # imprime cada violación y su selector
```

**Resultados (17 casos):**

| Pantalla | Ancho | Estado simulado | Violaciones antes | Violaciones después |
| :--- | :---: | :--- | :---: | :---: |
| P00 Consentimiento | 360 px | Primer uso | 0 | 0 |
| P01 Inicio de turno | 360 px | Sin sesión | 0 | 0 |
| P02 Mantén para hablar | 360 px | Sesión de operario | 0 | 0 |
| P03 Escuchando | 360 px | Botón presionado con transcripción parcial | 0 | 0 |
| P04 Semáforo | 360 px | Borrador ámbar con protocolo | 0 | 0 |
| P04b Aclaración | 360 px | 2 zonas conocidas | 0 | 0 |
| P05 Enviado | 360 px | Enviado con racha | 0 | 0 |
| P06 Emergencia | 360 px | Alerta enviada y recibida | 0 | 0 |
| P07 Mis reportes | 360 px | 3 reportes | 0 | 0 |
| P08 Ayuda | 360 px | Desde P02 | 0 | 0 |
| P09 Perfil | 360 px | Con vocabulario aprendido | 0 | 0 |
| S01 compacto 📱 | 360 px | 3 alertas de la sala | 1 (`aria-prohibited-attr`) | 0 |
| S02 *overlay* 📱 | 360 px | `report:new` rojo de emergencia | 1 (`aria-prohibited-attr`) | 0 |
| S03 detalle 📱 | 360 px | Reporte rojo | 1 (`aria-prohibited-attr`) | 0 |
| S01 completo 💻 | 1280 px | 3 alertas + panel | 1 (`aria-prohibited-attr`) | 0 |
| S03 en panel 💻 | 1280 px | Reporte seleccionado | 1 (`aria-prohibited-attr`) | 0 |
| H01 Indicadores 💻 | 1280 px | Analytics y telemetría de ejemplo | 0 | 0 |

La única violación encontrada era la misma en las 5 vistas del supervisor: el contenedor de avisos `.sm-sup-notices` tenía `aria-label` en un `div` sin rol, y ARIA no permite nombrar un elemento genérico. Se corrigió con `role="region"` (hallazgo EVF-06). También se probaron una vez las reglas experimentales de axe, sin violaciones nuevas.

**Limitaciones del escaneo:**
- jsdom no calcula diseño ni colores. Por eso se desactivaron `color-contrast` y `target-size`, porque darían resultados falsos. El contraste ≥ 7:1 ya lo verifica [`design-system/themes.test.tsx`](../../frontend/src/design-system/themes.test.tsx) (nodo B5) con los colores de los 3 temas. Los tamaños táctiles (`--touch-min` 76 px, `--touch-gap` 32 px y el botón ≥ 50 vh) los verifican los tests de FE3. El contraste real sobre el *build* lo midió Lighthouse en P00 (§3).
- axe solo detecta entre el 30 % y el 50 % de los problemas WCAG. No evalúa el sentido de los textos, el orden lógico ni la experiencia por voz; eso se cubre en §4 y §5.
- P02 tiene `role="status"` en varios lugares (micrófono y frase del asistente). axe no lo marca, pero conviene revisarlo con un lector de pantalla real (TalkBack) por si hay anuncios duplicados.

---

## 3. Lighthouse

Se ejecutó **Lighthouse 12.8.2** con Chromium en modo celular (emulación de pantalla y red 4G lenta simulada) sobre el *build* de producción servido por el backend (`node backend/dist/server.js`, `LLM_PROVIDER=mock`, puerto 3917, detenido por su PID al terminar).

```bash
npm run build
JWT_SECRET=<secreto> DATABASE_URL=file:./dev.db PORT=3917 LLM_PROVIDER=mock node backend/dist/server.js
CHROME_PATH=/usr/bin/chromium npx -y lighthouse@12 http://localhost:3917/ \
  --only-categories=accessibility,best-practices,performance --form-factor=mobile \
  --chrome-flags="--headless=new --no-sandbox" --output=html --output-path=./lighthouse-p00.html
```

| Categoría | Puntaje | Observaciones |
| :--- | :---: | :--- |
| Accesibilidad | **100** | Incluye el contraste real del tema oscuro en P00. |
| Buenas prácticas | **100** | Solo `valid-source-maps`, que no cuenta para el puntaje. |
| Rendimiento | **72** | FCP 4.4 s, LCP 4.7 s, TTI 4.8 s. Un único *bundle* JS de 644 KB, de los que unos 402 KB no se usan en P00. Sin compresión de texto (ahorro estimado de 470 KB). `registerSW.js` y el CSS bloquean el renderizado (ahorro estimado de 450 ms). Ver EVF-05. |
| PWA | — | Lighthouse 12 ya no tiene la categoría PWA. Se verificó a mano: `manifest.webmanifest` válido (`standalone`, `portrait`, `lang: es`, íconos de 192 y 512 px y uno *maskable*), `sw.js` responde 200, `<html lang="es">` y `meta viewport` sin bloqueo de zoom. |

**Pendiente para el equipo:**
1. Lighthouse solo auditó la URL inicial, que sin sesión lleva a P00 (`/bienvenida`). Las pantallas con sesión (P02, S01, H01) necesitan iniciar sesión en el navegador antes de auditarlas: abrir Chrome DevTools → Lighthouse después de entrar con un usuario demo de `npm run seed`.
2. La prueba de instalación ("Agregar a la pantalla de inicio") debe hacerse en un celular Android real con HTTPS (ver `frontend/README.md`, "HTTPS local").

---

## 4. Hallazgos ordenados por severidad

Escalas (plan §4): **I** = impacto en un reporte o una emergencia; **F** = frecuencia (cuántos flujos o usuarios lo encuentran); **R** = riesgo del dominio (riesgo no reportado o alerta perdida); **C** = confianza del evaluador en que es un problema real. *S* = I·0.4 + F·0.3 + R·0.2 + C·0.1.

| ID | Descripción | Pantalla | Heurística / principio | I | F | R | C | *S* | Evidencia | Propuesta | Estado |
| :--- | :--- | :--- | :--- | :-: | :-: | :-: | :-: | :-: | :--- | :--- | :--- |
| EVF-01 | Con **confirmación implícita** (verde, confianza ≥ 0.8) y el **TTS silenciado** (modo silencio o navegador sin voz), `speak()` resuelve al instante y el reporte se envía solo. P04 se ve apenas un instante y P05 no mostraba qué se envió: el operario con hipoacusia no puede comprobar qué entendió el sistema antes de que venza el "Deshacer (10 s)". | P04 → P05 | Nielsen 1 (visibilidad del estado); golfo de evaluación; §2.3 condición 1 (todo lo hablado también como texto); guía de voz §4 | 4 | 4 | 4 | 5 | **4.1** | `core/voice/SpeechOutput.ts:156-157` (resuelve de inmediato en silencio); `features/operario/reportFlow.ts:346` (envío implícito al terminar de hablar); `P05Sent.tsx` (antes solo mostraba el reconocimiento) | (a) **Hecho:** P05 muestra "Se envió: {tipo} en zona {n}, {lugar}. Severidad {baja/media/alta}." (b) **EVF.1:** con el TTS silenciado, dejar P04 visible un tiempo mínimo (p. ej., 4 s) antes del envío implícito, o pasar a confirmación explícita. | Corregido (a) · pendiente EVF.1 (b) |
| EVF-02 | Cuando el **triage detecta una emergencia** sin que se diga "emergencia" (confirmación `ninguna`), el flujo va a **P05** ("Alerta enviada" y botón "Ver la alerta"), no a **P06**. Las instrucciones de autoprotección y el estado de recepción quedan a un toque más, y "Listo" vuelve a P02 sin haberlos visto. El diagrama §10.2 dice `P03 → P06`. | P05 / P06 | Nielsen 1 y 4 (consistencia con el diagrama); Flujo 2; guía de voz §6 ("Primero ponte a salvo") | 4 | 2 | 5 | 4 | **3.6** | `useFlowRoute.ts:34` (`enviado → /operario/enviado`); `reportFlow.ts` `confirmReport({ emergencia: true })`; `P05Sent.tsx:141` ("Ver la alerta") | **EVF.2:** en P05, si `emergencia` es verdadero, redirigir a P06 (que ya adopta el reporte con `adoptEmergency`), o mapear la fase `enviado` con emergencia a la ruta de P06. | Pendiente EVF.2 |
| EVF-03 | Un **"no"** o **"cancelar"** aislado en P04 descarta el reporte al instante (`POST /cancel`, ANULADO), sin confirmar ni deshacer. Un falso positivo del ASR con ruido puede perder un riesgo ya descrito. La guía §8 dice "Ningún comando corto activa una acción irreversible". | P04, P04b, P08 | Nielsen 3 (control y libertad) y 5 (prevención de errores); guía de voz §8 | 3 | 3 | 4 | 3 | **3.2** | `P04Semaphore.tsx:173-176`; `reportFlow.ts:455` (`discardReport`); `P04bClarify.tsx` (`cancelar`); `P08Help.tsx` (`negar`/`cancelar` en reporte) | **EVF.3:** mostrar "Reporte descartado" con "Deshacer (10 s)" en P02, o pedir una confirmación breve ("¿Lo descarto?") solo por voz. Contrasta con HU-06 criterio 5: necesita decisión del equipo. | Pendiente EVF.3 |
| EVF-04 | La **corrección táctil** en P04 solo ofrece "Cambiar zona". Tipo, lugar y personas solo se corrigen por voz (el tipo, también eligiendo una tarjeta en P08, algo difícil de descubrir). Afecta al usuario sin voz o con ruido extremo (Flujo 4). | P04 | Nielsen 7 (flexibilidad) y 6 (reconocer antes que recordar); §2.3 condiciones secundarias (sin voz) | 3 | 3 | 3 | 4 | **3.1** | `P04Semaphore.tsx:328-335` (solo "Cambiar zona") | **EVF.4:** en el panel "Corregir", agregar "Cambiar tipo", que abra la cuadrícula de tarjetas de P08 con el reporte en curso (ya soportado por `chooseCard`). | Pendiente EVF.4 |
| EVF-05 | **Carga inicial lenta en celular de gama media:** FCP 4.4 s y LCP 4.7 s simulados, *bundle* único de 644 KB (operario, supervisor y HSE juntos) y sin compresión gzip/brotli en el servidor. | Todas (arranque) | RNF-13 (celular de gama media); Nielsen 1 | 2 | 5 | 2 | 4 | **3.1** | Lighthouse §3; `frontend/dist/assets/index-*.js` 644 KB | **EVF.5:** `@fastify/compress` en el backend y `React.lazy` por feature en `featureRoutes` (el operario no descarga H01). Medir de nuevo en un celular real. | Pendiente EVF.5 |
| EVF-06 | El contenedor de avisos del supervisor (`div` con `aria-label="Avisos"` sin rol) viola `aria-prohibited-attr`: algunos lectores de pantalla no anuncian el nombre de la región de avisos ámbar y verdes. | S01, S02, S03 (📱 y 💻) | WCAG 4.1.2 (nombre, rol, valor) | 2 | 4 | 3 | 5 | **3.1** | axe en las 5 vistas del supervisor; `S02AlertOverlay.tsx:222` | Agregar `role="region"`. | **Corregido** (trivial, una línea) |
| EVF-07 | En S03, **cambiar la severidad** solo se guarda junto con la siguiente acción (Recibido, Asignar o Cerrar). Si el supervisor cambia la severidad y sale del detalle, el cambio se pierde sin aviso. | S03 | Nielsen 1 y 5; RNF-11 (el supervisor valida la severidad) | 3 | 2 | 4 | 3 | **2.9** | `S03ReportDetail.tsx:383-388` ("Se guarda al tocar…") | Botón "Guardar severidad" propio, o avisar al salir con un cambio pendiente. | *Backlog* (EVF.6 propuesto) |
| EVF-08 | El botón *push-to-talk* tiene `aria-label` fijo "Mantén para hablar", pero su texto visible cambia a "Escuchando…" o "Procesando…". El nombre accesible no contiene la etiqueta visible (WCAG 2.5.3) y el control por voz del sistema operativo no lo encuentra por lo que se ve. | P02–P09 (botón compacto) | WCAG 2.5.3 (etiqueta en el nombre) | 2 | 3 | 1 | 4 | **2.3** | `components/TalkButton.tsx:37` | Quitar el `aria-label` y dejar el estado en `aria-pressed`/`aria-busy` (exige ajustar los tests que buscan el botón por nombre), o incluir el texto visible en el nombre. | *Backlog* |
| EVF-09 | Los avisos **ámbar y verdes** del supervisor desaparecen solos a los 12 s. Si el supervisor no mira el celular en ese momento, solo queda la tarjeta en la lista de S01 (con sonido suave). | S01 / S02 | Nielsen 1; atención dividida (§8.2) | 2 | 3 | 3 | 3 | **2.6** | `S02AlertOverlay.tsx:24` (`NOTICE_TIMEOUT_MS = 12000`) | Mantener un contador "N avisos nuevos sin ver" en la cabecera hasta abrir S01. | *Backlog* |
| EVF-10 | **Flujo 4:** al tocar una tarjeta de P08, el reporte usa la zona de la sala como valor por defecto y va directo a P04 (no pasa por P04b como dice §10.3). Si el riesgo es verde y la confianza es alta, se envía con confirmación implícita sin que el usuario haya elegido la zona. | P08 → P04 | Guía de voz §5 (*defaults* inteligentes) frente al Flujo 4 del informe | 2 | 2 | 2 | 3 | **2.1** | `P08Help.tsx` `startReport(card.seed)`; `reportFlow.ts` `zonaActual` | Decidir si se actualiza el Flujo 4 del informe o si las tarjetas fuerzan la confirmación explícita. | *Backlog* (decisión del equipo) |
| EVF-11 | Las tarjetas de P08 son Derrame, Fuego, Derrumbe, Eléctrico, Acto inseguro y Hablar. **No hay "Gas"**, un riesgo crítico en mina subterránea, y el tipo `gas` ya existe en el dominio. | P08 | Pertinencia al contexto (PACT, Context) | 2 | 2 | 3 | 2 | **2.2** | `content/microcopy/help.ts:55-72` | Validar con el experto HSE qué 5 tipos van en la cuadrícula. | *Backlog* (decisión del equipo) |
| EVF-12 | La ventana de "Deshacer (10 s)" es fija. Con guantes y en ruido puede quedar corta; la cuenta regresiva cambia cada segundo (WCAG 2.2.1, tiempo ajustable). Lo mitiga que "cancelar" por voz también deshace. | P05 | Nielsen 3; WCAG 2.2.1 | 2 | 2 | 2 | 2 | **2.0** | `P05Sent.tsx` (`secondsLeft`), HU-08 | Medirlo en la prueba sumativa (T2) antes de cambiarlo. | *Backlog* |

**Resumen por rango:** *S* ≥ 4: **1** (EVF-01, corregido en lo trivial). 3 ≤ *S* < 4: **5** (EVF-02 a EVF-06; EVF-06 ya corregido). *S* < 3: **6** (EVF-07 a EVF-12).

**Correcciones hechas en esta rama (triviales y de bajo riesgo):**
- `frontend/src/features/operario/P05Sent.tsx` y `report.css`: texto "Se envió: … Severidad …" en P05 (EVF-01 a). No cambia el flujo ni la lógica.
- `frontend/src/features/supervisor/S02AlertOverlay.tsx`: `role="region"` en el contenedor de avisos (EVF-06).

**Nodos de corrección propuestos (no implementados):** EVF.1 (tiempo mínimo de P04 con TTS silenciado), EVF.2 (emergencia del triage → P06), EVF.3 (descartar con deshacer), EVF.4 (corregir el tipo por toque), EVF.5 (compresión y *code splitting*), EVF.6 (guardar la severidad en S03). Ninguno tiene *S* ≥ 4 después de la corrección de EVF-01 (a), salvo que el equipo suba EVF-02 (ver §9).

---

## 5. Recorrido cognitivo de los Flujos 1–4

Para cada paso: ¿el usuario intentará la acción correcta?, ¿ve que la acción está disponible (**golfo de ejecución**)?, ¿entiende la respuesta y su progreso (**golfo de evaluación**)?, ¿puede equivocarse?

### Flujo 1 – Reporte normal con corrección

| Paso | Qué hace el usuario | Qué ve, oye o siente | Ejecución | Evaluación | ¿Puede equivocarse? |
| :---: | :--- | :--- | :---: | :---: | :--- |
| 1 | Abre la app | Saludo "Hola Juan, turno día, zona 3." como texto y voz; zona, turno y red en la cabecera | ✅ | ✅ | — |
| 2 | Mantiene el botón (≥ 50 % de la pantalla) | Bip, vibración corta, borde pulsante, "Escuchando…", indicador de micrófono activo | ✅ Etiqueta "Mantén para hablar" + pista | ✅ Multimodal | Si suelta antes de 1 s, se avisa sin crear el reporte (HU-02 c. 4) ✅ |
| 3–4 | Habla y suelta | Transcripción en vivo, *backchannel* local ≤ 700 ms, "Procesando…" y aviso sobrio a los 5 s | ✅ | ✅ | — |
| 5 | Ve el semáforo | Pantalla ámbar, triángulo "!", "PRECAUCIÓN", resumen, protocolo citado (≤ 3 pasos), "Sugerido por IA", frase hablada también como texto | ✅ Enviar / Corregir / Cancelar | ✅ | Un "no" aislado descarta el reporte (EVF-03) ⚠️ |
| 6 | "Corregir, la zona es 3" | Solo cambia la zona, resaltada con "· corregido", y "Listo, zona 3. ¿Lo envío?" | ✅ Por voz; por toque solo la zona (EVF-04) ⚠️ | ✅ | Zona inexistente → P04b con opciones cerradas ✅ |
| 7 | "Sí" | Check animado, doble vibración, reconocimiento, "Deshacer (10 s)" y ahora "Se envió: …" | ✅ "Sí" con baja confianza del ASR pide repetir ✅ | ✅ (con EVF-01 a) | — |
| 8–9 | (Supervisor) Recibe el aviso ámbar y toca "Ver" → S03 → Recibido → Asignar | Aviso superior con forma + texto + sonido suave; acciones con confirmación en pantalla | ✅ | ✅ | El aviso desaparece a los 12 s (EVF-09); el cambio de severidad puede perderse (EVF-07) ⚠️ |
| 10 | (Operario) Recibe el acuse | Vibración y "Rosa recibió tu reporte…" como voz y texto en P02/P07 | — | ✅ | — |
| 11 | (Supervisor) Cierra y reconoce | Estado Cerrado; el operario ve la insignia | ✅ | ✅ | — |

### Flujo 2 – Emergencia

| Paso | Qué hace el usuario | Qué ve, oye o siente | Ejecución | Evaluación | ¿Puede equivocarse? |
| :---: | :--- | :--- | :---: | :---: | :--- |
| 1a | Mantiene "EMERGENCIA" 2 s | Anillo de progreso; si suelta antes: "No se envió. Mantén 2 segundos…" | ✅ La pista está en el nombre accesible | ✅ | Activación accidental evitada por los 2 s ✅ |
| 1b | Dice "emergencia…" | Reglas en el cliente, sin LLM, directo a P06 | ✅ | ✅ | — |
| 1c | Describe el riesgo sin decir "emergencia" y el triage la detecta | Va a **P05** "Alerta enviada" con "Ver la alerta" | ⚠️ Un toque más | ⚠️ No ve las instrucciones ni el acuse (EVF-02) | Puede tocar "Listo" y volver a P02 |
| 2 | — | P06: octágono ✕, "AYUDA EN CAMINO", "Primero ponte a salvo", pasos, vibración larga, "Esperando que la reciban…" | ✅ | ✅ | "cancelar" o "no" no anulan la alerta (guía §8) ✅ |
| 3 | (Supervisor/brigada) *Overlay* rojo bloqueante, alarma cada 5 s | Solo se cierra con "Recibido"; foco atrapado en desktop | ✅ | ✅ | — |
| 4 | — | "Rosa y la brigada recibieron la alerta." con ✓, voz y texto; "Fue falsa alarma" pide confirmación | ✅ | ✅ | — |

### Flujo 3 – Sin conexión

| Paso | Acción | Respuesta | Ejecución | Evaluación | Observación |
| :---: | :--- | :--- | :---: | :---: | :--- |
| 1 | Reporta sin señal | El clasificador por reglas clasifica y el reporte entra a la cola en IndexedDB | ✅ | ✅ | — |
| 2 | Ve el semáforo | "Pendiente de envío ⏳" en lugar de "Sugerido por IA", botones Listo/Cancelar, "Sin señal. Lo guardé…" como voz y texto; contador de pendientes en la cabecera | ✅ | ✅ | Emergencia sin red: "Busca a tu supervisor o usa la radio" y reintento automático ✅ |
| 3 | Recupera la señal | Sincronización, vibración y "Tu reporte ya fue enviado." | — | ✅ | — |

### Flujo 4 – Ayuda y tarjetas (sin voz o con ruido extremo)

| Paso | Acción | Respuesta | Ejecución | Evaluación | Observación |
| :---: | :--- | :--- | :---: | :---: | :--- |
| 1 | Toca "? Ayuda" o dice "ayuda" | P08: aviso de IA, 3 ejemplos según la pantalla de origen y 6 tarjetas grandes con ícono + texto | ✅ | ✅ | Con 2 fallos seguidos, P08 se abre sola; si vuelve a fallar ofrece avisar al supervisor ✅ |
| 2 | Toca "Derrumbe" | Empieza el reporte con la zona de la sala por defecto; normalmente **no** pasa por P04b | ✅ | ⚠️ | Difiere del informe (EVF-10). No hay tarjeta "Gas" (EVF-11) |
| 3 | Confirma | P04 en rojo, "Enviar" con un toque | ✅ | ✅ | Para corregir algo que no sea la zona necesita la voz (EVF-04) ⚠️ |

---

## 6. Cumplimiento de las 4 condiciones de accesibilidad (informe §2.3)

| Condición | Decisión de diseño | Evidencia en el código | Estado |
| :--- | :--- | :--- | :--- |
| **1. Hipoacusia / TTS silenciado** | Todo lo hablado también como texto; vibración corta, doble y larga; volumen y velocidad 0.8×–1.3× | La frase del asistente es visible en P02, P04, P04b, P05, P06, P07 y P08 (`useSpokenText`, `data-testid="assistant-text"`); `core/feedback/vibration.ts` (corta = escuchando, doble = enviado, larga = emergencia); velocidad en P09 (`ttsRate`); modo silencio en P09; bips con modo silencio y vibración siempre | ✅ con EVF-01 (a) corregido; EVF.1 pendiente para el envío implícito en silencio |
| **2. Guantes / destreza reducida** | Objetivos ≥ 20 mm con 8 mm de separación, botón de hablar ≥ 50 %, sin gestos finos, emergencia de 2 s, botón físico de volumen | `tokens.css` (`--touch-min: 76px`, `--touch-gap: 32px`); `TalkButton` `minHeight: 50vh`; tarjetas de P08 y teclado de P01 ≥ `--touch-min`; casillas de P00 de 44 px dentro de una fila de 76 px que se puede tocar entera; `EmergencyHoldButton` (2 s con captura del puntero); `usePushToTalk` (tecla de volumen) | ✅ Falta medirlo con guantes en un celular real; "Deshacer (10 s)" podría quedar corto (EVF-12) |
| **3. Baja visión** | Texto de estado ≥ 32 pt, contraste ≥ 7:1, 3 temas, semáforo a pantalla completa | `--font-size-status: 2.75rem` (44 px ≈ 33 pt); `themes.test.tsx` (≥ 7:1 en oscuro, claro y sol); `StatusShape size="full"` en P04 y P06; Lighthouse: accesibilidad 100 en P00; `meta viewport` sin bloqueo de zoom | ✅ Falta probar el tema "sol" al aire libre |
| **4. Daltonismo** | Forma + texto + vibración en cada estado | `StatusShape` (círculo ✓, triángulo !, octágono ✕ con texto y `aria-label`) en P04, P06, S01 (`AlertCard`) y S02; `SeverityMark` en H01; insignias de estado con ícono + texto en P07 (`STATE_BADGES`); botones de severidad de S03 con texto | ✅ Falta pasar las capturas por un simulador de deuteranopía y protanopía |

### *Checks* de la experiencia con IA (plan §5)

| *Check* | Evidencia | Estado |
| :--- | :--- | :--- |
| Nota que hay una IA | P00: "asistente de inteligencia artificial (IA). Sugiere; tú y tu supervisor deciden."; P04 y S03: "Sugerido por IA"; P08: aviso de IA y la ayuda lo lee en voz alta | ✅ |
| Entiende la ambigüedad | P04b: "¿En qué zona?" con la zona actual propuesta y ≤ 3 opciones grandes; "No encontré la zona 9." | ✅ para la zona. Las aclaraciones de tipo ("¿aceite o agua?") son solo por voz |
| Reconoce el éxito parcial | "Clasificación provisional" (P04 y S03) y "Pendiente de envío ⏳" (P04 y cabecera) | ✅ |
| Puede deshacer lo que hizo la IA | "Deshacer (10 s)" y "cancelar" por voz en P05; corrección por campo; "Fue falsa alarma" con confirmación en P06; el supervisor corrige la severidad en S03 | ✅ con EVF-04 y EVF-07 pendientes |
| Tiene control | P09: modo silencio, *opt-out* de emociones, borrado del vocabulario aprendido; P00: consentimiento granular (por defecto, ninguno) | ✅ |

---

## 7. Limitaciones

- **Sin usuarios reales.** Esta es la parte experta y automática (plan §1). Los hallazgos son hipótesis hasta la evaluación sumativa (EV1–EV5) con 5–8 participantes, guantes y ruido de 85 dB.
- **Sin celular físico.** Los tamaños se verificaron en CSS y en tests, no midiendo con guantes. No se probaron la vibración, el botón físico de volumen, el TTS en español de Android ni el sol directo.
- **jsdom** no calcula diseño ni colores: no evalúa contraste, tamaño de los objetivos, superposiciones ni orden visual (§2).
- **Lighthouse** solo auditó P00 (sin sesión) y con red simulada (§3).
- **Revisión sobre el código, no sobre capturas.** El plan §4 menciona un modelo con visión sobre capturas de cada pantalla; aquí se recorrió el código y los tests. Las capturas para la PC3 pueden confirmar los hallazgos visuales.
- **Un solo evaluador (IA).** La Lección 13 recomienda 3–5 evaluadores; el equipo debe hacer la revisión humana (§9).

---

## 8. Cómo repetir esta evaluación

```bash
npm install
npx vitest run frontend/src/__a11y__/axe.test.tsx          # axe en las 17 vistas
npm test && npm run lint && npm run format:check && npm run build
```

Si un cambio introduce una violación aceptada como pendiente, agrégala a `KNOWN` en el test con el ID del nodo EVF.n que la corregirá.

---

## 9. Para revisión del equipo

Lección 13: la IA pre-filtra y **el experto humano descarta falsos positivos y agrega el contexto** (ruido, guantes, cultura de seguridad). Cada persona del equipo debe marcar en cada fila: **confirmar**, **descartar** o **ajustar *S***.

| Hallazgo | Pregunta para el equipo | *S* propuesto |
| :--- | :--- | :-: |
| EVF-01 | ¿Basta con el texto en P05 o se implementa EVF.1 (P04 visible ≥ 4 s, o confirmación explícita, cuando el TTS está silenciado)? ¿F = 4 es realista, es decir, cuántos operarios usarán el modo silencio? | 4.1 |
| EVF-02 | ¿Una emergencia detectada por la IA debe ir directo a P06, como en el diagrama §10.2? Si el equipo considera R = 5 e I = 5, *S* sube a 4.0 y entraría antes de la PC3. | 3.6 |
| EVF-03 | HU-06 c. 5 pide que "cancelar" o "no" descarten el reporte. ¿Se mantiene, o se agrega deshacer para respetar la guía §8? ¿Qué tan frecuente es un "no" falso del ASR con ruido? | 3.2 |
| EVF-04 | ¿Corregir el tipo por toque está dentro del alcance de la PC3 o se deja para la iteración? | 3.1 |
| EVF-05 | ¿Medir en el celular de gama media del equipo antes de priorizar? La red simulada de Lighthouse es pesimista. | 3.1 |
| EVF-07 | ¿Es realista que el supervisor cambie la severidad y salga sin actuar? | 2.9 |
| EVF-09 | ¿12 s es suficiente para un aviso ámbar en obra? ¿Se prefiere un contador persistente? | 2.6 |
| EVF-10 | ¿Se actualiza el Flujo 4 del informe (§10.3) a "usa la zona actual por defecto", o las tarjetas deben pasar por P04b? | 2.1 |
| EVF-11 | ¿Qué 5 tipos de riesgo van en las tarjetas según el ingeniero HSE? ¿Falta "Gas"? | 2.2 |
| EVF-12 | ¿Alcanzan 10 s para deshacer con guantes? Se propone medirlo en la tarea T2 de la prueba sumativa. | 2.0 |
| General | ¿Falta algún problema que solo se nota con el celular en la mano (brillo, ruido, guantes reales, casco)? Agréguenlo con su *S*. | — |

---

## Seguimiento de las correcciones (30/11/2026)

El equipo indicó continuar con las recomendaciones del orquestador sin ajustar las severidades. Se implementaron todas las correcciones propuestas antes de la PC3:

| Corrección | Hallazgo | Estado | Resultado |
| :--- | :--- | :---: | :--- |
| EVF.1 | EVF-01 (S 4.1) | ✅ | P04 queda visible ≥ 3 s, con cuenta regresiva, antes del envío implícito; se puede corregir o cancelar. |
| EVF.2 | EVF-02 (S 3.6) | ✅ | La emergencia detectada por el triage va directo a P06 (instrucciones, acuse y "Fue falsa alarma"). |
| EVF.3 | EVF-03 (S 3.2) | ✅ | "No" o "cancelar" descartan con deshacer de 10 s; la anulación en el servidor se hace al vencer el plazo. Respeta HU-06.5 y la guía de voz §8. |
| EVF.4 | EVF-04 (S 3.1) | ✅ | En P04 se corrigen por toque el tipo (tarjetas de P08), la zona y el lugar. |
| EVF.5 | EVF-05 (S 3.1) | ✅ | Compresión br/gzip y *code splitting*: chunk de entrada −73 %. Lighthouse móvil: rendimiento 72 → 97, FCP 4,4 s → 2,1 s, LCP 4,7 s → 2,3 s. Offline intacto. |
| EVF.6 | Severidad pendiente en S03 | ✅ | `PATCH /api/reports/:id/severity`: la severidad se guarda al tocar, se conserva la de la IA y se avisa a la sala, al autor y a la brigada. |

**Pendientes para la evaluación sumativa (Fase 4):** Lighthouse de las pantallas con sesión, instalación y prueba en un celular real, y pruebas con usuarios (EV3).
