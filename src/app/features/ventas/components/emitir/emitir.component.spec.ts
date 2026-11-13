import { errorDocumento } from './emitir.component';

describe('errorDocumento', () => {
  it('valida RUC, DNI y otros documentos como la API', () => {
    expect(errorDocumento('6', '20131312955')).toBeNull();
    expect(errorDocumento('6', '20131312956')).toBe('El RUC debe tener 11 dígitos válidos.');
    expect(errorDocumento('1', '4567 8912')).toBeNull();
    expect(errorDocumento('1', '4567891')).toBe('El DNI debe tener 8 dígitos.');
    expect(errorDocumento('7', 'ab123')).toBeNull();
    expect(errorDocumento('6', '')).toBe('Escribe el RUC del cliente.');
  });
});
