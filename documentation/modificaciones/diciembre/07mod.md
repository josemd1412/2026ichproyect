# Modificaciones – 07/12/2026

## Prompt – Últimas oleadas (E1 a E6)
- Decisiones del usuario: PostgreSQL también en local; en E1 solo la parte automática y **esperar** a las pruebas con usuarios (EV3) y a las etiquetas del experto (EV2) antes de EV5; trabajar en `dev` sin *push*.
- **PostgreSQL local:** `npm run db:setup | db:up | db:down | db:status`; las pruebas levantan un PostgreSQL desechable; quitado el adaptador SQLite; actualizada la decisión D5. El fallo de `npm start` anotado el 02/12 ya no se reproduce. `.env` local actualizado. 697 tests en verde.
- G2 (MVP) marcado 🟢. Lanzada la oleada **E1** (EV1, EV2 y la parte automática de EV4).
