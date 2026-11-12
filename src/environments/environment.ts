/** Configuración de desarrollo (`ng serve`). En producción se reemplaza por environment.prod.ts. */
export const environment = {
  production: false,
  /**
   * API de InvoiceSystemPE-API. Ruta relativa: `ng serve` la reenvía a https://localhost:7176
   * (proxy.conf.json). Así la cookie de sesión es del mismo origen que la app.
   */
  apiUrl: '/api/',
  appVersion: '0.1.0',
  /** Ambiente de SUNAT que se muestra en el footer: 'BETA' (pruebas) o 'PRODUCCION'. */
  ambienteSunat: 'BETA' as 'BETA' | 'PRODUCCION',
};
