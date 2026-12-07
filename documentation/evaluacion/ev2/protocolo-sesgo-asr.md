# EV2 – Protocolo de la auditoría de sesgo del reconocimiento de voz (RNF-20)

**Objetivo:** comprobar que el reconocimiento de voz no funciona peor según el acento o el género. **Criterio:** la diferencia de WER entre grupos es ≤ 5 puntos porcentuales (p.p.).

$$WER = \frac{\text{sustituciones} + \text{borrados} + \text{inserciones}}{\text{palabras de la frase de referencia}}$$

## 1. Hablantes

| Región donde aprendió a hablar | Mujeres | Hombres |
| :--- | :---: | :---: |
| Costa | 2 | 2 |
| Sierra | 2 | 2 |
| Selva | 2 | 2 |

Son 12 personas adultas. Si no se consiguen, el mínimo es 1 por casilla (6 personas) y el informe debe decirlo. Cada persona declara su región y su género. Se anota con un código (`H01`, `H02`…), nunca con su nombre.

## 2. Consentimiento (se lee antes de empezar)

> Vamos a medir qué tan bien la aplicación entiende distintas formas de hablar. Se evalúa la aplicación, no a ti. Vas a leer 20 frases en un celular, unos 10 minutos. Para convertir la voz en texto, el navegador envía el audio a su proveedor (por ejemplo, Google en Chrome). Nosotros no grabamos ni guardamos el audio. Guardamos el texto reconocido, tu región, tu género y un código sin tu nombre. Participar es voluntario: puedes parar cuando quieras y pedir que borremos tus datos (Ley N.° 29733).
> ¿Aceptas participar?

Sin un "sí" claro, no se registra nada. La relación entre nombres y códigos, si hace falta para borrar datos, se guarda fuera del repositorio.

## 3. Condiciones (iguales para todos)

- El mismo celular Android, el mismo navegador y la misma versión de la aplicación.
- El mismo lugar y la misma distancia al micrófono (unos 30 cm).
- Un solo nivel de ruido para toda la auditoría: silencio, o ruido grabado de maquinaria. No se mezclan en la comparación.
- Conexión a internet estable.
- La persona hace una frase de práctica y luego lee las 20 en orden aleatorio. Un solo intento por frase; solo se repite si hubo un fallo ajeno al reconocimiento (llamada, micrófono sin permiso).
- Usar una base de datos de prueba: cada frase crea un reporte.

## 4. Frases

Las 20 frases de [`frases.csv`](frases.csv) con estos identificadores, elegidas por su jerga y porque no usan la palabra "emergencia":

`EV2-01, 04, 06, 07, 08, 09, 11, 16, 17, 22, 23, 29, 30, 35, 36, 39, 42, 50, 51, 56`

La referencia es la frase tal como está en el archivo (los números de zona van en cifras).

## 5. Registro

Después de enviar cada reporte, copiar el texto reconocido **tal cual**: el supervisor lo ve completo en el detalle del reporte (S03). Si se pidió la zona u otro dato, se copia solo lo dicho en la primera intervención.

Llenar una fila por frase en [`asr-muestras.csv`](asr-muestras.csv):

| Columna | Valor |
| :--- | :--- |
| `hablante` | `H01`… |
| `region` | `costa`, `sierra` o `selva` |
| `genero` | `f` o `m` |
| `frase_id` | `EV2-01`… |
| `referencia` | La frase leída |
| `hipotesis` | Lo que reconoció la aplicación, sin corregir (vacío si no entendió nada) |
| `motor` | `webspeech` o `whisper` |
| `ruido` | `silencio` o el nivel usado |
| `observacion` | Incidencias |

Única corrección permitida: si el reconocedor escribió un número con letras ("zona dos"), pasarlo a cifra y anotarlo en `observacion`, para no contar como error una diferencia de formato.

## 6. Cálculo

```bash
npm run eval:wer-grupos
```

Promedia el WER de las muestras de cada grupo (la misma fórmula y normalización que la telemetría: sin mayúsculas, tildes ni puntuación) y muestra la brecha (máximo − mínimo) **por región**, **por género** y por la combinación de ambos. Las dos primeras deciden el criterio de RNF-20; la combinada es informativa porque cada casilla tiene pocas personas. Si falta un grupo, no concluye.

## 7. Alternativa: registrar con la telemetría (`werMuestra`)

La aplicación no tiene pantalla para sesiones de auditoría, así que los eventos se envían a mano. El servidor calcula el WER y descarta los textos.

```bash
TOKEN=$(curl -s localhost:3000/api/auth/pin -H 'content-type: application/json' \
  -d '{"userId":"OP001","pin":"1111"}' | node -pe 'JSON.parse(require("fs").readFileSync(0)).token')

curl -s localhost:3000/api/telemetry -H "authorization: Bearer $TOKEN" \
  -H 'content-type: application/json' -d '{
    "sesionAnonima": "auditoria-H01", "reportId": null, "etapa": "asr", "fallo": false,
    "latenciaMs": 0, "turno": 1, "confianza": null, "grupoAuditoria": "sierra",
    "werMuestra": { "referencia": "frase leída", "hipotesis": "texto reconocido" },
    "en": "2026-12-10T15:00:00Z" }'
```

`GET /api/telemetry/summary` (rol HSE o admin) devuelve `werPorGrupo` y `equidadWer.brechaPp`. Como solo admite una etiqueta por evento, para comparar región y género hay que usar periodos o envíos separados. Por eso el CSV es la opción recomendada. `latenciaMs: 0` es un relleno: no usar esas sesiones para medir latencias.

## 8. Qué se reporta

Número de hablantes y muestras por grupo, condiciones, WER por grupo, brecha y si cumple. Con pocas personas, 5 p.p. puede deberse al azar: se reporta como indicio, no como prueba. Si no cumple, se registra como problema con su severidad (plan de evaluación §4) y se listan las palabras que más fallan.
