import { idempotencyNewPassword } from './passwords';

describe('idempotencyNewPassword', () => {
  it('returns a different UUID v4 each time', () => {
    const a = idempotencyNewPassword();
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(idempotencyNewPassword()).not.toBe(a);
  });

  it('works without crypto.randomUUID (page without HTTPS)', () => {
    const original = crypto.randomUUID;
    Object.defineProperty(crypto, 'randomUUID', { value: undefined, configurable: true });
    try {
      expect(idempotencyNewPassword()).toMatch(/^[0-9a-f-]{36}$/);
    } finally {
      Object.defineProperty(crypto, 'randomUUID', { value: original, configurable: true });
    }
  });
});
