import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { FormArray, FormControl, FormGroup } from '@angular/forms';
import { provideRouter } from '@angular/router';

import { FrequentItem, CustomerLastSale } from '../../../../core/models/document.model';
import { AuthService } from '../../../../core/services/auth/auth.service';

import { IssueComponent, documentError } from './issue.component';

describe('documentError', () => {
  it('valida RUC, DNI y otros documentos como la API', () => {
    expect(documentError('6', '20131312955')).toBeNull();
    expect(documentError('6', '20131312956')).toBe('El RUC debe tener 11 dígitos válidos.');
    expect(documentError('1', '4567 8912')).toBeNull();
    expect(documentError('1', '4567891')).toBe('El DNI debe tener 8 dígitos.');
    expect(documentError('7', 'ab123')).toBeNull();
    expect(documentError('6', '')).toBe('Escribe el RUC del cliente.');
  });
});

describe('validaciones de ítems de emisión', () => {
  it('asocia índices de API desde cero con el control correspondiente', () => {
    const first = new FormControl('');
    const second = new FormControl('');
    const items = new FormArray([
      new FormGroup({ quantity: first }),
      new FormGroup({ quantity: second }),
    ]);
    const method = (
      IssueComponent.prototype as unknown as {
        fieldControl(field: string): unknown;
      }
    ).fieldControl;

    expect(method.call({ items }, 'items[0].quantity')).toBe(first);
    expect(method.call({ items }, 'items[1].quantity')).toBe(second);
    expect(method.call({ items }, 'items[2].quantity')).toBeNull();
  });
});

describe('atajos de Emitir', () => {
  /** Monta Emitir sin API: las consultas del arranque se responden vacías. */
  async function mount() {
    TestBed.configureTestingModule({
      imports: [IssueComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    // Con permiso de emitir: sin él, Emitir redirige al listado y la prueba no llega al formulario.
    vi.spyOn(TestBed.inject(AuthService), 'hasPermission').mockReturnValue(true);
    const fixture = TestBed.createComponent(IssueComponent);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    for (const pending of http.match(() => true)) {
      pending.flush(pending.request.url.includes('products') ? { items: [] } : []);
    }
    await fixture.whenStable();
    return fixture.componentInstance as unknown as {
      items: FormArray;
      form: FormGroup;
      lastSale: { set(v: CustomerLastSale | null): void };
      addFrequent(f: FrequentItem): void;
      repeatLastSale(): Promise<void>;
    };
  }

  const frequent: FrequentItem = {
    description: '1/4 de pollo',
    unitPrice: 18,
    igvAffectationType: '10',
    times: 40,
  };

  it('un ítem frecuente ocupa la fila vacía y, si ya tiene datos, agrega otra', async () => {
    const issue = await mount();
    issue.addFrequent(frequent);
    expect(issue.items.length).toBe(1);
    expect(issue.items.at(0).value).toMatchObject({
      description: '1/4 de pollo',
      quantity: '1.00',
      price: '18.00',
    });

    issue.addFrequent({ ...frequent, description: 'Gaseosa 1 L', unitPrice: 7 });
    expect(issue.items.length).toBe(2);
    expect(issue.items.at(1).value.description).toBe('Gaseosa 1 L');
  });

  it('repetir la última venta copia sus ítems y su moneda', async () => {
    const issue = await mount();
    issue.lastSale.set({
      seriesNumber: 'B001-00000120',
      issueDate: '2026-12-20T13:10:00',
      currency: 'USD',
      items: [
        {
          description: 'Pollo a la brasa',
          quantity: 2,
          unitPrice: 64,
          igvAffectationType: '10',
        },
        { description: 'Agua', quantity: 1, unitPrice: 2.5, igvAffectationType: '20' },
      ],
    });

    await issue.repeatLastSale();

    expect(issue.form.get('currency')?.value).toBe('USD');
    expect(issue.items.length).toBe(2);
    expect(issue.items.at(0).value).toMatchObject({ quantity: '2.00', price: '64.00' });
    expect(issue.items.at(1).value.affectation).toBe('20');
  });
});
