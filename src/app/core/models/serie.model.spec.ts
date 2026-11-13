import { numeroCompleto } from './serie.model';

describe('numeroCompleto', () => {
  it('completa el correlativo con ceros hasta 8 dígitos', () => {
    expect(numeroCompleto('F001', 1)).toBe('F001-00000001');
    expect(numeroCompleto('B001', 121)).toBe('B001-00000121');
  });
});
