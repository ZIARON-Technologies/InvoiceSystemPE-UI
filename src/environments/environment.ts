/** Configuración de desarrollo (`ng serve`). En producción se reemplaza por environment.prod.ts. */
export const environment = {
  production: false,
  /**
   * API de InvoiceSystemPE-API. Ruta relativa: `ng serve` la reenvía a https://localhost:7176
   * (proxy.conf.json). Así la cookie de sesión es del mismo origen que la app.
   */
  apiUrl: '/api/',
  appVersion: '0.1.0',
  /**
   * SDK web de Izipay (formulario de pago). Se carga solo al pagar y solo si la API informa Izipay habilitado.
   * Producción: cambiar por la URL de producción que indique Izipay al pasar a real (y su dominio en la CSP).
   */
  izipaySdkUrl: 'https://sandbox-checkout.izipay.pe/payments/v1/js/index.js',
};
