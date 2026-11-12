/**
 * Configuración de producción (ng build). La app y la API se publican en el mismo dominio (la API bajo
 * /api/), para que la cookie de sesión funcione. Se define al desplegar en Azure (Etapa 6).
 */
export const environment = {
  production: true,
  apiUrl: '/api/',
  appVersion: '0.1.0',
  ambienteSunat: 'BETA' as 'BETA' | 'PRODUCCION',
};
