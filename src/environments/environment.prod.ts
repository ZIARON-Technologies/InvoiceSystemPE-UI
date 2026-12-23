/**
 * Configuración de producción (ng build). La app y la API se publican en el mismo dominio (la API bajo
 * /api/), para que la cookie de sesión funcione. Se define al desplegar en Azure (Etapa 6).
 */
export const environment = {
  production: true,
  apiUrl: '/api/',
  appVersion: '0.1.0',
  /**
   * SDK web de Izipay (formulario de pago). Se carga solo al pagar y solo si la API informa Izipay habilitado.
   * Producción: cambiar por la URL de producción que indique Izipay al pasar a real (y su dominio en la CSP).
   */
  izipaySdkUrl: 'https://sandbox-checkout.izipay.pe/payments/v1/js/index.js',
};
