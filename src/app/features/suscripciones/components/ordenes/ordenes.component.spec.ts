import { OrdenContratacion, OrdenResumen } from '../../../../core/services/api/contratacion.api';
import { OrdenesComponent } from './ordenes.component';

/** Orden de importe cero, sin pago ni intento, con lo que cada caso cambie. */
const resumen = (
  orden: Partial<OrdenContratacion>,
  extra: Partial<OrdenResumen> = {},
): OrdenResumen =>
  ({
    orden: { importe: 0, cambioAlFinalizar: null, dePropuesta: false, ...orden },
    estadoCheckout: null,
    pagoVerificado: false,
    cupon: null,
    estadoCupon: null,
    ...extra,
  }) as OrdenResumen;

const puedeAplicarSinCobro = (r: OrdenResumen): boolean =>
  (
    OrdenesComponent.prototype as unknown as { puedeAplicarSinCobro(r: OrdenResumen): boolean }
  ).puedeAplicarSinCobro(r);

describe('órdenes que se aplican sin cobro', () => {
  it('ofrece aplicar una propuesta a medida de importe cero', () => {
    expect(puedeAplicarSinCobro(resumen({ dePropuesta: true }))).toBe(true);
  });

  it('ofrece aplicar un cambio cubierto por el crédito', () => {
    expect(puedeAplicarSinCobro(resumen({ cambioAlFinalizar: false }))).toBe(true);
  });

  it('no lo ofrece si la orden cuesta algo, ya se pagó o tiene un intento abierto', () => {
    expect(puedeAplicarSinCobro(resumen({ dePropuesta: true, importe: 10 }))).toBe(false);
    expect(puedeAplicarSinCobro(resumen({ dePropuesta: true }, { pagoVerificado: true }))).toBe(
      false,
    );
    expect(
      puedeAplicarSinCobro(resumen({ dePropuesta: true }, { estadoCheckout: 'Preparado' })),
    ).toBe(false);
  });

  it('no lo ofrece para una orden de catálogo sin cupón ni cambio', () => {
    expect(puedeAplicarSinCobro(resumen({}))).toBe(false);
  });
});
