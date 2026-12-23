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

import { codigoDeError, codigoDeMensaje, mensajeDeError } from '../utils/errores-api';
import { aplicarErroresApi } from '../utils/formularios';
import {
  ApiResponse,
  PRESERVAR_RESPUESTA_API,
  respuestaApiInterceptor,
} from './respuesta-api.interceptor';

describe('respuestaApiInterceptor', () => {
  let cliente: HttpClient;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([respuestaApiInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    cliente = TestBed.inject(HttpClient);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('no modifica respuestas ni errores de servicios externos con una forma similar', () => {
    const cuerpo = { status: true, value: 'externo', message: 'Listo', errorCode: null };
    let resultado: unknown;
    let fallo: HttpErrorResponse | undefined;
    cliente.get('https://externo.example/datos').subscribe((valor) => (resultado = valor));
    http.expectOne('https://externo.example/datos').flush(cuerpo);
    cliente.get('https://externo.example/error').subscribe({ error: (error) => (fallo = error) });
    http
      .expectOne('https://externo.example/error')
      .flush(cuerpo, { status: 400, statusText: 'Bad Request' });

    expect(resultado).toEqual(cuerpo);
    expect(fallo?.error).toEqual(cuerpo);
  });

  it('recupera el mensaje JSON cuando falla una descarga Blob', async () => {
    const respuesta = new Promise<HttpErrorResponse>((resolve) => {
      cliente
        .get('/api/comprobantes/1/pdf', { responseType: 'blob' })
        .subscribe({ error: resolve });
    });
    http.expectOne('/api/comprobantes/1/pdf').flush(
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

    const error = await respuesta;
    expect(mensajeDeError(error)).toBe('No existe.');
    expect(codigoDeMensaje(error)).toBe('Error.NotFound');
  });

  it('conserva el archivo y las cabeceras de una descarga correcta', () => {
    const archivo = new Blob(['contenido'], { type: 'application/pdf' });
    let respuesta: import('@angular/common/http').HttpResponse<Blob> | undefined;
    cliente
      .get('/api/comprobantes/1/pdf', { responseType: 'blob', observe: 'response' })
      .subscribe((valor) => (respuesta = valor));
    http.expectOne('/api/comprobantes/1/pdf').flush(archivo, {
      headers: { 'Content-Disposition': 'attachment; filename="factura.pdf"' },
    });

    expect(respuesta?.body).toBe(archivo);
    expect(respuesta?.headers.get('Content-Disposition')).toContain('factura.pdf');
  });

  it('conserva el error original si el Blob JSON no se puede interpretar', async () => {
    const archivo = new Blob(['{'], { type: 'application/json' });
    const respuesta = new Promise<HttpErrorResponse>((resolve) => {
      cliente
        .get('/api/comprobantes/1/pdf', { responseType: 'blob' })
        .subscribe({ error: resolve });
    });
    http
      .expectOne('/api/comprobantes/1/pdf')
      .flush(archivo, { status: 400, statusText: 'Bad Request' });

    expect((await respuesta).error).toBe(archivo);
  });

  it('conserva el código existente y el identificador trazable en un error', () => {
    let resultado: HttpErrorResponse | undefined;
    cliente
      .get('/api/prueba')
      .subscribe({ error: (error: HttpErrorResponse) => (resultado = error) });
    http.expectOne('/api/prueba').flush(
      {
        status: false,
        value: null,
        message: 'Credenciales inválidas.',
        errorCode: '401',
        messageCode: 'Authentication.InvalidCredentials',
        messageCodes: { correo: ['BusinessErrors.Validation001'] },
      },
      { status: 401, statusText: 'Unauthorized' },
    );

    expect(resultado?.error.status).toBe(false);
    expect(resultado?.error.value).toBeNull();
    expect(resultado?.error.message).toBe('Credenciales inválidas.');
    expect(resultado?.error.errorCode).toBe('401');
    expect(resultado?.error.messageCode).toBe('Authentication.InvalidCredentials');
    expect(resultado?.error.messageCodes).toEqual({ correo: ['BusinessErrors.Validation001'] });
    expect(codigoDeError(resultado)).toBe('401');
    expect(codigoDeMensaje(resultado)).toBe('Authentication.InvalidCredentials');
    expect(resultado?.error.codigosMensajeCampo).toEqual({
      correo: ['BusinessErrors.Validation001'],
    });
  });

  it('conserva los metadatos necesarios para reautenticación y trazabilidad', () => {
    let resultado: HttpErrorResponse | undefined;
    cliente
      .get('/api/protegido')
      .subscribe({ error: (error: HttpErrorResponse) => (resultado = error) });
    http.expectOne('/api/protegido').flush(
      {
        status: false,
        value: null,
        message: 'Confirma tu identidad.',
        errorCode: 'reautenticacion-requerida',
        messageCode: 'HttpErrors.Message008',
        metadata: { requiereCodigo: true, traceId: 'seguimiento-123' },
      },
      { status: 403, statusText: 'Forbidden' },
    );

    expect(resultado?.error.requiereCodigo).toBe(true);
    expect(resultado?.error.traceId).toBe('seguimiento-123');
    expect(resultado?.error.errors).toEqual({});
    expect(resultado?.error.metadata).toEqual({ requiereCodigo: true, traceId: 'seguimiento-123' });
  });
  it('permite mostrar el código de seguimiento de un error inesperado', () => {
    let resultado: HttpErrorResponse | undefined;
    cliente
      .get('/api/fallo')
      .subscribe({ error: (error: HttpErrorResponse) => (resultado = error) });
    http.expectOne('/api/fallo').flush(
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

    expect(mensajeDeError(resultado)).toContain('Código de seguimiento: 0HNABC:0001');
    expect(codigoDeMensaje(resultado)).toBe('Error.UnexpectedError');
  });
  it('lleva los errores anidados de la API hasta el control del formulario', () => {
    const cantidad = new FormControl(1);
    const formulario = new FormGroup({ items: new FormArray([new FormGroup({ cantidad })]) });
    let resultado: HttpErrorResponse | undefined;
    cliente
      .post('/api/comprobantes', {})
      .subscribe({ error: (error: HttpErrorResponse) => (resultado = error) });
    http.expectOne('/api/comprobantes').flush(
      {
        status: false,
        value: null,
        message: 'Revisa los datos marcados.',
        errorCode: '400',
        messageCode: 'Error.InvalidData',
        messageCodes: { '$.Items[0].Cantidad': ['Error.InvalidFieldValue'] },
        metadata: { '$.Items[0].Cantidad': ['El valor enviado no es válido.'] },
      },
      { status: 400, statusText: 'Bad Request' },
    );

    expect(aplicarErroresApi(formulario, resultado)).toBe(true);
    expect(cantidad.errors?.['api']).toBe('El valor enviado no es válido.');
    expect(resultado?.error.codigosMensajeCampo['$.Items[0].Cantidad']).toEqual([
      'Error.InvalidFieldValue',
    ]);
  });
  it('desempaqueta el valor para los consumidores existentes', () => {
    let resultado: unknown;
    cliente.get('/api/prueba').subscribe((valor) => (resultado = valor));
    http.expectOne('/api/prueba').flush({
      status: true,
      value: [1],
      message: 'Consulta realizada.',
      errorCode: null,
      messageCode: 'Success.Query',
    });

    expect(resultado).toEqual([1]);
  });

  it('deja intacta una respuesta externa con propiedades status y value', () => {
    let resultado: unknown;
    const respuesta = { status: 'active', value: [1], message: 'Proveedor' };
    cliente.get('/externo').subscribe((valor) => (resultado = valor));
    http.expectOne('/externo').flush(respuesta);

    expect(resultado).toEqual(respuesta);
  });
  it('permite conservar el mensaje y su código cuando la pantalla lo solicita', () => {
    let resultado: ApiResponse<number[]> | undefined;
    cliente
      .get<ApiResponse<number[]>>('/api/prueba', {
        context: new HttpContext().set(PRESERVAR_RESPUESTA_API, true),
      })
      .subscribe((valor) => (resultado = valor));
    http.expectOne('/api/prueba').flush({
      status: true,
      value: [1],
      message: 'Consulta realizada.',
      errorCode: null,
      messageCode: 'Success.Query',
    });

    expect(resultado?.value).toEqual([1]);
    expect(resultado?.messageCode).toBe('Success.Query');
  });
});
