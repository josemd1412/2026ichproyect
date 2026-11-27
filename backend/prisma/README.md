# Base de datos (Prisma 7 + SQLite)

Esquema completo del modelo de datos de `documentation/desing/arquitectura.md` §7 (nodo B4). B4 es el único dueño de `schema.prisma`; cualquier cambio lo serializa el orquestador (grafo §4.3).

## Cómo está configurado Prisma 7

| Pieza                   | Dónde                                             | Nota                                                                                                                                                                         |
| :---------------------- | :------------------------------------------------ | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Configuración de la CLI | `backend/prisma.config.ts`                        | En Prisma 7 la URL ya no va en el esquema. Declara esquema, migraciones, comando de seed y `DATABASE_URL`.                                                                   |
| Generador               | `generator client { provider = "prisma-client" }` | Genera TypeScript ESM en `backend/src/db/generated/` (ignorado por git; se regenera en `postinstall`, `build` y `typecheck`).                                                |
| Driver adapter          | `@prisma/adapter-better-sqlite3`                  | Prisma 7 lo exige. El cliente se crea en `backend/src/db/client.ts`.                                                                                                         |
| `DATABASE_URL`          | `.env` de la raíz (por defecto `file:./dev.db`)   | Una ruta relativa se resuelve contra `backend/` (`src/db/database-url.ts`), igual para la CLI y para el cliente. El `.env` se carga con `process.loadEnvFile`, sin `dotenv`. |

## Scripts (`backend/package.json`)

- `npm run db:migrate`: `prisma migrate dev` (crea o aplica migraciones en desarrollo).
- `npm run db:deploy`: `prisma migrate deploy` (aplica las migraciones existentes, sin crear nuevas).
- `npm run db:generate`: regenera el cliente. **Prisma 7 no lo hace solo tras `migrate dev`.**
- `npm run db:seed` (o `npm run seed` desde la raíz): ejecuta el seed.

## Decisiones

- **Json para listas y objetos** (`insignias`, `emociones`, `horasUso`, `consentimientos`, `pasosInmediatos`). Prisma soporta `Json` en SQLite desde la 6.2 (se guarda como TEXT) y en PostgreSQL es JSONB, así que el código no cambia al migrar (D5). El cliente devuelve directamente el arreglo u objeto, sin `JSON.parse`.
- **Error conocido de Prisma 7.10.1:** al generar una migración SQLite, los valores por defecto de las columnas Json salen sin comillas (corchetes o llaves sueltos), y SQLite los rechaza. Si una migración nueva toca esas tablas, créala con `prisma migrate dev --create-only`, pon esos valores entre comillas simples (`'[]'`, `'{}'`) y luego aplícala. Un test (`src/db/seed.test.ts`) falla si alguna migración conserva el error.
- **Rol `brigada`** (BE1, migración `add_brigada_role`): en SQLite la migración no tiene sentencias, porque los enums se guardan como TEXT; queda registrada para que el historial coincida con el esquema.
- **Enums** (`Role`, `Severity`, `ReportStatus`, `ActionStatus`, `Theme`) con los mismos valores que `@safemine/shared`. SQLite no los valida en la base; los valida Prisma Client.
- **Los reportes no se borran** (RNF-08): todas las relaciones hacia `Report` usan `onDelete: Restrict`; se anulan con el estado `ANULADO`.
- **Telemetría sin datos personales:** `TelemetryEvent` no tiene `userId` (RNF-09).

## Seed

`seed/index.ts` es un orquestador: ejecuta en orden alfabético cada archivo `seed/NN-nombre.ts` que exporte por defecto un `SeedModule` (`seed/types.ts`). No hay que editarlo para agregar datos.

| Archivo            | Dueño | Contenido                                                                                   |
| :----------------- | :---- | :------------------------------------------------------------------------------------------ |
| `00-base.ts`       | B4    | 1 área, 3 zonas, 2 turnos (día, noche), 6 salas zona × turno y 1 usuario por rol con perfil |
| `05-brigada.ts`    | BE1   | Usuario de la brigada de emergencia (BRI001), sin sala de zona fija                         |
| `10-protocols.ts`  | BE5   | Catálogo de protocolos                                                                      |
| `20-…ts`, `30-…ts` | BE12  | Vocabulario, reportes simulados (≥ 60), reconocimientos, etc.                               |

Cada módulo debe ser **idempotente** (`upsert` por clave natural). Usuarios de demostración (PIN público, solo datos simulados):

| Código | Rol        | PIN  |
| :----- | :--------- | :--- |
| OP001  | operario   | 1111 |
| SUP001 | supervisor | 2222 |
| HSE001 | hse        | 3333 |
| ADM001 | admin      | 4444 |
| BRI001 | brigada    | 5555 |

El PIN se guarda con scrypt de `node:crypto` (`src/db/pin.ts`: `hashPin`, `verifyPin`).
