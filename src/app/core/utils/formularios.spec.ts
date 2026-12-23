import { HttpErrorResponse } from '@angular/common/http';
import { FormArray, FormControl, FormGroup } from '@angular/forms';

import { aplicarErroresApi } from './formularios';

describe('aplicarErroresApi', () => {
  it.each(['items[0].cantidad', 'Items[0].Cantidad', '$.Items[0].Cantidad'])(
    'asigna al campo anidado el error recibido para %s',
    (campo) => {
      const cantidad = new FormControl(1);
      const formulario = new FormGroup({ items: new FormArray([new FormGroup({ cantidad })]) });
      const error = new HttpErrorResponse({
        status: 400,
        error: { errors: { [campo]: ['La cantidad no es válida.'] } },
      });

      expect(aplicarErroresApi(formulario, error)).toBe(true);
      expect(cantidad.errors?.['api']).toBe('La cantidad no es válida.');
      expect(cantidad.touched).toBe(true);
    },
  );
});
