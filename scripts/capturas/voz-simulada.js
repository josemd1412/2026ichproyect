/**
 * Voz simulada para las capturas (PQ1). Se inyecta en cada página con `evaluateOnNewDocument`,
 * antes que el código de la app. Chromium *headless* no tiene micrófono ni motor de voz, así que:
 *
 * - `SpeechRecognition` / `webkitSpeechRecognition` falso: al presionar "Mantén para hablar" la
 *   app lo arranca como al motor real; entrega la frase de `window.__capturas.decir(texto)` palabra
 *   por palabra como resultados **parciales** (cada 150 ms) y, al soltar el botón (`stop()`), la
 *   frase completa como resultado **final**. El resto del flujo (comandos, triage del backend con
 *   el proveedor mock, semáforo, envío) es el real.
 * - `getUserMedia` devuelve un `MediaStream` vacío (la app sigue sin pista, como en Android).
 * - `speechSynthesis` falso y silencioso: cada frase "termina" a los 300 ms. Con
 *   `__capturas.retenerVoz(true)` las frases no terminan nunca (el asistente sigue hablando), lo
 *   que permite fotografiar P04 antes del envío implícito de un reporte verde.
 *
 * No modifica el código de la aplicación.
 */
(() => {
  const estado = { texto: '', retener: false };

  class ReconocimientoSimulado {
    constructor() {
      this.lang = 'es-PE';
      this.continuous = true;
      this.interimResults = true;
      this.maxAlternatives = 1;
      this.onresult = null;
      this.onerror = null;
      this.onend = null;
      this.onstart = null;
      this._timer = null;
      this._dicho = 0;
      this._palabras = [];
      this._terminado = false;
    }

    _emitir(texto, isFinal) {
      const resultado = { isFinal, length: 1, 0: { transcript: texto, confidence: 0.92 } };
      this.onresult?.({ resultIndex: 0, results: { length: 1, 0: resultado } });
    }

    start() {
      this._palabras = estado.texto.split(/\s+/).filter(Boolean);
      this._dicho = 0;
      setTimeout(() => this.onstart?.(), 0);
      this._timer = setInterval(() => {
        if (this._dicho >= this._palabras.length) return;
        this._dicho += 1;
        this._emitir(this._palabras.slice(0, this._dicho).join(' '), false);
      }, 150);
    }

    _terminar(final) {
      if (this._terminado) return;
      this._terminado = true;
      clearInterval(this._timer);
      if (final && this._palabras.length > 0) this._emitir(this._palabras.join(' '), true);
      setTimeout(() => this.onend?.(), 0);
    }

    stop() {
      this._terminar(true);
    }

    abort() {
      this._terminar(false);
    }
  }

  window.SpeechRecognition = ReconocimientoSimulado;
  window.webkitSpeechRecognition = ReconocimientoSimulado;

  if (navigator.mediaDevices) {
    navigator.mediaDevices.getUserMedia = async () => new MediaStream();
  }

  const voces = [
    {
      name: 'Voz simulada (es-PE)',
      lang: 'es-PE',
      default: true,
      localService: true,
      voiceURI: 'sim-es-PE',
    },
  ];
  /** @type {Set<any>} */
  const enCurso = new Set();
  const sintesis = {
    speaking: false,
    pending: false,
    paused: false,
    onvoiceschanged: null,
    getVoices: () => voces,
    speak(u) {
      enCurso.add(u);
      sintesis.speaking = true;
      setTimeout(() => u.onstart?.(new Event('start')), 0);
      if (!estado.retener) {
        setTimeout(() => {
          if (!enCurso.delete(u)) return;
          sintesis.speaking = enCurso.size > 0;
          u.onend?.(new Event('end'));
        }, 300);
      }
    },
    cancel() {
      const pendientes = [...enCurso];
      enCurso.clear();
      sintesis.speaking = false;
      for (const u of pendientes) u.onend?.(new Event('end'));
    },
    pause() {},
    resume() {},
    addEventListener() {},
    removeEventListener() {},
  };
  Object.defineProperty(window, 'speechSynthesis', { value: sintesis, configurable: true });

  window.__capturas = {
    decir(texto) {
      estado.texto = texto;
    },
    retenerVoz(valor) {
      estado.retener = Boolean(valor);
    },
    cancelarVoz() {
      estado.texto = '';
    },
  };
})();
