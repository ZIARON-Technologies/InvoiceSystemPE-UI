import { validRuc } from './ruc';

describe('validRuc', () => {
  it('acepta RUC con dígito verificador correcto', () => {
    expect(validRuc('20131312955')).toBe(true);
    expect(validRuc('10123456781')).toBe(true);
  });

  it('rechaza dígito, prefijo o largo incorrectos', () => {
    expect(validRuc('20131312956')).toBe(false);
    expect(validRuc('30131312955')).toBe(false);
    expect(validRuc('2013131295')).toBe(false);
    expect(validRuc('')).toBe(false);
  });
});
