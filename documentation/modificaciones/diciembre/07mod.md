# Modificaciones – 07/12/2026

## Prompt – Últimas oleadas (E1 a E6)
- Decisiones del usuario: PostgreSQL también en local; en E1 solo la parte automática y **esperar** a las pruebas con usuarios (EV3) y a las etiquetas del experto (EV2) antes de EV5; trabajar en `dev` sin *push*.
- **PostgreSQL local:** `npm run db:setup | db:up | db:down | db:status`; las pruebas levantan un PostgreSQL desechable; quitado el adaptador SQLite; actualizada la decisión D5. El fallo de `npm start` anotado el 02/12 ya no se reproduce. `.env` local actualizado. 697 tests en verde.
- G2 (MVP) marcado 🟢. Lanzada la oleada **E1** (EV1, EV2 y la parte automática de EV4).
- **E1 (parte automática):**
  - **EV1 🟢:** latencia, carga de 50 clientes, Lighthouse y modo sin señal (`evaluacion/ev1-pruebas-tecnicas.md`). Graves: la emergencia sin señal se pierde (EV1-01) y el cliente no tiene límite de tiempo (EV1-02).
  - **EV2 🟡:** set de 60 frases, hoja del experto y scripts de precisión y WER; faltan las etiquetas.
  - **EV4 🟡:** probado en Chrome a 360×780; en P04 las acciones quedan fuera de la pantalla (EV4-01).
- El usuario añadió `documentation/evaluacion/` a `.gitignore`; no se fuerzan archivos nuevos de esa carpeta.
- **Pausa:** EV5 espera a EV3 (pruebas con usuarios) y a las etiquetas del experto.
- **Detenido a pedido del usuario**, que va a modificar el frontend y probar el despliegue. Se pararon la corrección de la emergencia (EV1-01 y EV1-02, **sin integrar**) y la clasificación de las 60 frases con Ollama.
