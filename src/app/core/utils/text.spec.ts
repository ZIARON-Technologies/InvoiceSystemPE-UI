import { initial, fullName, highlight } from './text';

describe('text', () => {
  it('takes the initials of the first two words', () => {
    expect(initial('Pollería El Buen Sabor S.A.C.')).toBe('PE');
    expect(initial('  maría   quispe huamán')).toBe('MQ');
    expect(initial('Andina')).toBe('A');
  });

  it('builds the full name without extra spaces', () => {
    expect(
      fullName({ names: 'Wilmer', paternalSurname: 'Gómez', maternalSurname: 'Prado' }),
    ).toBe('Wilmer Gómez Prado');
    expect(
      fullName({ names: 'Ana', paternalSurname: 'Torres', maternalSurname: null }),
    ).toBe('Ana Torres');
    expect(
      fullName({ names: ' Ana ', paternalSurname: 'Torres', maternalSurname: '  ' }),
    ).toBe('Ana Torres');
  });

  it('highlights the match ignoring accents and case', () => {
    expect(highlight('Pollería Lima', 'polleria')).toEqual([
      { text: 'Pollería', matches: true },
      { text: ' Lima', matches: false },
    ]);
    expect(highlight('20601234565', '1234')).toEqual([
      { text: '2060', matches: false },
      { text: '1234', matches: true },
      { text: '565', matches: false },
    ]);
  });

  it('returns the whole text if there is no match or nothing was searched', () => {
    expect(highlight('Botica San Martín', 'xyz')).toEqual([
      { text: 'Botica San Martín', matches: false },
    ]);
    expect(highlight('Botica San Martín', '  ')).toEqual([
      { text: 'Botica San Martín', matches: false },
    ]);
  });
});
