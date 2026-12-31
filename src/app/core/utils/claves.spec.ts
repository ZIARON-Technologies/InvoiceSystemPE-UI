import { nuevaClaveIdempotencia } from './claves';

describe('nuevaClaveIdempotencia', () => {
  it('devuelve un UUID v4 distinto cada vez', () => {
    const a = nuevaClaveIdempotencia();
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(nuevaClaveIdempotencia()).not.toBe(a);
  });

  it('funciona sin crypto.randomUUID (página sin HTTPS)', () => {
    const original = crypto.randomUUID;
    Object.defineProperty(crypto, 'randomUUID', { value: undefined, configurable: true });
    try {
      expect(nuevaClaveIdempotencia()).toMatch(/^[0-9a-f-]{36}$/);
    } finally {
      Object.defineProperty(crypto, 'randomUUID', { value: original, configurable: true });
    }
  });
});
