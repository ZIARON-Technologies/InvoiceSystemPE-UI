import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { API } from '../../config/api.config';
import { apiResponseInterceptor } from '../../interceptors/api-response.interceptor';
import { AuthApi } from './auth.api';

describe('AuthApi', () => {
  it('conserva el mensaje y el código de la respuesta de registro', () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([apiResponseInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    const api = TestBed.inject(AuthApi);
    const http = TestBed.inject(HttpTestingController);
    let message: string | undefined;
    let code: string | undefined;

    api
      .register({
        names: 'Ana',
        paternalSurname: 'Pérez',
        maternalSurname: 'Ruiz',
        email: 'ana@example.invalid',
        password: 'abc12345',
      })
      .subscribe((response) => {
        message = response.message;
        code = response.messageCode;
      });
    http.expectOne(API.auth.record).flush(
      {
        status: true,
        value: null,
        message: 'Cuenta registrada correctamente.',
        errorCode: null,
        messageCode: 'Success.AccountRegistered',
      },
      { status: 201, statusText: 'Created' },
    );

    expect(message).toBe('Cuenta registrada correctamente.');
    expect(code).toBe('Success.AccountRegistered');
    http.verify();
  });
});
