import { tokenDelFragmento } from './enlaces';

describe('tokenDelFragmento', () => {
  it('lee el token del fragmento #token=…', () => {
    expect(tokenDelFragmento('token=abc%2B123')).toBe('abc+123');
  });

  it('acepta el fragmento con el token solo', () => {
    expect(tokenDelFragmento('abc123')).toBe('abc123');
  });

  it('sin fragmento o vacío no hay token', () => {
    expect(tokenDelFragmento(null)).toBeNull();
    expect(tokenDelFragmento('token=')).toBeNull();
  });
});
