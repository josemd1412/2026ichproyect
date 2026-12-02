# Guion de video – Integrante 1 (josemd1412) · 2:00

**Tema:** diseño de la interacción por voz y diseño emocional.
**Capacidades que se muestran:** voz, LLM, diseño emocional y PWA.

## Antes de grabar
```bash
npm run build
DATABASE_URL=file:$PWD/backend/dev.db JWT_SECRET=demo LLM_PROVIDER=mock npm start   # http://localhost:3000
```
- Vista de celular (DevTools, 360 px). Ingresar con OP001 / 1111 y permitir el micrófono.
- En Perfil, activar los consentimientos (voz, emociones, vocabulario).
- Se usa la versión compilada para que funcione el tramo sin señal. Ensayar con el micrófono real.
- Tener abierto el historial de commits de GitHub.

| Tiempo | En pantalla | Qué digo | Tema de clase |
| :--- | :--- | :--- | :--- |
| 0:00–0:20 | P02 | «Soy [nombre]. Con SafeMine un operario reporta riesgos hablando. Partimos del análisis PACT: personas con guantes, en un contexto ruidoso, en una actividad de seguridad crítica. Por eso elegimos una interfaz de voz y un botón gigante, que por la ley de Fitts es fácil de alcanzar.» | L7 PACT · L6 interfaces de voz · L12 Fitts |
| 0:20–0:50 | Tocar, decir y volver a tocar: «hay un cable pelado junto al tablero en la zona 1»; P03 → P04 | «Es el pipeline VUI: reconocimiento en streaming, comprensión, respuesta y voz. La arquitectura es híbrida: los comandos críticos son reglas fijas y el LLM clasifica. Con un RAG ligero cita el protocolo del catálogo, para no inventarlo. Si presiono mientras habla, se calla: eso es barge-in.» | L10 pipeline, híbrido, barge-in · L11 RAG |
| 0:50–1:05 | Decir «enviar» → P05 | «La confirmación depende del riesgo, y siempre hay retroalimentación: sonido, vibración, color y forma.» | L11 confirmaciones · L2 retroalimentación |
| 1:05–1:30 | Decir «estoy nervioso, hay un derrame de aceite en la zona 1» | «Aplicamos los tres niveles de Norman: visceral, el semáforo; conductual, confirmar y deshacer; reflexivo, insignias y racha. Ante estrés dice "Primero ponte a salvo", y los mensajes nunca culpan, como recomienda Shneiderman.» | L5 diseño emocional |
| 1:30–1:45 | DevTools → Offline; reportar; «Pendiente de envío»; volver online | «Es una PWA: sin señal guarda el reporte y lo envía al reconectar.» | L7 contexto de uso |
| 1:45–2:00 | GitHub: commits | «Mi aporte en GitHub: [resumir en una frase], con asistencia de IA. Mi compañero muestra el lado colaborativo.» | — |
