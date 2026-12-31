import { HttpErrorResponse } from '@angular/common/http';

import { errorMessage } from './api-errors';

describe('errorMessage', () => {
  it('muestra el identificador de seguimiento sin revelar detalles internos', () => {
    const error = new HttpErrorResponse({
      status: 500,
      error: { title: 'Detalle interno', traceId: '0HNABC:0001' },
    });

    expect(errorMessage(error)).toBe(
      'Algo salió mal. Intenta de nuevo. Código de seguimiento: 0HNABC:0001',
    );
  });

  it('ignora identificadores no válidos y mantiene el mensaje de seguridad', () => {
    const error = new HttpErrorResponse({ status: 500, error: { traceId: '<script>' } });

    expect(errorMessage(error)).toBe('Algo salió mal. Intenta de nuevo.');
  });
});
