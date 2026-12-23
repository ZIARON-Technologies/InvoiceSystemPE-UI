import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { API } from '../../config/api.config';
import { respuestaApiInterceptor } from '../../interceptors/respuesta-api.interceptor';
import { AuthApi } from './auth.api';

describe('AuthApi', () => {
  it('conserva el mensaje y el código de la respuesta de registro', () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([respuestaApiInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    const api = TestBed.inject(AuthApi);
    const http = TestBed.inject(HttpTestingController);
    let mensaje: string | undefined;
    let codigo: string | undefined;

    api
      .registrar({
        nombres: 'Ana',
        apellidoPaterno: 'Pérez',
        apellidoMaterno: 'Ruiz',
        correo: 'ana@example.invalid',
        clave: 'abc12345',
      })
      .subscribe((respuesta) => {
        mensaje = respuesta.message;
        codigo = respuesta.messageCode;
      });
    http.expectOne(API.auth.registro).flush(
      {
        status: true,
        value: null,
        message: 'Cuenta registrada correctamente.',
        errorCode: null,
        messageCode: 'Success.AccountRegistered',
      },
      { status: 201, statusText: 'Created' },
    );

    expect(mensaje).toBe('Cuenta registrada correctamente.');
    expect(codigo).toBe('Success.AccountRegistered');
    http.verify();
  });
});
