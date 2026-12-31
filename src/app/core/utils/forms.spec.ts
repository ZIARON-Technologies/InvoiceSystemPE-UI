import { HttpErrorResponse } from '@angular/common/http';
import { FormArray, FormControl, FormGroup } from '@angular/forms';

import { applyErrorsApi } from './forms';

describe('applyErrorsApi', () => {
  it.each(['items[0].quantity', 'Items[0].Quantity', '$.Items[0].Quantity'])(
    'assigns the received error to the nested field for %s',
    (field) => {
      const quantity = new FormControl(1);
      const formElement = new FormGroup({ items: new FormArray([new FormGroup({ quantity })]) });
      const error = new HttpErrorResponse({
        status: 400,
        error: { errors: { [field]: ['La cantidad no es válida.'] } },
      });

      expect(applyErrorsApi(formElement, error)).toBe(true);
      expect(quantity.errors?.['api']).toBe('La cantidad no es válida.');
      expect(quantity.touched).toBe(true);
    },
  );
});
