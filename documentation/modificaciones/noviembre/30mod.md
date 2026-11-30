# Modificaciones – 30/11/2026

## Prompt 1 – Ola de correcciones EVF.n
- El usuario pidió continuar sin ajustar las severidades de la evaluación formativa: se aplican las recomendaciones del orquestador (EVF.1–EVF.6 antes de G3). EVF.3 se resuelve sin contradecir HU-06.5: "cancelar" descarta con deshacer de 10 s.
- El usuario hizo commit de sus ajustes visuales del frontend (`62a4863`) antes de lanzar la ola.
- Lanzados 3 agentes en paralelo: EVF.1–4 (flujo del operario), EVF.5 (rendimiento) y EVF.6 (severidad del supervisor).
- **EVF.6 ✅:** `PATCH /api/reports/:id/severity` (supervisor y HSE) guarda `severidadFinal` al instante, conserva `severidadIA`, registra el evento y avisa a la sala, al autor y a la brigada (si sube o baja de rojo). S03 en celular y escritorio guarda al tocar; la "severidad pendiente" queda solo como respaldo sin red. Total en `main`: 673 tests.
- **EVF.1–4 ✅ (flujo del operario):** P04 visible ≥ 3 s antes del envío implícito, con cuenta regresiva; la emergencia del triage va directo a P06; "cancelar" descarta con deshacer de 10 s (la anulación en el servidor se hace al vencer el plazo); corrección por toque del tipo (tarjetas de P08) y del lugar. Total en `main`: 684 tests.
- **EVF.5 ✅ (rendimiento):** `@fastify/compress` (br y gzip, sin afectar Socket.IO), librerías en *chunks* propios y carga diferida de H01 y de la vista desktop. Chunk de entrada del operario −73 %; Lighthouse móvil 72 → 97. Total en `main`: 688 tests.
- `evaluacion/evaluacion-formativa.md`: sección de seguimiento con EVF.1–EVF.6 corregidos.
- **EVF 🟢 y G3 🟢 (80 % para la PC3).** Siguiente: PQ1 (capturas y enlaces al código).

## Prompt 2 – PQ1: capturas de pantalla y enlaces al código
- Nuevo `npm run capturas` (`scripts/capturas/`, con `puppeteer-core` y Chromium del sistema): base SQLite temporal con migraciones y seed, servidor con `LLM_PROVIDER=mock` en un puerto libre, sesión por API en `localStorage`, voz simulada (`SpeechRecognition` y `speechSynthesis` falsos, sin tocar la app) y cierre del servidor por su PID.
- 23 capturas en `entregables/capturas/`: las 14 pantallas del celular (P04 en verde, ámbar y rojo), los 3 temas, S01 completo y H01 en desktop, y versiones de página completa de S03 y H01.
- `informe-avance-pc3.md`: columnas *Código* y *Captura* de §3, *Programada* y *Captura* de §6, y nota sobre los enlaces (funcionan tras el *push*). Pendientes de captura manual: HU-10 (offline), HU-12 (emoción) y HU-21 (`.env` + `/api/health`).
- README raíz y `eslint.config.js` (globals de `scripts/`) actualizados.
- **PQ1 🟢:** 23 capturas reproducibles y enlaces al código en el informe PC3. Margen de espera agregado al primer test de H01 (inestable bajo carga).
- Revisión visual del orquestador: el resumen del turno en S01 desktop se desborda y el aviso de insignia en P05 tapa la cabecera y duplica la insignia. Se lanza una corrección visual (IT0) antes de PQ2.
- **IT0 ✅:** S01 desktop (resumen del turno en una columna, selector de severidad completo, título y estado en línea) y P05 (sin aviso duplicado de insignia; el aviso va abajo, en la zona segura). Capturas regeneradas y revisadas. Total en `main`: 691 tests.
- Lanzado **PQ2** (completar el informe PC3 y el estado de la matriz).

## Prompt 3 – PQ2: informe de la PC3 y estado de la matriz
- `informe-avance-pc3.md` completado con datos verificados en el código, los tests y las ejecuciones del día: §2 alcance real (15/16 pantallas = 93.8 %; 23/23 HU Must + Should con código, 20 con todos sus criterios probados = 87 %), §3 columna *Estado* con test por criterio (fila nueva de HU-19; parciales HU-01, HU-11 y HU-12) y cómo se muestran en el video las 3 capturas manuales, §4 conteo de la matriz, §5 evidencia por capacidad obligatoria, §7 números reales de `build`, `test` (691 de 693 en verde, 2 omitidos de Ollama), `lint` y `format:check`, §8 teoría implementada, §9 demos ajustadas, §10 entregables hechos y la sección "Para revisión del equipo".
- `informe-avance-pc2.md` §6: columna *Estado* de los 48 requerimientos (33 Verificado, 9 Implementado, 6 Pendiente) y nota con los criterios usados.
- `roadmap.md`: casillas de PC3.1 y PC3.2 hechas y alcance alcanzado. `README.md`: estado del proyecto, `seed`, `simulate` y HTTPS al día.
- PQ2 queda a la espera de la revisión del equipo (nodo 🤝).
- **PQ2 🟡 integrado:** informe PC3 completo y matriz actualizada; queda pendiente la revisión del equipo. 691 tests en verde. **Pausa:** lo que sigue depende del equipo (revisión, video, `mi-aporte`, zip) y de la decisión de hacer *push*.

## Prompt – Documentos de exposición ABET (`abet/`)
- Se rellenaron copias de las dos plantillas (los originales no se tocaron): `abet/resumen-safemine.tex` (resumen extendido en español e inglés, a dos columnas, con figura) y `abet/poster-safemine.tex` (póster A4 UNI/ABET, se compila con XeLaTeX).
- Imágenes: 7 capturas reales copiadas de `documentation/entregables/capturas/` a `abet/img/`; no hizo falta Claude in Chrome.
- Todas las cifras salen del informe PC3 y de la evaluación formativa. Pendiente del equipo: nombres y correos, escudo UNI y logo ABET (`abet/img/escudo-uni.png`, `abet/img/logo-abet.png`) y compilar para revisar (no hay LaTeX instalado en la máquina).
