# SafeMine Hands-Free – Pruebas técnicas (nodo EV1)

Resultado del nodo **EV1** del [grafo de tareas](../grafo.md) §3.6: medición de los RNF técnicos frente a sus umbrales ([informe PC2](../entregables/informe-avance-pc2.md) §4.3 y §8.1), según el [plan de evaluación](plan-evaluacion.md). Sigue a la [evaluación formativa](evaluacion-formativa.md). No se corrigió la aplicación: eso corresponde a IT1.

> Fecha de las mediciones: 2026-12-07. Base: commit "docs: PostgreSQL local, G2 en verde y arranque de E1". Las severidades son una **propuesta** que el equipo debe confirmar (Lección 13).

---

## 1. Resumen

| RNF | Umbral | Resultado | Veredicto |
| :--- | :--- | :--- | :--- |
| RNF-05 retroalimentación local | ≤ 300 ms | p90 7 ms (toque → "Escuchando") | **Cumple** en laboratorio |
| RNF-05 primera respuesta audible | ≤ 700 ms | La app pide la voz a los 1,4 ms (p90). El motor de voz real **no se midió** | **No medido** en celular |
| RNF-05 severidad en pantalla, sin modelo | ≤ 4 s (p90) | p90 61 ms en el navegador; `draft` p90 10 ms | **Cumple** (coste propio de la app) |
| RNF-05 severidad con Ollama `qwen2.5:3b` en CPU | ≤ 4 s (p90) | `draft` p50 14,7 s, p90 15,5 s | **No cumple** (desviación conocida, peor de lo documentado) |
| RNF-05 severidad con Anthropic | ≤ 4 s (p90) | Las pruebas son solo locales | **No medido** |
| RNF-05 alerta al supervisor | ≤ 2 s | p90 7 ms con 1 operario; 175 ms con carga | **Cumple** (red local) |
| RNF-15 carga | ≥ 50 usuarios en ≥ 5 salas sin degradar RNF-05 | 50 clientes en 6 salas, 210 reportes, 0 errores, 0 alertas perdidas o fuera de sala | **Cumple** con `mock`; con Ollama, no |
| RNF-13 portabilidad | Instalable; 360–430 px y ≥ 1280 px | Sin errores de instalación en Chromium; sin desborde en 20 combinaciones | **Cumple** en Chromium; Edge, Safari y celular real **no medidos** |
| RNF-06 sin conexión (reportes) | Abre offline, encola y llega ≤ 10 s al reconectar (HU-10) | 12 de 12 escenarios; máximo 7,6 s | **Cumple** con corte limpio |
| RNF-06 sin conexión (emergencia y señal débil) | Ningún reporte se pierde | La emergencia sin señal se pierde; con peticiones colgadas no se encola | **No cumple** (EV1-01, EV1-02) |
| RNF-04 WER con ruido de 85 dB | ≤ 15 % | Requiere voz real | **No medido** (protocolo en §7) |
| RNF-20 equidad del ASR | Brecha ≤ 5 p. p. | Requiere hablantes reales | **No medido** (protocolo en §8) |

---

## 2. Método y equipo

| Elemento | Valor |
| :--- | :--- |
| Equipo | Portátil con Intel Core Ultra 7 155U (14 hilos), 15 GiB de RAM, sin GPU dedicada, conectado a la corriente, gobernador `powersave` |
| Sistema | Linux 7.2.14 (Arch), Node 22.22.0, PostgreSQL 18.6, Chromium 156, Ollama 0.40.18 |
| Servidor | *Build* de producción (`node backend/dist/server.js`, lo mismo que `npm start`), `NODE_ENV=production` |
| Base de datos | PostgreSQL **desechable** por prueba, con `fsync` activado y en disco; migraciones + seed completo. Se borra al terminar |
| Red | Todo en `127.0.0.1`: **no** incluye latencia ni pérdidas de una red móvil |
| Voz | En el navegador, `scripts/capturas/voz-simulada.js` (el texto llega como si lo reconociera el ASR) |
| Percentiles | Rango más cercano, sin interpolar |

Nunca se usó Render, Vercel, Supabase ni la base local de desarrollo. Los datos crudos de cada corrida están en [`scripts/evaluacion/resultados/`](../../scripts/evaluacion/resultados/), con la carga del sistema al inicio y al final.

```bash
npm install                 # una vez; requiere PostgreSQL y Chromium del sistema
npm run eval:latencia       # RNF-05 en el servidor (mock)
npm run eval:interfaz       # RNF-05 en el navegador (mock)
npm run eval:ollama         # RNF-05 con el modelo local (Ollama encendido; unos 5 min)
npm run eval:carga          # RNF-15
npm run eval:lighthouse     # RNF-13 (usa npx lighthouse@12.8.2; unos 6 min)
npm run eval:offline        # RNF-06 (unos 10 min, casi todo esperas)
npm run eval:wer -- <csv>   # RNF-04 y RNF-20
```

Salvo `eval:wer`, cada comando compila antes; con `-- --sin-build` usa el *build* existente. Si Chromium no está en `/usr/bin/chromium`, defina `CHROMIUM_PATH`.

---

## 3. RNF-05 – Latencia

La matriz del informe prevé medir con la telemetría por etapa; aquí se midió **desde fuera** (cliente HTTP, Socket.IO y navegador), que incluye además el transporte local.

### 3.1 Coste propio de la app (`LLM_PROVIDER=mock`)

`npm run eval:latencia`: un operario y un supervisor, peticiones en serie, 10 de calentamiento descartadas.

| Tramo | n | p50 | p90 | máx. |
| :--- | :-: | :-: | :-: | :-: |
| `POST /api/reports/draft` | 200 | 7,7 ms | 10,4 ms | 13,2 ms |
| `POST …/confirm` (respuesta HTTP) | 200 | 9,3 ms | 12,2 ms | 17,4 ms |
| `confirm` → `report:new` en el supervisor | 200 | 4,4 ms | 6,5 ms | 11,6 ms |
| `POST /reports/emergency` → `alert:emergency` | 50 | 4,0 ms | 6,5 ms | 8,1 ms |

`npm run eval:interfaz` (Chromium *headless*, vista de 360 px, 30 repeticiones, tiempos desde el `pointerdown`):

| Tramo | p50 | p90 | máx. |
| :--- | :-: | :-: | :-: |
| Toque → pantalla "Escuchando" | 5,0 ms | 7,0 ms | 44,7 ms |
| Toque final → llamada a `speechSynthesis.speak` (*backchannel*) | 1,2 ms | 1,4 ms | 1,5 ms |
| Toque final → semáforo P04 | 37 ms | 61 ms | 107 ms |

No incluye lo que tarda el reconocedor real en entregar el texto final ni el motor de voz en empezar a sonar. Un celular de gama media será más lento que este portátil.

### 3.2 Con el modelo local (Ollama `qwen2.5:3b`, CPU)

`npm run eval:ollama`: 15 borradores en serie con `LLM_TIMEOUT_MS=30000`. Un intermediario cronometra cada llamada al modelo para calcular qué habría pasado con otro límite. Se hicieron dos corridas.

| Medida | Corrida 1 | Corrida 2 (modelo ya cargado) |
| :--- | :-: | :-: |
| Primera llamada (no cuenta) | 30,5 s (agotó el límite; modelo sin cargar) | 12,3 s |
| `draft` p50 | 15,6 s | 14,7 s |
| `draft` p90 | 30,1 s | 15,5 s |
| Mínimo – máximo | 14,0 – 30,1 s | 13,7 – 15,8 s |
| Cayó a reglas con el límite de 30 s | 3 de 15 | 0 de 15 |
| Habría caído a reglas con **8 s** (valor por defecto) | 15 de 15 (**100 %**) | 15 de 15 (**100 %**) |
| Habría caído a reglas con **15 s** (demo) | 9 de 15 (**60 %**) | 4 de 15 (**27 %**) |
| Reintentos por JSON fuera del esquema | 0 | 0 |

- La corrida 2 es la representativa: dispersión de solo 2 s. En la corrida 1 las primeras 7 muestras tardaron entre 20 y 30 s y las 8 restantes entre 14 y 16 s; **no se determinó la causa**.
- El informe documenta "~7–15 s". En este equipo ninguna muestra bajó de 13,7 s.
- **Ráfaga de 5 reportes simultáneos** (igual en ambas corridas): uno respondió en 14 s, otro en 29 s y tres agotaron los 30 s. Ollama los atiende en cola.

---

## 4. RNF-15 – Carga

`npm run eval:carga`. Reparto: 6 salas, cada una con 1 supervisor y 7 clientes de operario, más 2 de la brigada. En cada una de las 5 rondas, los 42 clientes de operario envían `draft` + `confirm` a la vez.

| Medida | Resultado |
| :--- | :--- |
| Clientes conectados / salas | 50 / 6 (conexión de todos en 125 ms) |
| Reportes enviados / errores / desconexiones | 210 / 0 / 0 (42 rojos) |
| Entregas esperadas / faltantes / fuera de su sala | 1764 / **0** / **0** |
| `draft` p50 / p90 / máx. | 139 / 317 / 430 ms |
| `confirm` → supervisor p50 / p90 / máx. | 125 / 175 / 185 ms |
| Ritmo sostenido | 105 reportes por segundo |

Límites de la prueba: son 50 conexiones de **16 usuarios distintos** (el seed trae 19; hay un solo inicio de sesión por usuario, sin superar el límite de 20 por minuto), en red local, durante pocos segundos y sin modelo. No es una prueba de resistencia. La brigada recibe además las alertas rojas por diseño (RF-11). Se mide antes de los 30 s del escalamiento, que reenvía a propósito las rojas sin acuse a supervisores de otras salas (CU-04 5a).

---

## 5. RNF-13 – Plataformas

`npm run eval:lighthouse`: Lighthouse 12.8.2, mediana de 3 pasadas, cada una como primera visita (sin *service worker* ni caché). Las pantallas con sesión se auditan inyectando `localStorage`; se comprobó que la URL final es la esperada.

| Pantalla | Forma | Rendimiento | Accesibilidad | Buenas prácticas | FCP | LCP | CLS |
| :--- | :--- | :-: | :-: | :-: | :-: | :-: | :-: |
| P00 | celular | 97 | 100 | 100 | 2,1 s | 2,3 s | 0 |
| P01 | celular | 97 | 100 | 100 | 2,1 s | 2,3 s | 0 |
| P02 (operario) | celular | 96 | 100 | 100 | 2,1 s | 2,4 s | 0 |
| S01 (supervisor) | celular | 95 | 100 | 100 | 2,1 s | 2,6 s | 0 |
| P01 | desktop | 100 | 100 | 100 | 0,4 s | 0,5 s | 0 |
| S01 | desktop | 97 | 100 | 100 | 0,5 s | 0,7 s | **0,111** |
| H01 | desktop | **81** | 100 | 100 | 0,5 s | 0,6 s | **0,393** |

- **Instalable:** Lighthouse 12 ya no tiene la categoría PWA, así que se consultó a Chromium (`Page.getInstallabilityErrors`): sin errores de instalación ni de manifiesto, y *service worker* activo. Falta instalarla en un celular real con HTTPS.
- **Anchos:** P00, P01, P02, P07, P08, P09, S01, S03 y H01 a 360, 430 y 1280 px según su interfaz (20 combinaciones): ninguna produce desplazamiento horizontal del documento. No se revisaron solapamientos visuales ni P03–P06.
- **No medido:** Edge, Safari (iOS) y dispositivos reales.

---

## 6. RNF-06 – Sin conexión

`npm run eval:offline`: PWA compilada en Chromium; la red se corta en un intermediario TCP, así tampoco el *service worker* puede salir. La llegada se mide en el supervisor, conectado directo al servidor.

### 6.1 Corte limpio: cumple

| Tipo de corte | Escenarios | Cortes de | Llegada tras reconectar |
| :--- | :-: | :--- | :--- |
| Modo avión (`navigator.onLine = false`), reporte | 5 | 2 a 21 s | 43 – 79 ms |
| Sin salida pero el navegador cree tener red, reporte | 5 | 3 a 47 s | 2,6 – 7,6 s (espera exponencial, máx. 8 s) |
| Emergencia (ambos tipos), **dejando P06 abierta** | 2 | 10 s | 4,5 s |

En los 12 casos: nada llegó durante el corte y llegó exactamente **una** copia en ≤ 10 s. En modo avión, además, la app se cerró y volvió a abrir sin red (P02 en 0,1 s o menos) y el reporte en cola sobrevivió a una recarga (5 de 5). Los reportes sin señal mostraron la marca de pendiente.

### 6.2 Emergencia sin señal: se pierde

| Acción del operario tras ver "Busca a tu supervisor o usa la radio" | Guardada en el celular | Llega al reconectar (30 s de espera) |
| :--- | :-: | :-: |
| Toca "Volver al inicio" | No (0 en IndexedDB) | **No** |
| Cierra la app y la reabre con señal | No (0 en IndexedDB) | **No** |

La emergencia del botón y la del comando "emergencia" solo se reintentan desde la memoria (`features/operario/emergency.ts`); `goHome` llama a `resetEmergency`, que cancela el reintento (`P06Emergency.tsx`). La función `emergencyOrQueue` (`core/offline/offlineDraft.ts`), pensada para esto, no se usa en ninguna pantalla.

### 6.3 Señal muy débil (la petición no responde): no se encola

Las conexiones se aceptan y nunca responden. Se observó a los 10, 30, 60 y 120 s:

| Caso | Pantalla durante los 120 s | Cola | Tras cerrar y reabrir con señal |
| :--- | :--- | :-: | :--- |
| Reporte normal | "Procesando… Sigo ordenando tu reporte, un momento…" | 0 | **Perdido** |
| Emergencia | "**AYUDA EN CAMINO** · Enviando la alerta…" | 0 | **Perdida** |

El cliente HTTP (`core/api/client.ts`) no pone límite de tiempo a las peticiones, así que la cola solo se activa cuando `fetch` falla. Es una simulación: una red real puede cortar antes la conexión, y entonces sí se activaría.

---

## 7. RNF-04 – Protocolo del WER con ruido (no medido)

No se midió: hace falta voz humana real captada por el micrófono del celular. **No se deben usar voces sintéticas ni inventar transcripciones.**

1. **Frases:** las 30 de [`plantillas/rnf04-frases.csv`](../../scripts/evaluacion/plantillas/rnf04-frases.csv). Ninguna se interpreta como comando de voz (se comprobó con el analizador de la app).
2. **Participantes:** al menos 3 personas, con consentimiento informado (Ley N.° 29733). Cada una lee las 30 frases; guarde una copia del CSV por persona o repita las filas.
3. **Equipo:** celular Android con Chrome, app por HTTPS (`frontend/README.md`), a la distancia de uso normal.
4. **Ruido:** audio de maquinaria por un parlante, ajustado a **85 dB(A)** en la posición del celular, medido con un sonómetro (o una app, anotando que no está calibrada). Use protección auditiva y sesiones cortas. Anote también una pasada en silencio como referencia (`condicion = silencio`).
5. **Registro:** *push-to-talk*, una frase por reporte, leída una sola vez. Después de cada una, toque "Cancelar" (o deje que se envíe). Si la app no reconoce nada, escriba `(vacio)`.
6. **Hipótesis:** en la base local (o léalas en P04 y P07):

   ```bash
   psql "postgresql://safemine@127.0.0.1:5433/safemine" --csv -c \
     "SELECT to_char(r.\"creadoEn\", 'HH24:MI:SS') AS hora_utc, r.\"transcripcion\"
      FROM \"Report\" r JOIN \"User\" u ON u.id = r.\"autorId\"
      WHERE u.\"codigo\" = 'OP001' AND r.\"creadoEn\" >= '2026-12-10 14:00'
      ORDER BY r.\"creadoEn\""
   ```

   Cambie el usuario y la hora de inicio (en UTC) y copie cada transcripción, **sin corregirla**, en la columna `hipotesis` de su frase.
7. **Cálculo:** `npm run eval:wer -- mediciones.csv`. Usa `wordErrorRate` del backend y reporta el WER total (errores / palabras) y por condición y hablante, frente al 15 %.

El script no calcula nada con filas sin hipótesis y avisa si el resultado es parcial.

## 8. RNF-20 – Protocolo de equidad del ASR (no medido)

1. **Hablantes reales:** al menos 6, cubriendo costa, sierra y selva y ambos géneros ([`plantillas/rnf20-hablantes.csv`](../../scripts/evaluacion/plantillas/rnf20-hablantes.csv): 30 frases × 6). Más de una persona por celda da un resultado más confiable.
2. **Condiciones iguales** para todos: mismo celular, distancia, lugar y nivel de ruido (primero en silencio, luego a 85 dB). Si no, la brecha mide el ambiente y no a la persona.
3. Registre `region` según el acento declarado por la persona y no guarde nombres (use H1, H2…). No se almacena audio.
4. `npm run eval:wer -- hablantes.csv` muestra el WER por región y por género y la brecha máxima frente a 5 puntos porcentuales.
5. Con 30 frases cortas por persona, una diferencia de pocos puntos puede deberse al azar: informe el número de palabras junto a cada cifra.

La auditoría completa forma parte de EV2.

---

## 9. Problemas encontrados

Severidad del [plan](plan-evaluacion.md) §4: S = 0,4·I + 0,3·F + 0,2·R + 0,1·C (1–5). S ≥ 4: corregir antes de la entrega final; 3 ≤ S < 4: iteración; S < 3: *backlog*.

| ID | Problema | RNF / HU | I | F | R | C | **S** | Propuesta de corrección (IT1) |
| :--- | :--- | :--- | :-: | :-: | :-: | :-: | :-: | :--- |
| EV1-01 | La emergencia sin señal no se guarda: se pierde al tocar "Volver al inicio" o al cerrar la app, aunque P06 decía que reintentaba | RNF-06, HU-07, CU-04 3a | 5 | 3 | 5 | 5 | **4,4** | Encolar la emergencia en IndexedDB (ya existe `emergencyOrQueue` y la cola reintenta cada 3 s), que salir de P06 no la cancele y mostrar "emergencia pendiente" hasta el acuse. Dar un `clientId` a la emergencia para que reintentar no la duplique |
| EV1-02 | Con señal muy débil no hay límite de tiempo: el reporte queda en "Procesando…" y la emergencia en "AYUDA EN CAMINO · Enviando…" sin avisar que se use la radio; nada se encola | RNF-06, HU-10, RNF-05 | 5 | 3 | 5 | 4 | **4,3** | Límite en el cliente (p. ej., 5 s para emergencia; para `draft`, algo mayor que `LLM_TIMEOUT_MS`) tratado como `sin_conexion` para encolar. No decir "ayuda en camino" hasta que el servidor confirme |
| EV1-03 | Con Ollama en CPU la severidad tarda ~15 s: con el límite por defecto (8 s) todo cae a reglas tras esperar, y con 15 s todavía entre 27 % y 60 % | RNF-05 | 3 | 5 | 3 | 5 | **3,8** | Para la demo, usar Anthropic o GPU. Con CPU: límite ≥ 20 s, o mostrar de inmediato la clasificación por reglas y actualizarla cuando responda el modelo; probar un prompt más corto. Actualizar la desviación documentada en RNF-05 |
| EV1-04 | Con Ollama, reportes simultáneos hacen cola: de 5 a la vez, 3 superan 30 s | RNF-15, RNF-05 | 3 | 3 | 3 | 4 | **3,1** | No usar Ollama en CPU para varios operarios; limitar la concurrencia y responder con reglas si hay cola |
| EV1-05 | Saltos de diseño al cargar en desktop: CLS 0,393 en H01 y 0,111 en S01 (bueno: ≤ 0,1) | RNF-13 | 2 | 3 | 1 | 4 | **2,3** | Reservar el espacio de tarjetas, gráficos y lista mientras llegan los datos |

**Observación sobre las herramientas (no es un fallo de la app):** `scripts/capturas/voz-simulada.js` ofrece una voz falsa que el `SpeechSynthesisUtterance` de Chromium rechaza, así que la app nunca llega a `speak()` y `retenerVoz` no tiene efecto en las capturas. Las pruebas de EV1 lo compensan en `scripts/evaluacion/lib/navegador.mjs`.

---

## 10. Pendiente

- RNF-04 y RNF-20: grabar con personas (§7 y §8).
- RNF-05: primera respuesta audible y latencia de extremo a extremo en un celular real con red móvil; severidad con Anthropic.
- RNF-13: instalación en Android e iOS, Edge y Safari.
- Repetir en IT2 lo que no cumple (§9).
