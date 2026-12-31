import { initial, fullName, highlight } from './text';

describe('text', () => {
  it('saca las iniciales de las dos primeras palabras', () => {
    expect(initial('Pollería El Buen Sabor S.A.C.')).toBe('PE');
    expect(initial('  maría   quispe huamán')).toBe('MQ');
    expect(initial('Andina')).toBe('A');
  });

  it('arma el nombre completo sin espacios de más', () => {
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

  it('resalta la coincidencia sin distinguir tildes ni mayúsculas', () => {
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

  it('devuelve el texto entero si no hay coincidencia o no se buscó nada', () => {
    expect(highlight('Botica San Martín', 'xyz')).toEqual([
      { text: 'Botica San Martín', matches: false },
    ]);
    expect(highlight('Botica San Martín', '  ')).toEqual([
      { text: 'Botica San Martín', matches: false },
    ]);
  });
});
