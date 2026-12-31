import { startSteps } from './start-steps.component';

describe('pasos del inicio', () => {
  it('marca los hechos, el actual, lo dejado para después y lo pendiente', () => {
    expect(startSteps(3, [2]).map((p) => p.status)).toEqual([
      'hecho',
      'hecho',
      'omitido',
      'current',
    ]);
  });

  it('al agregar otra empresa no muestra el paso de la cuenta', () => {
    const steps = startSteps(1, [], 1);
    expect(steps.map((p) => p.title)).toEqual(['Tu empresa', 'Series', 'Certificado digital']);
    expect(steps[0].status).toBe('current');
  });

  it('al terminar, todo lo no omitido queda hecho', () => {
    expect(startSteps(4, [3]).map((p) => p.status)).toEqual([
      'hecho',
      'hecho',
      'hecho',
      'omitido',
    ]);
  });
});
