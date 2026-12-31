import { HttpInterceptorFn } from '@angular/common/http';

import { environment } from '../../../environments/environment';
import { currentLanguage } from './language';

/** Sends the interface language to the API so its messages come back in that language. */
export const languageInterceptor: HttpInterceptorFn = (request, next) => {
  if (!request.url.startsWith(environment.apiUrl)) {
    return next(request);
  }
  return next(request.clone({ setHeaders: { 'Accept-Language': currentLanguage() } }));
};
