import { completeNumber } from './series.model';

describe('completeNumber', () => {
  it('completa el correlativo con ceros hasta 8 dígitos', () => {
    expect(completeNumber('F001', 1)).toBe('F001-00000001');
    expect(completeNumber('B001', 121)).toBe('B001-00000121');
  });
});
