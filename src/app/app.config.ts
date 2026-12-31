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
import { languageInterceptor } from './core/i18n/language.interceptor';
import { UiTextService } from './core/i18n/ui-text.service';
import { apiResponseInterceptor } from './core/interceptors/api-response.interceptor';
import { AuthService } from './core/services/auth/auth.service';
import { GlobalErrorHandler } from './core/services/ui/error-report.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    // Errores no controlados: consola y reporte a la API (sin datos de formularios).
    { provide: ErrorHandler, useClass: GlobalErrorHandler },
    // withComponentInputBinding: los `data` y parámetros de la ruta llegan como inputs.
    provideRouter(
      routes,
      withComponentInputBinding(),
      withInMemoryScrolling({ scrollPositionRestoration: 'top' }),
    ),
    provideHttpClient(withFetch(), withInterceptors([languageInterceptor, authInterceptor, apiResponseInterceptor])),
    // Antes de mostrar nada: recuperar la sesión con la cookie, si la hay (evita ver el login un instante).
    // Interface texts of the current language, before anything is shown.
    provideAppInitializer(() => inject(UiTextService).load()),
    provideAppInitializer(() => inject(AuthService).restore()),
  ],
};
