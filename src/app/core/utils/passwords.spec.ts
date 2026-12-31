import { idempotencyNewPassword } from './passwords';

describe('idempotencyNewPassword', () => {
  it('devuelve un UUID v4 distinto cada vez', () => {
    const a = idempotencyNewPassword();
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(idempotencyNewPassword()).not.toBe(a);
  });

  it('funciona sin crypto.randomUUID (página sin HTTPS)', () => {
    const original = crypto.randomUUID;
    Object.defineProperty(crypto, 'randomUUID', { value: undefined, configurable: true });
    try {
      expect(idempotencyNewPassword()).toMatch(/^[0-9a-f-]{36}$/);
    } finally {
      Object.defineProperty(crypto, 'randomUUID', { value: original, configurable: true });
    }
  });
});
