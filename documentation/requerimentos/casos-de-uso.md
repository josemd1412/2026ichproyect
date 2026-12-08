# SafeMine Hands-Free – Casos de uso

> Requerimientos (RF / RNF): [`../entregables/informe-avance-pc2.md`](../entregables/informe-avance-pc2.md) §4. Historias de usuario (HU): [`../propuesta.md`](../propuesta.md#historias-de-usuario). Pantallas (P / S / H): [`../entregables/informe-avance-pc2.md`](../entregables/informe-avance-pc2.md) §10.1.
> Cada caso de uso indica las HU y los RF que cubre, para mantener la trazabilidad con la matriz del informe (§6).

## Actores

| Actor | Tipo | Descripción |
| :--- | :--- | :--- |
| Operario | Primario | Trabajador de campo que reporta riesgos por voz. |
| Supervisor | Primario | Responsable del turno y la zona; recibe y gestiona alertas. |
| Ingeniero HSE | Secundario | Analiza indicadores y administra protocolos y vocabulario. |
| Brigada de emergencia | Secundario | Recibe alertas rojas. |
| Administrador | Rol técnico de soporte (no stakeholder) | Configura usuarios, zonas y proveedor de LLM. |
| Servicio LLM | Sistema externo | Estructura y clasifica reportes (Claude API, Ollama o *mock*). |
| Servicio STT/TTS | Sistema externo | Reconocimiento y síntesis de voz (Web Speech API o Whisper). |

## Diagrama de casos de uso

```mermaid
flowchart LR
    OP([Operario])
    SUP([Supervisor])
    HSE([Ingeniero HSE])
    BRI([Brigada])
    ADM([Administrador])
    LLM[[Servicio LLM]]
    VOZ[[Servicio STT/TTS]]

    subgraph SafeMine Hands-Free
        CU01((CU-01 Iniciar turno))
        CU02((CU-02 Reportar riesgo por voz))
        CU03((CU-03 Corregir reporte))
        CU04((CU-04 Reportar emergencia))
        CU05((CU-05 Consultar mis reportes))
        CU06((CU-06 Pedir ayuda contextual))
        CU07((CU-07 Gestionar alerta))
        CU08((CU-08 Reconocer operario))
        CU09((CU-09 Ver indicadores y exportar))
        CU10((CU-10 Administrar protocolos y vocabulario))
        CU11((CU-11 Configurar proveedor LLM))
        CU12((CU-12 Actualizar perfil personalizado))
        CU13((CU-13 Sincronizar reportes offline))
    end

    OP --- CU01 & CU02 & CU04 & CU05 & CU06
    CU02 -. include .-> CU12
    CU03 -. extend .-> CU02
    CU13 -. extend .-> CU02
    CU02 --- LLM
    CU02 --- VOZ
    CU04 --- BRI
    SUP --- CU01 & CU07 & CU08
    HSE --- CU09 & CU10
    ADM --- CU11
```

## CU-01 – Iniciar turno
| Campo           | Detalle                                                                                                                                                                                                                                                                                              |
| :-------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Actores         | Operario, Supervisor (principal); Servicio TTS                                                                                                                                                                                                                                                       |
| HU / RF         | HU-01 / RF-01, RF-13                                                                                                                                                                                                                                                                                 |
| Precondiciones  | El usuario está registrado (datos simulados) y la PWA está instalada o abierta en HTTPS.                                                                                                                                                                                                             |
| Disparador      | El usuario abre la app al inicio del turno.                                                                                                                                                                                                                                                          |
| Flujo principal | 1. El sistema muestra P01 con el teclado gigante y la opción QR. 2. El usuario ingresa su PIN. 3. El sistema valida, emite el token y carga el perfil. 4. El sistema une al usuario a la sala `zona-turno`. 5. El TTS saluda con nombre, turno y zona. 6. Muestra P02 (operario) o S01 (supervisor). |
| Flujos alternos | **2a.** Escanea QR → paso 3. **3a.** PIN incorrecto → mensaje amable y nuevo intento; al 3.er fallo se sugiere QR y se bloquea el PIN 1 min. **4a.** El usuario dice "estoy en zona 4" → cambia de sala. **1a.** Primer uso → P00 consentimiento; si no acepta, no continúa.                         |
| Postcondiciones | Sesión activa, usuario conectado al WebSocket de su sala.                                                                                                                                                                                                                                            |

## CU-02 – Reportar riesgo por voz
| Campo | Detalle |
| :--- | :--- |
| Actores | Operario (principal); Servicio STT/TTS, Servicio LLM, Supervisor (receptor) |
| HU / RF | HU-02 a HU-06, HU-13 / RF-03 a RF-08, RF-11, RF-16, RF-18, RF-28 |
| Precondiciones | CU-01 completado. Permiso de micrófono concedido. |
| Disparador | El operario toca el botón principal o el botón de volumen; un segundo toque cierra el micrófono. |
| Flujo principal | 1. El sistema abre el micrófono y da retroalimentación (bip, vibración y borde pulsante). 2. El operario describe el riesgo. 3. El sistema transcribe en vivo. 4. El operario toca el botón otra vez y el sistema cierra el micrófono. 5. El sistema envía al backend la transcripción + perfil (vocabulario, zona y emoción). 6. El backend solicita al LLM el JSON estructurado y lo valida con el esquema. 7. El backend asocia el protocolo del catálogo. 8. El sistema muestra el semáforo (P04) y el TTS lee el resumen con **confirmación explícita** ("¿Lo envío?") porque el reporte es ámbar o rojo o la confianza es < 0.8. 9. El operario dice "sí". 10. El sistema guarda el reporte, emite `report:new` a la sala y muestra P05 con reconocimiento y "Deshacer (10 s)". 11. Se ejecuta CU-12 (actualizar perfil). |
| Flujos alternos | **4a.** Audio < 1 s → indicación "Toca, habla y vuelve a tocar"; fin. **6a.** Falta la zona → P04b pregunta la zona; continúa en 7. **6b.** JSON inválido → reintento; si vuelve a fallar, clasificador por reglas con "clasificación provisional". **6c.** El LLM detecta emergencia → CU-04. **9a.** "Corregir…" → CU-03. **9b.** "Cancelar" → se descarta y vuelve a P02. **9c.** Sin respuesta 15 s → repregunta y luego queda como borrador. **10a.** Sin conexión → CU-13. **10b.** "Deshacer" < 10 s → se anula y se retira del dashboard. **8a.** Reporte verde con confianza ≥ 0.8 → **confirmación implícita** ("Listo, lo envío"): se salta al paso 10 con "Deshacer (10 s)". **8b.** El operario presiona el botón mientras habla el TTS (*barge-in*) → el TTS se detiene y se vuelve al paso 1 con el contexto del reporte actual. |
| Postcondiciones | Reporte persistido en estado `ENVIADO`, alerta en la sala y perfil actualizado. |
| Reglas de negocio | Severidad: rojo = riesgo inminente para la vida o una emergencia; ámbar = riesgo que puede causar lesión si no se actúa en el turno; verde = condición menor u observación. El protocolo siempre sale del catálogo. |

## CU-03 – Corregir reporte
| Campo | Detalle |
| :--- | :--- |
| Actores | Operario; Servicio LLM |
| HU / RF | HU-06, HU-11 / RF-09, RF-16 |
| Precondiciones | Reporte en P04 sin enviar. |
| Flujo principal | 1. El operario dice "corregir, {campo} es {valor}". 2. El sistema identifica el campo y actualiza solo ese valor. 3. Resalta el campo cambiado y relee el resumen. 4. Registra la corrección en el perfil (para el vocabulario). 5. Vuelve al paso 9 de CU-02. |
| Flujos alternos | **2a.** No identifica el campo → pregunta "¿Qué quieres corregir: tipo, zona o descripción?" con botones grandes. |
| Postcondiciones | Reporte corregido pendiente de confirmación. |

## CU-04 – Reportar emergencia
| Campo | Detalle |
| :--- | :--- |
| Actores | Operario (principal); Supervisor, Brigada |
| HU / RF | HU-07 / RF-10, RF-11 |
| Precondiciones | Sesión activa. |
| Disparador | Mantener presionado "EMERGENCIA" 2 s, decir "emergencia" o que el LLM clasifique el reporte como emergencia. |
| Flujo principal | 1. El sistema muestra el anillo de progreso de 2 s. 2. Al completarse, crea un reporte rojo con la zona actual. 3. Emite `alert:emergency` a la sala y a la brigada. 4. Muestra P06 y da instrucciones de autoprotección por TTS. 5. Al recibir los acuses, informa quién recibió la alerta. 6. Si el operario habla después, se agrega la descripción al reporte. |
| Flujos alternos | **1a.** Suelta antes de 2 s → no se envía nada. **3a.** Sin conexión → se encola con máxima prioridad, se reintenta cada 3 s y se muestra "Busca a tu supervisor o usa la radio". **5a.** Nadie confirma en 30 s → se reenvía y se escala al siguiente supervisor de la lista. |
| Postcondiciones | Alerta roja activa hasta que el supervisor la cierre. |

## CU-05 – Consultar mis reportes
| Campo | Detalle |
| :--- | :--- |
| Actores | Operario |
| HU / RF | HU-09 / RF-15 |
| Flujo principal | 1. El operario dice "¿qué pasó con mi reporte?" o abre P07. 2. El sistema obtiene sus reportes. 3. Lee el estado del último reporte o muestra la lista de tarjetas. |
| Flujos alternos | **2a.** No tiene reportes → "Aún no tienes reportes este turno". |

## CU-06 – Pedir ayuda contextual
| Campo | Detalle |
| :--- | :--- |
| Actores | Operario |
| HU / RF | HU-14 / RF-19 |
| Flujo principal | 1. El operario dice "ayuda" o toca "?". 2. El sistema identifica la pantalla y el estado actual. 3. Lee 3 ejemplos de comandos para ese contexto. 4. Muestra P08 con la cuadrícula de tarjetas de riesgo. |
| Flujos alternos | **1a.** 2 comandos no entendidos seguidos → el sistema inicia la ayuda automáticamente. **4a.** El operario elige una tarjeta → CU-02 desde el paso 6 con el tipo preseleccionado. **4b.** Vuelve a fallar tras la ayuda o se detecta frustración → el sistema ofrece avisar al supervisor; si el operario acepta, se envía el aviso a la sala (derivación a una persona). |

## CU-07 – Gestionar alerta (supervisor)
| Campo | Detalle |
| :--- | :--- |
| Actores | Supervisor (principal); Operario (receptor del acuse) |
| HU / RF | HU-15, HU-16, HU-17 / RF-11, RF-12, RF-14 |
| Precondiciones | Supervisor conectado a la sala desde la interfaz celular (en campo) o desktop (en la caseta). |
| Disparador | Llega el evento `report:new` o `alert:emergency`. |
| Flujo principal | 1. El sistema muestra la alerta (S02) con sonido según la severidad. 2. El supervisor toca "Recibido" → estado `RECIBIDO` y acuse al operario. 3. Abre el detalle (S03). 4. Asigna un responsable y una acción → `EN_ATENCION` y acuse. 5. Al resolverse, cierra el reporte con una nota → `CERRADO` y acuse. |
| Flujos alternos | **3a.** Cambia la severidad sugerida por la IA → se guardan la original y la final. **4a.** Anula el reporte (falsa alarma o duplicado) con motivo → `ANULADO`. **1a.** Alerta roja → *overlay* bloqueante hasta "Recibido". |
| Postcondiciones | Cada transición queda registrada en `report_events`. |

## CU-08 – Reconocer operario
| Campo           | Detalle                                                                                                                                                  |
| :-------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Actores         | Supervisor; Operario                                                                                                                                     |
| HU / RF         | HU-18 / RF-18                                                                                                                                            |
| Propósito | Reforzar la cultura de seguridad con reconocimiento positivo (nivel reflexivo de Norman): el operario percibe que reportar se valora y no se castiga. |
| Flujo principal | 1. En S03, el supervisor presiona el botón "Reconocer". 2. El sistema registra el reconocimiento y evalúa las insignias. 3. Notifica al operario por voz y vibración ("{Supervisor} reconoció tu reporte"). |

## CU-09 – Ver indicadores y exportar
| Campo | Detalle |
| :--- | :--- |
| Actores | Ingeniero HSE (interfaz desktop; consulta también en celular) |
| HU / RF | HU-19 / RF-24 |
| Flujo principal | 1. Abre H01. 2. Elige un rango de fechas y filtros. 3. El sistema muestra gráficos (por zona, tipo, severidad, tiempo de cierre y precisión de la IA). 4. Toca "Exportar CSV" y el sistema genera el archivo. |
| Flujos alternos | **3a.** Sin datos en el rango → mensaje "No hay reportes en estas fechas". |

## CU-10 – Administrar protocolos y vocabulario
| Campo | Detalle |
| :--- | :--- |
| Actores | Ingeniero HSE (interfaz desktop) |
| HU / RF | HU-20 / RF-26, RF-16 |
| Flujo principal | 1. Abre H02. 2. Crea, edita o desactiva protocolos por tipo de riesgo (máximo 3 pasos de acción inmediata + detalle). 3. Agrega términos al vocabulario por área. 4. El sistema guarda y los aplica a los siguientes reportes. |

## CU-11 – Configurar proveedor LLM
| Campo | Detalle |
| :--- | :--- |
| Actores | Administrador |
| HU / RF | HU-21 / RF-23 |
| Flujo principal | 1. Edita `LLM_PROVIDER`, `LLM_MODEL` y las credenciales en `.env`. 2. Reinicia el servidor. 3. El sistema instancia el adaptador correspondiente y verifica la salud (`/api/health`). |
| Flujos alternos | **3a.** El proveedor no responde → se usa el *fallback* (clasificador por reglas) y se registra la advertencia. |

## CU-12 – Actualizar perfil personalizado (incluido en CU-02)
| Campo | Detalle |
| :--- | :--- |
| Actores | Sistema |
| HU / RF | HU-11, HU-12 / RF-16, RF-17 |
| Flujo principal | 1. Al finalizar un reporte, el sistema registra: correcciones, términos nuevos, duración y palabras por minuto, emoción declarada o inferida y hora. 2. Actualiza los contadores del perfil (racha, insignias, vocabulario con frecuencia ≥ 2, ritmo promedio). 3. Ajusta las preferencias derivadas (longitud de respuesta, velocidad de TTS sugerida). |
| Flujos alternos | **1a.** El usuario desactivó la adaptación emocional → no se registra la emoción. |

## CU-13 – Sincronizar reportes offline (extiende CU-02)
| Campo | Detalle |
| :--- | :--- |
| Actores | Sistema (*service worker*) |
| HU / RF | HU-10 / RF-20 |
| Flujo principal | 1. Sin red, el reporte se guarda en IndexedDB con una severidad provisional por reglas. 2. Al detectar conexión, el *service worker* envía la cola en orden (las emergencias primero). 3. El backend reclasifica con el LLM y emite las alertas. 4. Se notifica al operario: "Tu reporte ya fue enviado". |
| Flujos alternos | **2a.** El servidor rechaza un reporte (token vencido) → se pide iniciar sesión otra vez y se conserva la cola. |
