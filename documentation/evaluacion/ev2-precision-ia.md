# EV2 – Precisión de la IA y sesgo del reconocimiento de voz

**Estado: pendiente.** La herramienta está lista. Faltan las etiquetas del experto en seguridad y las muestras de hablantes reales. Todavía no hay cifras de precisión ni de WER.

| Parte | Meta (grafo §3.6) | Estado |
| :--- | :--- | :--- |
| Coincidencia de severidad con el experto (RF-06) | ≥ 80 % | Pendiente de etiquetas |
| Brecha de WER entre grupos (RNF-20) | ≤ 5 p.p. | Pendiente de hablantes |

## Método

- **Set:** 60 reportes hablados de mina y obra ([`ev2/frases.csv`](ev2/frases.csv)), distintos de las 30 frases con las que se escribió el clasificador por reglas.
- **Referencia:** un experto en seguridad etiqueta severidad (definiciones del CU-02) y tipo, sin ver la salida del sistema ([instrucciones](ev2/instrucciones-experto.md)).
- **Sistema:** cada frase pasa por la función `triage` del backend, con su red de seguridad, las zonas y el vocabulario de la demo. No usa la base de datos: el protocolo se omite porque no cambia la severidad ni el tipo.
- **Medidas:** coincidencia de severidad y de tipo, matriz de confusión 3×3 y **errores peligrosos** (el experto dice rojo y el sistema dice verde o ámbar). Los errores peligrosos se revisan uno por uno, aunque se cumpla el 80 %.

| Proveedor | Qué mide |
| :--- | :--- |
| `ollama` | El modelo de IA local. Es el resultado que responde a la meta |
| `reglas` | El respaldo cuando el LLM no está (también el modo sin conexión) |
| `mock` | La heurística de demostración y pruebas. Solo comprueba que la herramienta funciona; no es una IA |

## Cómo completar

1. Entregar al experto `instrucciones-experto.md` y `etiquetas-experto.csv`, **sin** los archivos de predicciones.
2. Guardar la hoja llena en `documentation/evaluacion/ev2/etiquetas-experto.csv`.
3. Con Ollama activo y sin otras mediciones en la máquina:

```bash
npm run eval:precision -- --proveedor ollama
npm run eval:precision -- --proveedor reglas
```

   Usa `LLM_MODEL`, `OLLAMA_URL` y `LLM_TIMEOUT_MS` del `.env` (15 s si no se define). Genera `ev2/predicciones-<proveedor>.csv` y, con la hoja completa, `ev2/resultados-<proveedor>.md`. Si falta una sola etiqueta, no calcula nada.
4. Comprobar en la salida cuántas frases respondió el respaldo por reglas: si son muchas, la cifra de `ollama` no representa al modelo.
5. Para el sesgo del ASR, seguir [`ev2/protocolo-sesgo-asr.md`](ev2/protocolo-sesgo-asr.md) y correr `npm run eval:wer-grupos`.
6. Anotar aquí los resultados y pasar los problemas encontrados a EV5.

## Limitaciones

- Las frases las redactó un agente de IA que conocía el diccionario de las reglas. Conviene que alguien del rubro revise que suenen reales. No se deben cambiar después de ver las predicciones.
- Un solo experto: no se mide el acuerdo entre evaluadores. Si hay un segundo experto, que etiquete una copia de la hoja.
- Las frases se evalúan como texto: los errores del reconocimiento de voz se miden aparte.
- La distribución de tipos y severidades del set no es la de una operación real.
