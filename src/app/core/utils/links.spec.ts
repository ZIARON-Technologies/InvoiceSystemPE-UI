import { fragmentToken } from './links';

describe('fragmentToken', () => {
  it('reads the token from the #token=… fragment', () => {
    expect(fragmentToken('token=abc%2B123')).toBe('abc+123');
  });

  it('accepts a fragment with only the token', () => {
    expect(fragmentToken('abc123')).toBe('abc123');
  });

  it('without a fragment or with an empty one there is no token', () => {
    expect(fragmentToken(null)).toBeNull();
    expect(fragmentToken('token=')).toBeNull();
  });
});
