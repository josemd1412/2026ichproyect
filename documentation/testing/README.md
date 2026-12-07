# Guía de pruebas – SafeMine Hands-Free

> Documentos principales: [guía de uso y pruebas](guia-de-uso.md) y [especificaciones](especificaciones.md). Aquí quedan las credenciales y los QR.

Datos **simulados**. Las 19 credenciales se probaron el 02/12/2026 contra el backend, por PIN y por QR (todas respondieron 200).

## 1. Levantar el proyecto

Desde la raíz:

```bash
npm install
npm run db:setup                         # PostgreSQL local, tablas y datos
LLM_PROVIDER=mock npm run dev            # http://localhost:5173
```

Comprobación: `curl http://localhost:3000/api/health` debe responder `"status":"ok"`.

## 2. Cuentas principales para la exposición

| Código | PIN | Texto del QR | Nombre | Rol | Sala |
| :--- | :---: | :--- | :--- | :--- | :--- |
| OP001 | **1111** | `qr-op001` | Juan Quispe | operario | zona-1-dia |
| SUP001 | **2222** | `qr-sup001` | Rosa Huamán | supervisor | zona-1-dia |
| HSE001 | **3333** | `qr-hse001` | Carlos Mendoza | hse | — |
| BRI001 | **5555** | `qr-bri001` | Miguel Ccori | brigada | — |
| ADM001 | **4444** | `qr-adm001` | Lucía Torres | admin | — |

| Rol | Pantalla |
| :--- | :--- |
| operario | /operario (celular) |
| supervisor | /supervisor |
| hse | /hse (escritorio) |
| brigada | vista de supervisor |
| admin | vista HSE |

Para usar dos roles a la vez, abre el segundo en una ventana de incógnito o en otro navegador.

## 3. Todas las cuentas

| Código | PIN | Texto del QR | Nombre | Rol | Sala |
| :--- | :---: | :--- | :--- | :--- | :--- |
| ADM001 | **4444** | `qr-adm001` | Lucía Torres | admin | — |
| BRI001 | **5555** | `qr-bri001` | Miguel Ccori | brigada | — |
| BRI002 | **5002** | `qr-bri002` | Nelly Cusi Mayta | brigada | — |
| HSE001 | **3333** | `qr-hse001` | Carlos Mendoza | hse | — |
| HSE002 | **3002** | `qr-hse002` | Jorge Salazar Cáceres | hse | — |
| OP001 | **1111** | `qr-op001` | Juan Quispe | operario | zona-1-dia |
| OP002 | **1002** | `qr-op002` | Rubén Condori Mamani | operario | zona-3-dia |
| OP003 | **1003** | `qr-op003` | Wilmer Ccahuana Huillca | operario | zona-2-dia |
| OP004 | **1004** | `qr-op004` | Edith Apaza Quispe | operario | zona-1-noche |
| OP005 | **1005** | `qr-op005` | Percy Huanca Laura | operario | zona-2-noche |
| OP006 | **1006** | `qr-op006` | Maribel Yupanqui Soto | operario | zona-3-noche |
| OP007 | **1007** | `qr-op007` | Freddy Choque Ramos | operario | zona-1-dia |
| OP008 | **1008** | `qr-op008` | Yeny Mamani Cutipa | operario | zona-2-dia |
| SUP001 | **2222** | `qr-sup001` | Rosa Huamán | supervisor | zona-1-dia |
| SUP002 | **2002** | `qr-sup002` | Lucía Paredes Rojas | supervisor | zona-3-dia |
| SUP003 | **2003** | `qr-sup003` | Hernán Villca Pari | supervisor | zona-2-dia |
| SUP004 | **2004** | `qr-sup004` | Gladys Ticona Flores | supervisor | zona-1-noche |
| SUP005 | **2005** | `qr-sup005` | Teodoro Arce Vilca | supervisor | zona-2-noche |
| SUP006 | **2006** | `qr-sup006` | Milagros Ccopa Luna | supervisor | zona-3-noche |

## 4. Ingreso por QR

Imágenes en [`qr/`](qr/); hoja para imprimir: [`fotochecks.html`](fotochecks.html).

1. En la pantalla de ingreso, toca **Escanear QR**.
2. Con cámara compatible (Chrome en Android, con HTTPS), acerca el QR.
3. En la laptop con Linux normalmente no hay lector: aparece el campo **Código del QR**; escribe, por ejemplo, `qr-op001`.

Tras 3 PIN equivocados, el ingreso con PIN se pausa 1 minuto; el QR sigue funcionando.

## 5. Frases para dictar (OP001)

| Di | Resultado esperado |
| :--- | :--- |
| «el piso está resbaloso en la zona 1 cerca del comedor» | Semáforo verde; pide confirmación |
| «hay un cable pelado junto al tablero en la zona 1» | Ámbar; pide confirmación |
| «hay olor a gas en la zona 1 cerca de la galería norte» | Rojo; abre la alerta en SUP001 al enviar |
| «se ve un cable pelado colgando del techo» | Pregunta la zona |
| «estoy nervioso, hay un derrame de aceite en la zona 1» | Antepone «Primero ponte a salvo» |
| «emergencia» | Alerta inmediata, sin confirmar |
| «enviar», «corregir», «cancelar», «ayuda» | Comandos de voz |

Toca el botón, habla y vuelve a tocarlo (al menos 1 s; se cierra solo a los 30 s).

## 6. Recorrido de demostración

1. **Ventana A:** SUP001 en `/supervisor`. **Ventana B:** OP001.
2. En B dicta la frase del gas y di «enviar». En A aparece la alerta: da el acuse, abre el detalle, cambia la severidad, reconoce y cierra.
3. En B revisa «Mis reportes» y el aviso de reconocimiento.
4. En B, Perfil: tema, velocidad de voz, consentimientos y «Lo que aprendí de ti».
5. HSE001: indicadores y exportar CSV.
6. Actividad simulada (otra terminal): `npm run simulate -- --cantidad 3`.

La sala es zona + turno: el supervisor solo recibe lo de la suya (SUP001 es `zona-1-dia`).

## 7. Sin señal (PWA)

Requiere la versión compilada:

```bash
npm run build
LLM_PROVIDER=mock npm start   # http://localhost:3000
```

Antes cierra `npm run dev`. Abre la app, recarga una vez, y en DevTools → Network elige *Offline*.

## 8. Probar en el celular

El micrófono y la cámara exigen HTTPS. Con `mkcert` instalado (usa tu IP actual; hoy es 192.168.1.151):

```bash
mkdir -p certs
mkcert -install
mkcert -cert-file certs/localhost.pem -key-file certs/localhost-key.pem localhost 127.0.0.1 192.168.1.151
npm run dev      # en el celular: https://192.168.1.151:5173
```

El celular debe estar en la misma red y confiar en la CA (`mkcert -CAROOT`). Este tramo **no se ha probado** en un celular real.

## 9. Si algo falla

| Síntoma | Qué hacer |
| :--- | :--- |
| No carga o no deja ingresar | Verifica que el backend esté en el puerto 3000 (paso 1) |
| Error 500 al ingresar | Verifica la base: `npm run db:status` |
| No aparece «Primero ponte a salvo» | Activa los consentimientos en Perfil |
| La respuesta tarda | Usa `LLM_PROVIDER=mock`; con Ollama en CPU puede pasar de 20 s |
| El micrófono no transcribe | Usa Chrome, con internet y permiso de micrófono, en `localhost` o HTTPS |

`npm run seed` no restaura perfiles ya modificados (consentimientos, temas).
