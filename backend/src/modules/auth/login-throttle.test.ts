import { describe, expect, it } from 'vitest';
import { createLoginThrottle, PIN_LOCK_MS, throttleKey } from './login-throttle';

describe('bloqueo del PIN (HU-01 criterio 3)', () => {
  it('bloquea al tercer fallo durante 1 minuto y luego devuelve los intentos', () => {
    let now = 1_000_000;
    const throttle = createLoginThrottle({ now: () => now });
    const key = throttleKey(' op001 ');
    expect(key).toBe('OP001');

    expect(throttle.fail(key)).toEqual({ locked: false, remaining: 2 });
    expect(throttle.fail(key)).toEqual({ locked: false, remaining: 1 });
    expect(throttle.fail(key)).toMatchObject({ locked: true, retryAfterMs: PIN_LOCK_MS });

    now += PIN_LOCK_MS - 1;
    expect(throttle.status(key)).toMatchObject({ locked: true, retryAfterMs: 1 });
    // Fallar durante la pausa no la alarga.
    expect(throttle.fail(key)).toMatchObject({ locked: true, retryAfterMs: 1 });

    now += 1;
    expect(throttle.status(key)).toEqual({ locked: false, remaining: 3 });
  });

  it('un login correcto limpia los fallos y los usuarios no se afectan entre sí', () => {
    const throttle = createLoginThrottle();
    throttle.fail('OP001');
    throttle.fail('OP001');
    expect(throttle.status('SUP001')).toEqual({ locked: false, remaining: 3 });
    throttle.reset('OP001');
    expect(throttle.status('OP001')).toEqual({ locked: false, remaining: 3 });
  });
});
