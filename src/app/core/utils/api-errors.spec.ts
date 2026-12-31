import { HttpErrorResponse } from '@angular/common/http';

import { errorMessage } from './api-errors';

describe('errorMessage', () => {
  it('shows the trace identifier without revealing internal details', () => {
    const error = new HttpErrorResponse({
      status: 500,
      error: { title: 'Detalle interno', traceId: '0HNABC:0001' },
    });

    expect(errorMessage(error)).toBe(
      'Algo salió mal. Intenta de nuevo. Código de seguimiento: 0HNABC:0001',
    );
  });

  it('ignores invalid identifiers and keeps the safe message', () => {
    const error = new HttpErrorResponse({ status: 500, error: { traceId: '<script>' } });

    expect(errorMessage(error)).toBe('Algo salió mal. Intenta de nuevo.');
  });
});
