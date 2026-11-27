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

| Archivo           | Dueño | Contenido                                                                                                                                                                                                                  |
| :---------------- | :---- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `00-base.ts`      | B4    | 1 área, 3 zonas, 2 turnos (día, noche), 6 salas zona × turno y 1 usuario por rol con perfil                                                                                                                                |
| `05-brigada.ts`   | BE1   | Usuario de la brigada de emergencia (BRI001), sin sala de zona fija                                                                                                                                                        |
| `10-protocols.ts` | BE5   | Catálogo de protocolos (28)                                                                                                                                                                                                |
| `20-users.ts`     | BE12  | 14 usuarios de demostración más (19 en total): operarios, supervisores (uno por sala), HSE y brigada, con perfiles variados (tema, voz, modo silencio, anonimato, consentimientos, racha, insignias, vocabulario personal) |
| `30-vocab.ts`     | BE12  | 164 términos de minería y construcción del área (RNF-12), 89 con su tipo de riesgo                                                                                                                                         |
| `40-reports.ts`   | BE12  | 64 reportes de las últimas 4 semanas con bitácora, acciones correctivas, severidades ajustadas, provisionales, anónimos, 3 emergencias y reconocimientos                                                                   |
| `50-telemetry.ts` | BE12  | 247 eventos de telemetría anónimos (40 diálogos, triages del servidor y una auditoría de WER por grupo) para que el resumen de HU-26 no esté vacío                                                                         |
| `demo.ts`         | BE12  | No es un módulo: interruptor `SEED_DEMO` de los datos simulados (ver abajo)                                                                                                                                                |

Cada módulo debe ser **idempotente** (`upsert` por clave natural o por id fijo). Correr `npm run seed` dos veces no duplica ni cambia filas.

### Datos simulados (BE12, HU-22)

- **Reproducibles:** reportes y telemetría salen de un generador pseudoaleatorio con semilla fija (`createRng` en `40-reports.ts`), con ids fijos (`seed-r001`, `seed-r001-e1`, `seed-t0001`…). Las fechas son relativas a la medianoche de hoy, para que el dashboard muestre datos recientes; con `SEED_FECHA_REFERENCIA=2026-11-26T05:00:00Z` salen exactamente las mismas fechas siempre.
- **Estados con bitácora coherente:** BORRADOR → ENVIADO → RECIBIDO → EN_ATENCION → CERRADO, anulados por el autor (deshacer en 10 s) o por el supervisor (falsa alarma, duplicado) y emergencias que pasan directo a ENVIADO. Las notas usan los mismos textos que el backend (BE7, BE8). Ejemplo de la primera carga: ENVIADO 2, RECIBIDO 9, EN_ATENCION 14, ANULADO 8, CERRADO 31.
- **Para la analítica HSE:** 12 reportes con `severidadFinal` distinta de `severidadIA` (precisión de la IA), 9 provisionales (respaldo por reglas), 9 anónimos y 3 emergencias.
- **Interruptor `SEED_DEMO`:** `npm run seed` siempre carga los datos simulados. En los tests (Vitest) se omiten, porque las pruebas de los demás módulos cuentan filas exactas sobre la base mínima; `src/db/seed.test.ts` y `test/simulate.test.ts` los activan con `SEED_DEMO=1`. `SEED_DEMO=0 npm run seed` carga solo la base mínima.

### Usuarios de demostración

PIN público, solo datos simulados. Todos los nombres son ficticios. Rubén, Lucía y Jorge son las personas del informe PC2 §2.4.

| Código | Nombre                  | Rol        | Sala           | PIN  | Perfil                                                                |
| :----- | :---------------------- | :--------- | :------------- | :--- | :-------------------------------------------------------------------- |
| OP001  | Juan Quispe             | operario   | `zona-1-dia`   | 1111 | Valores por defecto                                                   |
| OP002  | Rubén Condori Mamani    | operario   | `zona-3-dia`   | 1002 | Operador de scoop; voz 0.9×, racha 5, 3 insignias, vocabulario propio |
| OP003  | Wilmer Ccahuana Huillca | operario   | `zona-2-dia`   | 1003 | Perforista de jumbo; tema sol directo, voz 1.2×                       |
| OP004  | Edith Apaza Quispe      | operario   | `zona-1-noche` | 1004 | Operadora de shotcrete; tema claro                                    |
| OP005  | Percy Huanca Laura      | operario   | `zona-2-noche` | 1005 | Ayudante de winche; modo silencio                                     |
| OP006  | Maribel Yupanqui Soto   | operario   | `zona-3-noche` | 1006 | Operaria de cargador; anónimo por defecto, voz 0.8×, sin emociones    |
| OP007  | Freddy Choque Ramos     | operario   | `zona-1-dia`   | 1007 | Maestro de obra; tema sol directo, voz 1.3×                           |
| OP008  | Yeny Mamani Cutipa      | operario   | `zona-2-dia`   | 1008 | Operadora de chancadora; tema claro                                   |
| SUP001 | Rosa Huamán             | supervisor | `zona-1-dia`   | 2222 | Valores por defecto                                                   |
| SUP002 | Lucía Paredes Rojas     | supervisor | `zona-3-dia`   | 2002 | Supervisora de turno; tema claro                                      |
| SUP003 | Hernán Villca Pari      | supervisor | `zona-2-dia`   | 2003 | Perforación y voladura                                                |
| SUP004 | Gladys Ticona Flores    | supervisor | `zona-1-noche` | 2004 | Sostenimiento                                                         |
| SUP005 | Teodoro Arce Vilca      | supervisor | `zona-2-noche` | 2005 | Izaje y servicios                                                     |
| SUP006 | Milagros Ccopa Luna     | supervisor | `zona-3-noche` | 2006 | Acarreo                                                               |
| HSE001 | Carlos Mendoza          | hse        | —              | 3333 | Valores por defecto                                                   |
| HSE002 | Jorge Salazar Cáceres   | hse        | —              | 3002 | Ingeniero HSE; tema claro                                             |
| BRI001 | Miguel Ccori            | brigada    | `room:brigada` | 5555 | Valores por defecto                                                   |
| BRI002 | Nelly Cusi Mayta        | brigada    | `room:brigada` | 5002 | Brigadista de rescate                                                 |
| ADM001 | Lucía Torres            | admin      | —              | 4444 | Soporte técnico (no es stakeholder)                                   |

El PIN se guarda con scrypt de `node:crypto` (`src/db/pin.ts`: `hashPin`, `verifyPin`).

## Simulador en vivo (`npm run simulate`, HU-22 criterio 2)

Con el servidor corriendo (`npm run dev`, por ejemplo con `LLM_PROVIDER=mock`), el simulador inicia sesión como 1 o 2 operarios de la sala (los del seed) y envía reportes realistas cada N segundos por la API real: `POST /api/reports/draft` + `/confirm` y, a veces, `POST /api/reports/emergency`. Sirve para mostrar el dashboard del supervisor sin una operación real.

```bash
npm run simulate                                   # zona-1-dia, cada 20 s, hasta Ctrl+C
npm run simulate -- --sala zona-3-dia --intervalo 10 --cantidad 5 --supervisor
```

| Opción              | Por defecto             | Qué hace                                                                                         |
| :------------------ | :---------------------- | :----------------------------------------------------------------------------------------------- |
| `--url`             | `http://localhost:3000` | Backend al que se conecta                                                                        |
| `--sala`            | `zona-1-dia`            | Sala destino (`zona-{1,2,3}-{dia,noche}`)                                                        |
| `--intervalo`       | `20`                    | Segundos entre reportes                                                                          |
| `--cantidad`        | sin límite              | Reportes a enviar; sin ella sigue hasta Ctrl+C                                                   |
| `--sin-emergencias` | —                       | Nunca envía emergencias (por defecto, ~1 de cada 8)                                              |
| `--supervisor`      | —                       | También inicia sesión como el supervisor de la sala, escucha la sala por Socket.IO y da el acuse |
| `--semilla`         | `22`                    | Semilla de las frases (reproducible)                                                             |

Imprime en español cada paso y termina limpio con Ctrl+C (espera los acuses pendientes y desconecta). La lógica está en `scripts/simulator.ts` y la prueba en `test/simulate.test.ts`.
