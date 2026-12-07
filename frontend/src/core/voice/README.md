# core/voice – Voz core (nodo FE1)

Implementa las etapas 1, 3, 4 (reglas), 7 y 8 del pipeline VUI de la [guía de voz](../../../../documentation/desing/guia-de-voz.md) §1.

| Módulo                     | Qué hace                                                                                                                                                        |
| :------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SpeechInput` (`types.ts`) | Interfaz de captura _push-to-talk_: `start(handlers)`, `stop() → SpeechResult`, `abort()`.                                                                      |
| `WebSpeechInput`           | Web Speech API en `es-PE` (respaldo `es-ES`), parciales y finales, `getUserMedia` con AEC, supresión de ruido y AGC.                                            |
| `WhisperInput`             | `MediaRecorder` → `POST /api/stt` (campo `audio`). Sin parciales.                                                                                               |
| `createSpeechInput()`      | Elige Web Speech si existe; si no, Whisper; si no hay ninguno, `null` (la UI ofrece botones, P08).                                                              |
| `SpeechOutput`             | TTS 0.8×–1.3×, volumen, modo silencio (solo emite el evento `texto`), `cancel()` síncrono para el _barge-in_. Usar la instancia compartida `getSpeechOutput()`. |
| `CommandParser`            | _Intent router_ determinista y sin red (guía §2 y §8).                                                                                                          |
| `usePushToTalk`            | _Hook_ del botón: puntero, teclado (espacio/Enter) y teclas de volumen; _barge-in_, bip + vibración corta, descarte < 1 s.                                      |

Relacionados: `core/feedback` (vibración `corta`/`doble`/`larga` y bips WebAudio), `core/telemetry` (eventos anónimos a `POST /api/telemetry`) y `content/microcopy/backchannel.ts`.

## Uso mínimo (FE3)

```tsx
const output = getSpeechOutput();
const ptt = usePushToTalk({
  onRelease: () => void output.speak(pickBackchannel()), // ≤ 700 ms, sin backend
  onResult: ({ comando }) => {
    /* comando.intencion: emergencia | confirmar | repetir | negar | cancelar | corregir | … | texto_libre */
  },
});
return (
  <button {...ptt.bind}>
    {ptt.state === 'escuchando' ? 'Toca para terminar' : 'Toca para hablar'}
  </button>
);
```

El _hook_ reproduce el _backchannel_ solo si la UI lo pide en `onRelease`: para un comando corto ("sí", "cancelar") no hace falta, pero la intención aún no se conoce al soltar. Una opción razonable es decirlo siempre y cortarlo con `output.cancel()` cuando llegue el resultado.

## Limitaciones del navegador

- **Teclas de volumen (RF-03):** Chrome para Android y Safari en iOS no entregan `AudioVolumeUp`/`AudioVolumeDown` a las páginas web (el sistema las consume para el volumen). Funcionan en algunos navegadores de escritorio, en teclados con teclas multimedia y en una PWA envuelta en TWA/Capacitor. El _hook_ las escucha por si acaso; el botón en pantalla sigue siendo la vía principal.
- **Web Speech en Chrome** envía el audio a los servidores de Google: **sin red no transcribe** (`sin_red`). Los comandos se interpretan sin red, pero necesitan una transcripción. Firefox no implementa `SpeechRecognition` (se usa Whisper) y Safari la soporta con permisos aparte.
- **AEC y supresión de ruido:** el motor de Web Speech abre su propio micrófono. Se pasa la pista procesada con `start(track)` donde el navegador lo acepta (Chrome reciente); si no, las restricciones solo aseguran el permiso. En algunos Android el micrófono no se comparte: ante `audio-capture` se libera la pista y se reintenta.
- **Confianza:** Chrome entrega la confianza solo en los resultados finales y a veces vale 0; en ese caso `confianza` es `null` y un "sí" aislado se acepta.
- **Vibración:** Safari en iOS no implementa `navigator.vibrate`; la función devuelve `false` sin error. Por eso la vibración siempre acompaña a otra señal (RNF-02).
- **Audio:** los navegadores solo permiten sonido tras un gesto del usuario; el primer bip ocurre al presionar el botón, que ya es un gesto.
- **TTS:** algunos navegadores no disparan `onend` tras `cancel()`; `SpeechOutput.cancel()` resuelve la promesa pendiente por su cuenta.
