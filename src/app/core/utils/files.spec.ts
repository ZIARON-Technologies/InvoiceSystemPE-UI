import { fileName } from './files';

describe('fileName', () => {
  it('uses the name from the API header', () => {
    expect(
      fileName(
        "attachment; filename=20131312955-01-F001-1.xml; filename*=UTF-8''20131312955-01-F001-1.xml",
        'x.xml',
      ),
    ).toBe('20131312955-01-F001-1.xml');
    expect(fileName('attachment; filename="R-1.zip"', 'x.zip')).toBe('R-1.zip');
  });

  it('uses the fallback if there is no header', () => {
    expect(fileName(null, 'comprobante.xml')).toBe('comprobante.xml');
  });
});
