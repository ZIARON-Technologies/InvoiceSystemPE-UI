import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { FormArray, FormControl, FormGroup } from '@angular/forms';
import { provideRouter } from '@angular/router';

import { ItemFrecuente, UltimaVentaCliente } from '../../../../core/models/comprobante.model';
import { AuthService } from '../../../../core/services/auth/auth.service';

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

describe('atajos de Emitir', () => {
  /** Monta Emitir sin API: las consultas del arranque se responden vacías. */
  async function montar() {
    TestBed.configureTestingModule({
      imports: [EmitirComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    // Con permiso de emitir: sin él, Emitir redirige al listado y la prueba no llega al formulario.
    vi.spyOn(TestBed.inject(AuthService), 'tienePermiso').mockReturnValue(true);
    const fixture = TestBed.createComponent(EmitirComponent);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    for (const pendiente of http.match(() => true)) {
      pendiente.flush(pendiente.request.url.includes('productos') ? { items: [] } : []);
    }
    await fixture.whenStable();
    return fixture.componentInstance as unknown as {
      items: FormArray;
      form: FormGroup;
      ultimaVenta: { set(v: UltimaVentaCliente | null): void };
      agregarFrecuente(f: ItemFrecuente): void;
      repetirUltimaVenta(): Promise<void>;
    };
  }

  const frecuente: ItemFrecuente = {
    descripcion: '1/4 de pollo',
    precioUnitario: 18,
    tipoAfectacionIgv: '10',
    veces: 40,
  };

  it('un ítem frecuente ocupa la fila vacía y, si ya tiene datos, agrega otra', async () => {
    const emitir = await montar();
    emitir.agregarFrecuente(frecuente);
    expect(emitir.items.length).toBe(1);
    expect(emitir.items.at(0).value).toMatchObject({
      descripcion: '1/4 de pollo',
      cantidad: '1.00',
      precio: '18.00',
    });

    emitir.agregarFrecuente({ ...frecuente, descripcion: 'Gaseosa 1 L', precioUnitario: 7 });
    expect(emitir.items.length).toBe(2);
    expect(emitir.items.at(1).value.descripcion).toBe('Gaseosa 1 L');
  });

  it('repetir la última venta copia sus ítems y su moneda', async () => {
    const emitir = await montar();
    emitir.ultimaVenta.set({
      serieNumero: 'B001-00000120',
      fechaEmision: '2026-12-20T13:10:00',
      moneda: 'USD',
      items: [
        {
          descripcion: 'Pollo a la brasa',
          cantidad: 2,
          precioUnitario: 64,
          tipoAfectacionIgv: '10',
        },
        { descripcion: 'Agua', cantidad: 1, precioUnitario: 2.5, tipoAfectacionIgv: '20' },
      ],
    });

    await emitir.repetirUltimaVenta();

    expect(emitir.form.get('moneda')?.value).toBe('USD');
    expect(emitir.items.length).toBe(2);
    expect(emitir.items.at(0).value).toMatchObject({ cantidad: '2.00', precio: '64.00' });
    expect(emitir.items.at(1).value.afectacion).toBe('20');
  });
});
