import { iniciales, nombreCompleto, resaltar } from './texto';

describe('texto', () => {
  it('saca las iniciales de las dos primeras palabras', () => {
    expect(iniciales('Pollería El Buen Sabor S.A.C.')).toBe('PE');
    expect(iniciales('  maría   quispe huamán')).toBe('MQ');
    expect(iniciales('Andina')).toBe('A');
  });

  it('arma el nombre completo sin espacios de más', () => {
    expect(
      nombreCompleto({ nombres: 'Wilmer', apellidoPaterno: 'Gómez', apellidoMaterno: 'Prado' }),
    ).toBe('Wilmer Gómez Prado');
    expect(
      nombreCompleto({ nombres: 'Ana', apellidoPaterno: 'Torres', apellidoMaterno: null }),
    ).toBe('Ana Torres');
    expect(
      nombreCompleto({ nombres: ' Ana ', apellidoPaterno: 'Torres', apellidoMaterno: '  ' }),
    ).toBe('Ana Torres');
  });

  it('resalta la coincidencia sin distinguir tildes ni mayúsculas', () => {
    expect(resaltar('Pollería Lima', 'polleria')).toEqual([
      { texto: 'Pollería', coincide: true },
      { texto: ' Lima', coincide: false },
    ]);
    expect(resaltar('20601234565', '1234')).toEqual([
      { texto: '2060', coincide: false },
      { texto: '1234', coincide: true },
      { texto: '565', coincide: false },
    ]);
  });

  it('devuelve el texto entero si no hay coincidencia o no se buscó nada', () => {
    expect(resaltar('Botica San Martín', 'xyz')).toEqual([
      { texto: 'Botica San Martín', coincide: false },
    ]);
    expect(resaltar('Botica San Martín', '  ')).toEqual([
      { texto: 'Botica San Martín', coincide: false },
    ]);
  });
});
