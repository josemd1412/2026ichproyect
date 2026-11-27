/**
 * Hash y verificación del PIN de 4 dígitos con scrypt de `node:crypto` (sin dependencias extra).
 *
 * Formato guardado en `User.pinHash`: `scrypt$N$r$p$saltHex$hashHex`. Los parámetros viajan con el
 * hash, así que se pueden endurecer después sin invalidar los PIN existentes.
 * El seed (B4) lo usa para crear usuarios y el módulo auth (BE1) para validar el login.
 */
import { randomBytes, scrypt as scryptCb, timingSafeEqual, type ScryptOptions } from 'node:crypto';

const N = 16384;
const R = 8;
const P = 1;
const KEY_LENGTH = 32;
const SALT_BYTES = 16;

function scrypt(
  pin: string,
  salt: Buffer,
  keyLength: number,
  options: ScryptOptions,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCb(pin, salt, keyLength, options, (err, key) => (err ? reject(err) : resolve(key)));
  });
}

/** Devuelve el hash del PIN en el formato `scrypt$N$r$p$salt$hash`. */
export async function hashPin(pin: string): Promise<string> {
  const salt = randomBytes(SALT_BYTES);
  const key = await scrypt(pin, salt, KEY_LENGTH, { N, r: R, p: P });
  return ['scrypt', N, R, P, salt.toString('hex'), key.toString('hex')].join('$');
}

/** Compara un PIN con un hash guardado en tiempo constante. Un hash mal formado devuelve `false`. */
export async function verifyPin(pin: string, stored: string): Promise<boolean> {
  const [algo, n, r, p, saltHex, hashHex] = stored.split('$');
  if (algo !== 'scrypt' || !n || !r || !p || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, 'hex');
  const key = await scrypt(pin, Buffer.from(saltHex, 'hex'), expected.length, {
    N: Number(n),
    r: Number(r),
    p: Number(p),
  });
  return key.length === expected.length && timingSafeEqual(key, expected);
}
