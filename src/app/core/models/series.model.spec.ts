import { completeNumber } from './series.model';

describe('completeNumber', () => {
  it('pads the sequence number with zeros to 8 digits', () => {
    expect(completeNumber('F001', 1)).toBe('F001-00000001');
    expect(completeNumber('B001', 121)).toBe('B001-00000121');
  });
});
