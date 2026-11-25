## Marco común (aplica a TODOS los proyectos)
- Interfaz : GUI no convencional
- Voz: por ejemplo con: Web Speech API, Whisper (local o API) y TTS (Piper, Web
Speech o ElevenLabs).
- LLM: puede ser con API remota (Claude u otros) o local (Ollama con
Llama/Qwen/Gemma/Mistral). Se recomienda una capa de abstracción para
cambiar de proveedor.
- Plataforma: PWA Por ejemplo con: (React/Svelte/Vue), Flutter, React Native o
Electron.
- Personalización continua: perfil de usuario persistente que se actualiza con el uso (preferencias, ritmo, errores, emociones declaradas o inferidas).
- Ayuda contextual
- Multiusuario: backend ligero p.ej: (Supabase, Firebase o WebSockets) con salas, compartición o colaboración.
- Diseño emocional: niveles visceral, conductual y reflexivo de Norman, con microinteracciones, tono del asistente y retroalimentación afectiva.
- Entrega: repositorio github con README, Docuentos entregables, documentacion
técnica completa de la arquitectura y modulos, guía de instalación, licencia
MIT/Apache/GPL y datos simulados incluidos.

## Tema 18: SafeMine Hands-Free: reporte de riesgos en minería o construcción
- Problema: los operarios no pueden usar pantallas con guantes y cascos.
- GUI no convencional: semáforo gigante de alto contraste, pensado para pantalla de bolsillo, con uso casi exclusivo de voz.
- Voz: "Reporto derrame de aceite en zona 3".
- LLM: estructura el reporte, clasifica la severidad y sugiere protocolos.
- Personalización: vocabulario técnico del área y turno.
- Multiusuario: el supervisor recibe alertas y confirma acciones.
- Emocional: refuerzo de cultura de seguridad, con reconocimiento positivo.
- MVP: reportes simulados y dashboard