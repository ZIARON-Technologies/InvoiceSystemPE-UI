import {
  ApplicationConfig,
  ErrorHandler,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { provideRouter, withComponentInputBinding, withInMemoryScrolling } from '@angular/router';

import { routes } from './app.routes';
import { authInterceptor } from './core/interceptors/auth.interceptor';
import { respuestaApiInterceptor } from './core/interceptors/respuesta-api.interceptor';
import { AuthService } from './core/services/auth/auth.service';
import { ManejadorErroresGlobal } from './core/services/ui/reporte-errores.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    // Errores no controlados: consola y reporte a la API (sin datos de formularios).
    { provide: ErrorHandler, useClass: ManejadorErroresGlobal },
    // withComponentInputBinding: los `data` y parámetros de la ruta llegan como inputs.
    provideRouter(
      routes,
      withComponentInputBinding(),
      withInMemoryScrolling({ scrollPositionRestoration: 'top' }),
    ),
    provideHttpClient(withFetch(), withInterceptors([authInterceptor, respuestaApiInterceptor])),
    // Antes de mostrar nada: recuperar la sesión con la cookie, si la hay (evita ver el login un instante).
    provideAppInitializer(() => inject(AuthService).restaurar()),
  ],
};
