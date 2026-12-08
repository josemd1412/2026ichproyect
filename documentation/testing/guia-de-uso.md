# Guía de uso y pruebas – SafeMine Hands-Free

Datos **simulados**. Para probar todas las funcionalidades caso por caso: [`plan-de-pruebas-funcionales.md`](plan-de-pruebas-funcionales.md). Qué hace cada parte: [`especificaciones.md`](especificaciones.md). Todas las cuentas y los QR: [`README.md`](README.md).

## 1. Antes de empezar
- **Navegador:** Chrome o Edge (Firefox no reconoce voz). Permite el micrófono.
- **Dos ventanas:** operario en una normal y supervisor en una de incógnito (comparten sesión si no).

### Opción A: despliegue
Abre la dirección de tu frontend en Vercel. Usa el LLM simulado. Si el backend de Render estaba inactivo, la primera carga puede tardar.

### Opción B: en tu computadora
```bash
npm install
npm run db:setup      # PostgreSQL local, tablas y datos
npm run dev           # http://localhost:5173
```
Después de reiniciar basta `npm run db:up` y `npm run dev`. Para que responda al instante, pon `LLM_PROVIDER=mock` en `.env`.

## 2. Cuentas

| Rol | Código | PIN | Sala |
| :--- | :--- | :---: | :--- |
| Operario | `OP001` | `1111` | zona 1, día |
| Supervisora | `SUP001` | `2222` | zona 1, día |
| HSE | `HSE001` | `3333` | — |
| Brigada | `BRI001` | `5555` | — |
| Administradora | `ADM001` | `4444` | — |

El supervisor solo recibe lo de **su sala**. Usa OP001 con SUP001.

## 3. Cómo hablar
Toca el botón, habla y **vuelve a tocarlo**. Habla al menos 1 segundo.

| Di | Resultado esperado (LLM simulado) |
| :--- | :--- |
| "el piso está resbaloso en la zona 1 cerca del comedor" | Verde, pide confirmar |
| "hay un cable pelado junto al tablero en la zona 1" | Ámbar, pide confirmar |
| "hay olor a gas en la zona 1 cerca de la galería norte" | Rojo, pide confirmar |
| "se ve un cable pelado colgando del techo" | Pregunta la zona |
| "estoy nervioso, hay un derrame de aceite en la zona 1" | Ámbar; con el permiso de emociones, antepone "Primero ponte a salvo" |
| "emergencia" | Alerta inmediata |

Con una IA real (Ollama o Anthropic) la severidad puede variar.

## 4. Pruebas, una por una

Marca cada casilla al comprobarla.

### 4.1 Ingreso
- [ ] **Primer uso:** aparece el consentimiento con 3 casillas. Acepta.
- [ ] **PIN:** entra con `OP001` / `1111`. Saluda con nombre, turno y zona.
- [ ] **PIN equivocado:** muestra los intentos que quedan; al 3.º pausa 1 minuto y ofrece QR.
- [ ] **QR:** toca "Escanear QR"; sin cámara compatible, escribe `qr-op001`.

### 4.2 Reporte (con SUP001 abierta en la otra ventana)
- [ ] Dicta la frase del cable. Ves la transcripción y luego el semáforo con forma, texto y protocolo.
- [ ] Di "corregir, la zona es 2" y luego "corregir, la zona es 1".
- [ ] Toca "Corregir" → "Cambiar tipo" y elige otro. *(En el celular, desplázate hacia abajo para ver los botones.)*
- [ ] Di "más detalles".
- [ ] Di "sí". Ves "Enviado", la racha y quizá una insignia.
- [ ] La supervisora recibe la alerta en segundos.

### 4.3 Deshacer y cancelar
- [ ] Envía un reporte ámbar y toca "Deshacer" antes de 10 s: desaparece del supervisor.
- [ ] Dicta otro y di "cancelar": en la pantalla principal aparece "Deshacer (10 s)"; úsalo y recupera el borrador.
- [ ] Dicta la frase sin zona: elige la zona en los botones.

### 4.4 Emergencia
- [ ] Toca "Emergencia" y suelta antes de 2 s: no envía nada.
- [ ] Mantenlo 2 s: pantalla roja con instrucciones.
- [ ] En SUP001 aparece una alerta a pantalla completa que solo se cierra con "Recibido".
- [ ] El operario ve que la recibieron.
- [ ] Repite diciendo "emergencia"; luego toca "Fue falsa alarma".
- [ ] Sin tocar "Recibido", a los 30 s la alerta vuelve a sonar.

### 4.5 Supervisor
- [ ] La lista muestra primero las de peligro y luego el resto; la más reciente arriba.
- [ ] Abre un reporte: "Recibido" → "Asignar" (responsable y acción) → "Cerrar".
- [ ] Cambia la severidad: se guarda al tocar y se conserva la sugerida por la IA.
- [ ] Anula otro reporte como falsa alarma o duplicado.
- [ ] Toca **"Reconocer"**: el operario ve y oye el aviso.
- [ ] Abre en una ventana de 1280 px o más: 3 columnas, filtros, y teclas ↑ ↓, Enter, R, A, C, Esc.

### 4.6 Mis reportes, ayuda y perfil
- [ ] Operario: di "qué pasó con mi reporte" o abre "Mis reportes".
- [ ] Toca "Ayuda": 3 ejemplos y 6 tarjetas. Toca una tarjeta para reportar sin hablar.
- [ ] Di dos veces algo incomprensible: se abre la ayuda; si sigue fallando, ofrece avisar al supervisor.
- [ ] Perfil: cambia tema (prueba "sol"), velocidad, volumen y modo silencio.
- [ ] Di "habla más lento".
- [ ] Revisa "Mis insignias".
- [ ] **Aprendizaje:** con el permiso de vocabulario, corrige igual la misma palabra de la descripción o el lugar en 2 reportes; aparece en "Lo que aprendí de ti" y puedes borrarla.
- [ ] Activa "reporte anónimo": la supervisora ve "Operario anónimo".
- [ ] Cierra sesión: resumen del turno.

### 4.7 HSE (computadora o celular)
- [ ] Entra con `HSE001`. Revisa tarjetas, gráficos, matriz de precisión y calidad de la conversación.
- [ ] Filtra por fechas, zona y turno.
- [ ] "Exportar CSV" y ábrelo.
- [ ] Con `ADM001` se ven los indicadores.

### 4.8 Brigada
- [ ] Entra con `BRI001` y lanza una emergencia desde OP001. La brigada ve "Alertas de la brigada" (peligro y asignadas a ella, la última modificada primero) y puede dar "Recibido".

### 4.9 Instalar y sin señal
- [ ] En Chrome del celular: menú → "Instalar aplicación".
- [ ] Con la app ya cargada una vez, activa modo avión (o DevTools → Network → Offline) y reporta desde Ayuda → tarjeta de riesgo (sin señal el navegador no transcribe la voz): "Pendiente de envío".
- [ ] Quita el modo avión: se envía solo en pocos segundos.
- [ ] Lanza una emergencia sin señal: queda pendiente y llega al volver la red.

En local, la prueba sin señal necesita la versión compilada: `npm run build && npm start` (http://localhost:3000).

## 5. Llenar el tablero sin hablar (solo local)
```bash
npm run simulate -- --sala zona-1-dia --cantidad 5 --intervalo 5
```
Contra el despliegue crearía datos en la base real; hazlo solo si eso es lo que quieres (`--url`).

## 6. Pruebas automáticas
```bash
npm test         # pruebas
npm run build    # compila
npm run lint
```

## 7. Probar en el celular contra tu computadora
El micrófono exige HTTPS. Con `mkcert`, genera `certs/localhost.pem` y `certs/localhost-key.pem` con tu IP (pasos en [`README.md`](README.md) §8). Con el despliegue no hace falta.

## 8. Si algo falla

| Síntoma | Qué revisar |
| :--- | :--- |
| No deja ingresar | Abre `/api/health`: `db` y `llm` deben decir `ok` |
| El micrófono no transcribe | Chrome o Edge, permiso de micrófono, internet |
| No llega la alerta | Supervisor y operario en la misma sala; recarga la ventana |
| Tarda mucho o dice "provisional" | Ollama en CPU; usa `LLM_PROVIDER=mock` |
| No veo "Primero ponte a salvo" | Activa el permiso de emociones en Perfil |
| Indicadores de HSE vacíos | Rango de fechas del filtro; base encendida (`npm run db:up`) |

Anota cada fallo con: cuenta usada, pantalla, qué dijiste o tocaste y qué pasó.
