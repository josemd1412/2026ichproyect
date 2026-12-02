# Guion de exposición – pantallas principales (≈ 8 min)

Jose presenta al **operario**; Andrew, al **supervisor y HSE**. Se alternan sobre una sola historia: un riesgo que se reporta, se atiende y se analiza.

## Preparación (10 min antes)
```bash
LLM_PROVIDER=mock npm run dev      # rama main, http://localhost:5173
```
| Ventana | Cuenta | Dirección | Quién la maneja |
| :--- | :--- | :--- | :--- |
| A (360 px) | OP001 / 1111 | `/operario` | Jose |
| B (incógnito) | SUP001 / 2222 | `/supervisor` | Andrew |
| C (otro navegador) | HSE001 / 3333 | `/hse` | Andrew |

- Ventanas A y B lado a lado.
- En A, entrar a `/perfil` y activar los consentimientos.
- Probar micrófono y parlantes.

## Orden

| Min | Quién | Pantallas | Qué hace | Idea que explica |
| :--- | :--- | :--- | :--- | :--- |
| 0:00–0:45 | Jose | P01 | Presenta el problema y muestra el ingreso (PIN o QR) | Guantes y ruido: interfaz por voz (PACT) |
| 0:45–2:15 | Jose | P02 → P03 → P04 → P05 | Dicta «hay un cable pelado junto al tablero en la zona 1» y dice «enviar» | Botón grande, transcripción en vivo, semáforo, protocolo, confirmación según riesgo |
| 2:15–3:00 | Andrew | S01 → S03 | Muestra que el reporte llegó y abre el detalle | Salas por zona y turno, tiempo real |
| 3:00–3:45 | Jose | P04 | Dicta «hay olor a gas en la zona 1 cerca de la galería norte» y dice «enviar» | Riesgo rojo |
| 3:45–4:45 | Andrew | S02 → S03 | Da acuse, cambia severidad, reconoce y cierra | Alerta modal; el operario sabe que lo atienden |
| 4:45–5:30 | Jose | P07, P06 | Muestra «Mis reportes» y luego dice «emergencia» | Estado visible; emergencia sin confirmación |
| 5:30–6:00 | Andrew | S02 | Atiende la emergencia | Prioridad |
| 6:00–6:45 | Andrew | H01 | Indicadores y exportar CSV | Decisiones con datos |
| 6:45–7:30 | Jose | P09 | Tema, velocidad de voz, «Lo que aprendí de ti», cerrar sesión | Personalización y diseño emocional |
| 7:30–8:00 | Andrew | — | Arquitectura, pruebas, límites y cierre | Falta evaluar con usuarios reales; H02 no está hecha |

## Pases
- Jose → Andrew: «Ya envié el reporte; veamos qué recibe el supervisor».
- Andrew → Jose: «El supervisor respondió; veamos qué ve el operario».

## Plan B
| Si pasa | Hacer |
| :--- | :--- |
| El micrófono no transcribe | Mostrar las capturas del informe o el video |
| No llega la alerta | Confirmar que sea SUP001 y recargar la ventana B |
| Falla el backend | Revisar `http://localhost:3000/api/health` y reiniciar |
