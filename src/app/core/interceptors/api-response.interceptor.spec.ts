import {
  HttpClient,
  HttpContext,
  HttpErrorResponse,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { FormArray, FormControl, FormGroup } from '@angular/forms';

import { errorCode, messageCode, errorMessage } from '../utils/api-errors';
import { applyErrorsApi } from '../utils/forms';
import {
  ApiResponse,
  PRESERVE_API_RESPONSE,
  apiResponseInterceptor,
} from './api-response.interceptor';

describe('apiResponseInterceptor', () => {
  let client: HttpClient;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([apiResponseInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    client = TestBed.inject(HttpClient);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('no modifica respuestas ni errores de servicios externals con una forma similar', () => {
    const body = { status: true, value: 'external', message: 'Listo', errorCode: null };
    let result: unknown;
    let failure: HttpErrorResponse | undefined;
    client.get('https://external.example/data').subscribe((value) => (result = value));
    http.expectOne('https://external.example/data').flush(body);
    client.get('https://external.example/error').subscribe({ error: (error) => (failure = error) });
    http
      .expectOne('https://external.example/error')
      .flush(body, { status: 400, statusText: 'Bad Request' });

    expect(result).toEqual(body);
    expect(failure?.error).toEqual(body);
  });

  it('recupera el mensaje JSON cuando falla una descarga Blob', async () => {
    const response = new Promise<HttpErrorResponse>((resolve) => {
      client
        .get('/api/documents/1/pdf', { responseType: 'blob' })
        .subscribe({ error: resolve });
    });
    http.expectOne('/api/documents/1/pdf').flush(
      new Blob(
        [
          JSON.stringify({
            status: false,
            value: null,
            message: 'No existe.',
            errorCode: '404',
            messageCode: 'Error.NotFound',
          }),
        ],
        { type: 'application/json' },
      ),
      { status: 404, statusText: 'Not Found' },
    );

    const error = await response;
    expect(errorMessage(error)).toBe('No existe.');
    expect(messageCode(error)).toBe('Error.NotFound');
  });

  it('conserva el archivo y las cabeceras de una descarga correcta', () => {
    const file = new Blob(['content'], { type: 'application/pdf' });
    let response: import('@angular/common/http').HttpResponse<Blob> | undefined;
    client
      .get('/api/documents/1/pdf', { responseType: 'blob', observe: 'response' })
      .subscribe((value) => (response = value));
    http.expectOne('/api/documents/1/pdf').flush(file, {
      headers: { 'Content-Disposition': 'attachment; filename="factura.pdf"' },
    });

    expect(response?.body).toBe(file);
    expect(response?.headers.get('Content-Disposition')).toContain('factura.pdf');
  });

  it('conserva el error original si el Blob JSON no se puede interpretar', async () => {
    const file = new Blob(['{'], { type: 'application/json' });
    const response = new Promise<HttpErrorResponse>((resolve) => {
      client
        .get('/api/documents/1/pdf', { responseType: 'blob' })
        .subscribe({ error: resolve });
    });
    http
      .expectOne('/api/documents/1/pdf')
      .flush(file, { status: 400, statusText: 'Bad Request' });

    expect((await response).error).toBe(file);
  });

  it('conserva el código existente y el identificador trazable en un error', () => {
    let result: HttpErrorResponse | undefined;
    client
      .get('/api/test')
      .subscribe({ error: (error: HttpErrorResponse) => (result = error) });
    http.expectOne('/api/test').flush(
      {
        status: false,
        value: null,
        message: 'Credenciales inválidas.',
        errorCode: '401',
        messageCode: 'Authentication.InvalidCredentials',
        messageCodes: { email: ['BusinessErrors.Validation001'] },
      },
      { status: 401, statusText: 'Unauthorized' },
    );

    expect(result?.error.status).toBe(false);
    expect(result?.error.value).toBeNull();
    expect(result?.error.message).toBe('Credenciales inválidas.');
    expect(result?.error.errorCode).toBe('401');
    expect(result?.error.messageCode).toBe('Authentication.InvalidCredentials');
    expect(result?.error.messageCodes).toEqual({ email: ['BusinessErrors.Validation001'] });
    expect(errorCode(result)).toBe('401');
    expect(messageCode(result)).toBe('Authentication.InvalidCredentials');
    expect(result?.error.fieldMessageCodes).toEqual({
      email: ['BusinessErrors.Validation001'],
    });
  });

  it('conserva los metadatos necesarios para reautenticación y trazabilidad', () => {
    let result: HttpErrorResponse | undefined;
    client
      .get('/api/protected')
      .subscribe({ error: (error: HttpErrorResponse) => (result = error) });
    http.expectOne('/api/protected').flush(
      {
        status: false,
        value: null,
        message: 'Confirma tu identidad.',
        errorCode: 'reauthentication-required',
        messageCode: 'HttpErrors.Message008',
        metadata: { requiresCode: true, traceId: 'seguimiento-123' },
      },
      { status: 403, statusText: 'Forbidden' },
    );

    expect(result?.error.requiresCode).toBe(true);
    expect(result?.error.traceId).toBe('seguimiento-123');
    expect(result?.error.errors).toEqual({});
    expect(result?.error.metadata).toEqual({ requiresCode: true, traceId: 'seguimiento-123' });
  });
  it('permite mostrar el código de seguimiento de un error inesperado', () => {
    let result: HttpErrorResponse | undefined;
    client
      .get('/api/failure')
      .subscribe({ error: (error: HttpErrorResponse) => (result = error) });
    http.expectOne('/api/failure').flush(
      {
        status: false,
        value: null,
        message: 'Ocurrió un error inesperado.',
        errorCode: '500',
        messageCode: 'Error.UnexpectedError',
        metadata: { traceId: '0HNABC:0001' },
      },
      { status: 500, statusText: 'Internal Server Error' },
    );

    expect(errorMessage(result)).toContain('Código de seguimiento: 0HNABC:0001');
    expect(messageCode(result)).toBe('Error.UnexpectedError');
  });
  it('lleva los errores anidados de la API hasta el control del formulario', () => {
    const quantity = new FormControl(1);
    const formElement = new FormGroup({ items: new FormArray([new FormGroup({ quantity })]) });
    let result: HttpErrorResponse | undefined;
    client
      .post('/api/documents', {})
      .subscribe({ error: (error: HttpErrorResponse) => (result = error) });
    http.expectOne('/api/documents').flush(
      {
        status: false,
        value: null,
        message: 'Revisa los datos marcados.',
        errorCode: '400',
        messageCode: 'Error.InvalidData',
        messageCodes: { '$.Items[0].Quantity': ['Error.InvalidFieldValue'] },
        metadata: { '$.Items[0].Quantity': ['El valor enviado no es válido.'] },
      },
      { status: 400, statusText: 'Bad Request' },
    );

    expect(applyErrorsApi(formElement, result)).toBe(true);
    expect(quantity.errors?.['api']).toBe('El valor enviado no es válido.');
    expect(result?.error.fieldMessageCodes['$.Items[0].Quantity']).toEqual([
      'Error.InvalidFieldValue',
    ]);
  });
  it('desempaqueta el valor para los consumidores existentes', () => {
    let result: unknown;
    client.get('/api/test').subscribe((value) => (result = value));
    http.expectOne('/api/test').flush({
      status: true,
      value: [1],
      message: 'Consulta realizada.',
      errorCode: null,
      messageCode: 'Success.Query',
    });

    expect(result).toEqual([1]);
  });

  it('deja intacta una respuesta externa con propiedades status y value', () => {
    let result: unknown;
    const response = { status: 'active', value: [1], message: 'Proveedor' };
    client.get('/external').subscribe((value) => (result = value));
    http.expectOne('/external').flush(response);

    expect(result).toEqual(response);
  });
  it('permite conservar el mensaje y su código cuando la pantalla lo solicita', () => {
    let result: ApiResponse<number[]> | undefined;
    client
      .get<ApiResponse<number[]>>('/api/test', {
        context: new HttpContext().set(PRESERVE_API_RESPONSE, true),
      })
      .subscribe((value) => (result = value));
    http.expectOne('/api/test').flush({
      status: true,
      value: [1],
      message: 'Consulta realizada.',
      errorCode: null,
      messageCode: 'Success.Query',
    });

    expect(result?.value).toEqual([1]);
    expect(result?.messageCode).toBe('Success.Query');
  });
});
