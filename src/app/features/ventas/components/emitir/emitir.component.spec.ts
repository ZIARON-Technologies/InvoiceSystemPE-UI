import { FormArray, FormControl, FormGroup } from '@angular/forms';

import { EmitirComponent, errorDocumento } from './emitir.component';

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

describe('validaciones de ítems de emisión', () => {
  it('asocia índices de API desde cero con el control correspondiente', () => {
    const primero = new FormControl('');
    const segundo = new FormControl('');
    const items = new FormArray([
      new FormGroup({ cantidad: primero }),
      new FormGroup({ cantidad: segundo }),
    ]);
    const metodo = (
      EmitirComponent.prototype as unknown as {
        controlDeCampo(campo: string): unknown;
      }
    ).controlDeCampo;

    expect(metodo.call({ items }, 'items[0].cantidad')).toBe(primero);
    expect(metodo.call({ items }, 'items[1].cantidad')).toBe(segundo);
    expect(metodo.call({ items }, 'items[2].cantidad')).toBeNull();
  });
});
