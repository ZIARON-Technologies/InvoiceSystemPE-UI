import { pasosInicio } from './pasos-inicio.component';

describe('pasos del inicio', () => {
  it('marca los hechos, el actual, lo dejado para después y lo pendiente', () => {
    expect(pasosInicio(3, [2]).map((p) => p.estado)).toEqual([
      'hecho',
      'hecho',
      'omitido',
      'actual',
    ]);
  });

  it('al agregar otra empresa no muestra el paso de la cuenta', () => {
    const pasos = pasosInicio(1, [], 1);
    expect(pasos.map((p) => p.titulo)).toEqual(['Tu empresa', 'Series', 'Certificado digital']);
    expect(pasos[0].estado).toBe('actual');
  });

  it('al terminar, todo lo no omitido queda hecho', () => {
    expect(pasosInicio(4, [3]).map((p) => p.estado)).toEqual([
      'hecho',
      'hecho',
      'hecho',
      'omitido',
    ]);
  });
});
