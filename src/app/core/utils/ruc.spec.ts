import { validRuc } from './ruc';

describe('validRuc', () => {
  it('accepts a RUC with a correct check digit', () => {
    expect(validRuc('20131312955')).toBe(true);
    expect(validRuc('10123456781')).toBe(true);
  });

  it('rejects a wrong check digit, prefix or length', () => {
    expect(validRuc('20131312956')).toBe(false);
    expect(validRuc('30131312955')).toBe(false);
    expect(validRuc('2013131295')).toBe(false);
    expect(validRuc('')).toBe(false);
  });
});
