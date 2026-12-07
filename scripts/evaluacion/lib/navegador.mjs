// @ts-check
/* global window, document -- se usan dentro del navegador */
/**
 * Chromium del sistema con `puppeteer-core`, sesión inyectada en `localStorage` y la voz simulada de
 * `scripts/capturas/voz-simulada.js` (Chromium *headless* no tiene micrófono ni motor de voz).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import puppeteer from 'puppeteer-core';
import { RAIZ, espera, sesionPersistida } from './entorno.mjs';

export const CHROMIUM = process.env['CHROMIUM_PATH'] ?? '/usr/bin/chromium';
export const CELULAR = { width: 360, height: 780, isMobile: true, hasTouch: true };
const VOZ = readFileSync(join(RAIZ, 'scripts', 'capturas', 'voz-simulada.js'), 'utf8');

export function abrirNavegador(args = []) {
  return puppeteer.launch({
    executablePath: CHROMIUM,
    headless: true,
    args: ['--no-sandbox', '--lang=es-PE', '--autoplay-policy=no-user-gesture-required', ...args],
  });
}

/** Pestaña con la voz simulada y la sesión dada (se escribe una sola vez por pestaña). */
export async function nuevaPagina(contexto, sesion, viewport = CELULAR) {
  const page = await contexto.newPage();
  await page.setViewport(viewport);
  await page.evaluateOnNewDocument(VOZ);
  // La voz simulada ofrece una voz falsa que el `SpeechSynthesisUtterance` real rechaza (y la app
  // entonces no llega a `speak`). Con un `Utterance` igual de simulado el TTS "suena" 300 ms.
  await page.evaluateOnNewDocument(() => {
    window.SpeechSynthesisUtterance = /** @type {any} */ (
      class {
        constructor(texto) {
          this.text = texto;
        }
      }
    );
  });
  await page.evaluateOnNewDocument((valor) => {
    if (!sessionStorage.getItem('eval.sesion')) {
      localStorage.setItem('safemine.session', valor);
      sessionStorage.setItem('eval.sesion', '1');
    }
  }, sesionPersistida(sesion));
  return page;
}

export const pantalla = (page, id, timeout = 10_000) =>
  page.waitForSelector(`[data-screen="${id}"]`, { timeout });

/** Toca el botón, "dice" la frase (voz simulada) y lo vuelve a tocar. */
export async function dictar(page, texto) {
  await page.evaluate((t) => window.__capturas.decir(t), texto);
  await page.waitForSelector('.sm-talk', { timeout: 10_000 });
  await page.click('.sm-talk');
  await espera(1600);
  await page.click('.sm-talk');
}

export function tocarBoton(page, texto) {
  return page.evaluate((t) => {
    const boton = [...document.querySelectorAll('button')].find(
      (el) => el.textContent?.trim().includes(t) && !el.disabled,
    );
    boton?.click();
    return Boolean(boton);
  }, texto);
}
