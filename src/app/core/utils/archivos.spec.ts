import { nombreDeArchivo } from './archivos';

describe('nombreDeArchivo', () => {
  it('usa el nombre de la cabecera de la API', () => {
    expect(
      nombreDeArchivo(
        "attachment; filename=20131312955-01-F001-1.xml; filename*=UTF-8''20131312955-01-F001-1.xml",
        'x.xml',
      ),
    ).toBe('20131312955-01-F001-1.xml');
    expect(nombreDeArchivo('attachment; filename="R-1.zip"', 'x.zip')).toBe('R-1.zip');
  });

  it('usa el de respaldo si no hay cabecera', () => {
    expect(nombreDeArchivo(null, 'comprobante.xml')).toBe('comprobante.xml');
  });
});
