# Capturas de pantalla (nodo PQ1)

`npm run capturas` regenera las capturas de la PC3 en `documentation/entregables/capturas/` con datos simulados del seed (nombres ficticios).

```bash
npm run capturas                                   # compila, levanta el servidor y captura todo
npm run capturas -- --sin-build                    # reutiliza la compilación actual
npm run capturas -- --sin-build --solo P02,P04b    # solo algunas capturas
```

Requisitos: PostgreSQL instalado (`initdb` y `pg_ctl`) y Chromium del sistema en `/usr/bin/chromium` (o `CHROMIUM_PATH`). No se descarga ningún navegador: se usa `puppeteer-core`.

## Qué hace `capturar.mjs`

1. Levanta un PostgreSQL desechable en una carpeta temporal y un puerto libre (`scripts/pg/cluster.mjs`), aplica las migraciones (`prisma migrate deploy`) y corre el seed completo con `SEED_DEMO=1`. No usa la base local de desarrollo ni la `DATABASE_URL` del `.env`.
2. Compila (`npm run build`, salvo `--sin-build`) y levanta `backend/dist/server.js` con `LLM_PROVIDER=mock` en un puerto libre de `127.0.0.1`. Las variables que fija el script tienen prioridad sobre las del `.env` del usuario.
3. Inicia sesión por API (`POST /api/auth/pin`) con OP001, OP002, SUP001 y HSE001 y escribe la sesión en `localStorage` con la clave del _store_ (`safemine.session`, formato de `zustand/persist`). Cada captura usa un contexto de navegador aislado.
4. Al terminar (también si falla) cierra el navegador, detiene el servidor **por su PID** (`SIGTERM`, y `SIGKILL` si no cierra en 5 s) y apaga y borra el PostgreSQL desechable y la carpeta temporal. Nunca usa `pkill`.
5. Si una pantalla no llega a su estado, no se inventa: queda listada como **pendiente de captura manual** y el comando termina con código 1.

Tamaños: celular 360 × 780 con `deviceScaleFactor: 2` (PNG de 720 × 1560); desktop 1440 × 900. Tema oscuro por defecto y `prefers-reduced-motion: reduce` para que no queden animaciones a medias.

## Cómo se simula la voz (`voz-simulada.js`)

Chromium _headless_ no tiene micrófono ni motor de voz. El script inyecta, antes que la app (`evaluateOnNewDocument`), tres dobles del navegador. **El código de la aplicación no se modifica.**

- **`SpeechRecognition` falso:** `window.__capturas.decir(texto)` fija la frase. Al tocar el botón "Toca para hablar" (puntero real de Puppeteer), la app arranca el reconocimiento como con el motor real y recibe la frase palabra por palabra como resultados **parciales** (cada 150 ms). Al tocar de nuevo, recibe la frase completa como resultado **final**.
- **`getUserMedia`** devuelve un `MediaStream` vacío.
- **`speechSynthesis` falso y mudo:** cada frase termina a los 300 ms. Con `__capturas.retenerVoz(true)` las frases no terminan, como si el asistente siguiera hablando. Así P04 verde se fotografía antes del envío implícito.

Todo lo demás es el flujo real: `CommandParser`, `POST /api/reports/draft` con el triage del proveedor mock, protocolo, semáforo, envío y tiempo real.

## Cómo se llega a cada estado

| Captura                       | Usuario | Cómo se llega                                                                                                           |
| :---------------------------- | :------ | :---------------------------------------------------------------------------------------------------------------------- |
| `P00.png`                     | —       | `localStorage` vacío, `/bienvenida`                                                                                     |
| `P01.png`                     | —       | P00 ya aceptado, sin sesión, `/ingreso`                                                                                 |
| `P02.png`                     | OP001   | `/operario`                                                                                                             |
| `P03.png`                     | OP001   | Botón presionado: transcripción parcial de "hay un cable pelado junto al tablero en la zona 1"                          |
| `P04-verde.png`               | OP001   | Dicta "el piso está resbaloso en la zona 1…" (condición insegura → verde), TTS retenido                                 |
| `P04-ambar.png`               | OP001   | Dicta "hay un cable pelado junto al tablero en la zona 1" (eléctrico → ámbar)                                           |
| `P04-rojo.png`                | OP001   | Dicta "hay olor a gas en la zona 1…" (gas → rojo)                                                                       |
| `P04b.png`                    | OP001   | Dicta "se ve un cable pelado colgando del techo" (sin zona → aclaración)                                                |
| `P05.png`                     | OP001   | Dicta un derrame en la zona 1 y toca "Enviar" (aparecen la racha y las insignias reales)                                |
| `P06.png`                     | OP001   | Dice "emergencia" (comando local, sin confirmación)                                                                     |
| `P07.png`                     | OP002   | `/operario/reportes` (reportes del seed)                                                                                |
| `P08.png`                     | OP001   | `/operario/ayuda`                                                                                                       |
| `P09.png`                     | OP002   | `/perfil`                                                                                                               |
| `temas-oscuro/claro/sol.png`  | OP001   | P02 con el tema del perfil cambiado en la sesión guardada                                                               |
| `S01-movil.png`               | SUP001  | `/supervisor` en 360 px (antes de los flujos del operario, para que no se abra S02)                                     |
| `S03.png`, `S03-completo.png` | SUP001  | `/supervisor/reporte/:id`, el primer reporte rojo no anulado de su sala (`GET /api/rooms/:id/reports`)                  |
| `S01-desktop.png`             | SUP001  | El mismo reporte en 1440 px: S01 completo con el panel de detalle                                                       |
| `H01.png`, `H01-completo.png` | HSE001  | `/hse` en 1440 px; la versión completa incluye la calidad de la conversación por etapa (HU-26)                          |
| `S02.png`                     | SUP001  | Con `/supervisor` abierto, OP001 envía por API (`draft` + `confirm`) "hay humo saliendo del tablero…" (rojo): _overlay_ |

Las capturas `-completo` son de página entera (`fullPage`).
