import { fragmentToken } from './links';

describe('fragmentToken', () => {
  it('lee el token del fragmento #token=…', () => {
    expect(fragmentToken('token=abc%2B123')).toBe('abc+123');
  });

  it('acepta el fragmento con el token solo', () => {
    expect(fragmentToken('abc123')).toBe('abc123');
  });

  it('sin fragmento o vacío no hay token', () => {
    expect(fragmentToken(null)).toBeNull();
    expect(fragmentToken('token=')).toBeNull();
  });
});
