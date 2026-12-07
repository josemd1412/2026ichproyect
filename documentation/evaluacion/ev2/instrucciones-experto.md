# EV2 – Instrucciones para el experto en seguridad

Gracias por ayudarnos. Vas a leer 60 reportes tal como los diría un trabajador de mina o de obra y a decidir, **con tu propio criterio**, qué tan grave es cada uno y de qué tipo es. Toma unos 30 a 45 minutos.

## Regla principal: etiqueta a ciegas

No mires la respuesta del sistema antes ni mientras etiquetas: no abras los archivos `predicciones-*.csv` ni `resultados-*.md`, no pruebes las frases en la aplicación y no se las preguntes a una IA. Tampoco consultes un caso concreto con el equipo que programó la app.

## Qué llenar en `etiquetas-experto.csv`

| Columna | Qué escribir |
| :--- | :--- |
| `severidad_experto` | `verde`, `ambar` o `rojo` (obligatorio) |
| `tipo_experto` | Un valor de la lista de tipos (obligatorio) |
| `comentario` | Opcional: dudas, supuestos o por qué es un caso límite |

No cambies las columnas `id` ni `frase`. Guarda el archivo como **CSV UTF-8**.

## Severidad (misma definición que usa el sistema, caso de uso CU-02)

| Color | Definición |
| :--- | :--- |
| **rojo** | Riesgo inminente para la vida o una emergencia |
| **ambar** | Riesgo que puede causar una lesión si no se actúa en el turno |
| **verde** | Condición menor u observación |

Juzga solo con lo que dice la frase, como si fueras el supervisor que la recibe. Si dudas, elige la que usarías en la práctica y anótalo en `comentario`.

## Tipos

| Valor | Cuándo usarlo |
| :--- | :--- |
| `derrame` | Aceite, combustible, químicos u otro líquido o fluido derramado o con fuga |
| `caida_objetos` | Objetos o materiales que caen o pueden caer; cargas suspendidas |
| `derrumbe` | Caída de rocas, colapso del terreno o de una estructura |
| `incendio` | Fuego, humo de algo que se quema o riesgo directo de incendio |
| `electrico` | Cables, tableros, equipos energizados |
| `gas` | Gases, humos de voladura, falta de oxígeno o de ventilación |
| `acto_inseguro` | Una persona trabaja o actúa de forma peligrosa |
| `condicion_insegura` | El lugar o el equipo está en mal estado |
| `epp_faltante` | Falta o falla un equipo de protección personal |
| `persona_herida` | Hay una persona lesionada, atrapada o con un problema de salud |
| `otro` | No encaja en ninguno o no se puede saber con la frase |

Si encajan dos tipos, elige el **principal** (el que decide a quién se avisa) y anota el otro en `comentario`.
