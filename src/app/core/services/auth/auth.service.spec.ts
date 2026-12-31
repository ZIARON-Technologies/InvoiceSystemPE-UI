import {
  HttpErrorResponse,
  HttpClient,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { API } from '../../config/api.config';
import { authInterceptor } from '../../interceptors/auth.interceptor';
import { respuestaApiInterceptor } from '../../interceptors/respuesta-api.interceptor';
import { EmpresaSesion, Sesion } from '../../models/sesion.model';
import { AuthService, RUTA_ELEGIR_EMPRESA, RUTAS_AUTH } from './auth.service';
import { ReautenticacionService } from './reautenticacion.service';

const empresa = (idPublico: string): EmpresaSesion => ({
  idPublico,
  ruc: '20601234565',
  razonSocial: `Empresa ${idPublico}`,
  perfil: 'Administrador',
  permisos: [],
});

const sesion = (token: string, activa: EmpresaSesion | null = null, totalEmpresas = 0): Sesion => ({
  accessToken: token,
  expiraEl: '2027-01-15T15:00:00Z',
  usuario: {
    idPublico: 'u1',
    nombres: 'Wilmer',
    apellidoPaterno: 'Gómez',
    apellidoMaterno: 'Prado',
    correo: 'w@e.pe',
    correoConfirmado: false,
    debeCambiarClave: false,
  },
  empresa: activa,
  totalEmpresas,
});

describe('AuthService e interceptor', () => {
  let auth: AuthService;
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor, respuestaApiInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    auth = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  async function entrar(token = 'token-1', respuesta = sesion(token)): Promise<void> {
    const promesa = firstValueFrom(auth.iniciarSesion({ correo: 'w@e.pe', clave: 'Factura2027' }));
    http.expectOne(API.auth.iniciarSesion).flush(respuesta);
    await promesa;
  }

  it('guarda el token solo en memoria', async () => {
    await entrar();

    expect(auth.autenticado()).toBe(true);
    expect(auth.token()).toBe('token-1');
    expect(
      JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }),
    ).not.toContain('token-1');
  });

  it('con verificación en dos pasos, la contraseña sola no abre sesión ni guarda token', async () => {
    const paso1 = firstValueFrom(auth.iniciarSesion({ correo: 'w@e.pe', clave: 'Factura2027' }));
    http
      .expectOne(API.auth.iniciarSesion)
      .flush(
        { requiereSegundoFactor: true, desafio: 'd-1', expiraEl: '2027-01-15T14:05:00Z' },
        { status: 202, statusText: 'Accepted' },
      );

    expect(await paso1).toBe('segundoFactor');
    expect(auth.autenticado()).toBe(false);
    expect(auth.token()).toBeNull();
    expect(auth.segundoFactorPendiente()).toBe(true);
    expect(auth.segundoFactorExpira()).toBe('2027-01-15T14:05:00Z');

    const paso2 = firstValueFrom(auth.verificarSegundoFactor('123456'));
    const peticion = http.expectOne(API.auth.segundoFactor);
    expect(peticion.request.body).toEqual({ desafio: 'd-1', codigo: '123456' });
    peticion.flush(sesion('token-mfa'));
    await paso2;

    expect(auth.token()).toBe('token-mfa');
    expect(auth.segundoFactorPendiente()).toBe(false);
  });

  it('un código incorrecto no abre sesión y descartar el paso lo olvida', async () => {
    const paso1 = firstValueFrom(auth.iniciarSesion({ correo: 'w@e.pe', clave: 'Factura2027' }));
    http
      .expectOne(API.auth.iniciarSesion)
      .flush({ requiereSegundoFactor: true, desafio: 'd-2', expiraEl: '2027-01-15T14:05:00Z' });
    await paso1;

    const paso2 = firstValueFrom(auth.verificarSegundoFactor('000000'));
    http
      .expectOne(API.auth.segundoFactor)
      .flush({ title: 'El código no es correcto.' }, { status: 401, statusText: 'Unauthorized' });
    await expect(paso2).rejects.toBeInstanceOf(HttpErrorResponse);
    expect(auth.autenticado()).toBe(false);
    expect(auth.segundoFactorPendiente()).toBe(true);

    auth.descartarSegundoFactor();
    expect(auth.segundoFactorPendiente()).toBe(false);
  });

  it('restaura la sesión con la cookie y no falla si no hay ninguna', async () => {
    const sinSesion = auth.restaurar();
    http
      .expectOne(API.auth.renovar)
      .flush({ title: 'Tu sesión venció.' }, { status: 401, statusText: 'Unauthorized' });
    await sinSesion;
    expect(auth.autenticado()).toBe(false);

    const conSesion = auth.restaurar();
    http.expectOne(API.auth.renovar).flush(sesion('token-r'));
    await conSesion;
    expect(auth.token()).toBe('token-r');
  });

  it('agrega el token y, ante un 401, renueva una sola vez y repite la llamada', async () => {
    await entrar();
    const cliente = TestBed.inject(HttpClient);
    const a = firstValueFrom(cliente.get(API.empresas));
    const b = firstValueFrom(cliente.get(API.empresas));

    const primeras = http.match(API.empresas);
    expect(primeras.map((r) => r.request.headers.get('Authorization'))).toEqual([
      'Bearer token-1',
      'Bearer token-1',
    ]);
    primeras.forEach((r) => r.flush(null, { status: 401, statusText: 'Unauthorized' }));

    http.expectOne(API.auth.renovar).flush(sesion('token-2'));
    const repetidas = http.match(API.empresas);
    expect(repetidas.map((r) => r.request.headers.get('Authorization'))).toEqual([
      'Bearer token-2',
      'Bearer token-2',
    ]);
    repetidas.forEach((r) => r.flush({ items: [], total: 0 }));

    await expect(Promise.all([a, b])).resolves.toHaveLength(2);
  });

  it('una acción crítica pide confirmar la identidad y se repite con el token nuevo', async () => {
    await entrar();
    const reauth = TestBed.inject(ReautenticacionService);
    const llamada = firstValueFrom(TestBed.inject(HttpClient).post(API.seguridad.perfiles, {}));

    http.expectOne(API.seguridad.perfiles).flush(
      {
        status: false,
        value: null,
        message: 'Confirma tu identidad.',
        errorCode: 'reautenticacion-requerida',
        messageCode: 'HttpErrors.Message008',
        metadata: { requiereCodigo: true },
      },
      { status: 403, statusText: 'Forbidden' },
    );
    expect(reauth.pedido()).toEqual({ requiereCodigo: true });

    auth.reemplazarToken('token-reauth', '2027-01-15T15:10:00Z');
    reauth.terminar(true);
    const repetida = http.expectOne(API.seguridad.perfiles);
    expect(repetida.request.headers.get('Authorization')).toBe('Bearer token-reauth');
    repetida.flush({ idPublico: 'p1' });

    await expect(llamada).resolves.toEqual({ idPublico: 'p1' });
    expect(reauth.pedido()).toBeNull();
  });

  it('si no se confirma la identidad, la acción crítica no se hace', async () => {
    await entrar();
    const reauth = TestBed.inject(ReautenticacionService);
    const llamada = firstValueFrom(
      TestBed.inject(HttpClient).delete(`${API.seguridad.usuarios}/u2`),
    );

    http
      .expectOne(`${API.seguridad.usuarios}/u2`)
      .flush({ codigo: 'reautenticacion-requerida' }, { status: 403, statusText: 'Forbidden' });
    expect(reauth.pedido()).toEqual({ requiereCodigo: false });
    reauth.terminar(false);

    await expect(llamada).rejects.toBeInstanceOf(HttpErrorResponse);
    expect(auth.token()).toBe('token-1');
  });

  it('si no se puede renovar, cierra la sesión con el aviso de sesión vencida', async () => {
    await entrar();
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const llamada = firstValueFrom(TestBed.inject(HttpClient).get(API.empresas));

    http.expectOne(API.empresas).flush(null, { status: 401, statusText: 'Unauthorized' });
    http.expectOne(API.auth.renovar).flush(null, { status: 401, statusText: 'Unauthorized' });

    await expect(llamada).rejects.toBeInstanceOf(HttpErrorResponse);
    expect(auth.autenticado()).toBe(false);
    expect(navegar).toHaveBeenCalledWith([RUTAS_AUTH.login]);
    expect(auth.tomarMotivoSalida()).toBe('vencida');
    expect(auth.tomarMotivoSalida()).toBeNull();
  });

  it('no envía el token a otros dominios', async () => {
    await entrar();
    void firstValueFrom(TestBed.inject(HttpClient).get('https://otro.pe/datos'));

    expect(http.expectOne('https://otro.pe/datos').request.headers.has('Authorization')).toBe(
      false,
    );
  });

  it('al cerrar sesión avisa a la API y vuelve al inicio de sesión', async () => {
    await entrar();
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    auth.cerrarSesion();

    http.expectOne(API.auth.cerrarSesion).flush(null, { status: 204, statusText: 'No Content' });
    expect(auth.token()).toBeNull();
    expect(navegar).toHaveBeenCalledWith([RUTAS_AUTH.login]);
    expect(auth.tomarMotivoSalida()).toBe('salida');
  });

  it('con varias empresas y ninguna elegida, después de entrar pide elegir la empresa', async () => {
    auth.recordarDestino('/ventas/emitir');
    await entrar('token-1', sesion('token-1', null, 3));

    expect(auth.debeElegirEmpresa()).toBe(true);
    expect(auth.destinoTrasEntrar()).toBe(RUTA_ELEGIR_EMPRESA);
    // La pantalla pendiente se abre después de elegir.
    expect(auth.tomarDestino()).toBe('/ventas/emitir');
  });

  it('con una empresa entra directo', async () => {
    await entrar('token-1', sesion('token-1', empresa('e1'), 1));

    expect(auth.debeElegirEmpresa()).toBe(false);
    expect(auth.destinoTrasEntrar()).toBe('/inicio');
  });

  it('cada llamada lleva la empresa de la pantalla y la conserva al repetirla tras renovar', async () => {
    await entrar('token-1', sesion('token-1', empresa('e1'), 2));
    const llamada = firstValueFrom(TestBed.inject(HttpClient).get(API.series));

    http.expectOne(API.series).flush(null, { status: 401, statusText: 'Unauthorized' });
    // Mientras tanto, en otra pestaña se cambió a la empresa e2.
    http.expectOne(API.auth.renovar).flush(sesion('token-2', empresa('e2'), 2));
    const repetida = http.expectOne(API.series);

    expect(repetida.request.headers.get('X-Empresa')).toBe('e1');
    expect(repetida.request.headers.get('Authorization')).toBe('Bearer token-2');
    repetida.flush(
      { title: 'Cambiaste de empresa en otra pestaña.', codigo: 'empresa-cambiada' },
      { status: 409, statusText: 'Conflict' },
    );
    await expect(llamada).rejects.toBeInstanceOf(HttpErrorResponse);
    expect(auth.empresa()?.idPublico).toBe('e2');
  });

  it('las llamadas de sesión no llevan la empresa de la pantalla', async () => {
    await entrar('token-1', sesion('token-1', empresa('e1'), 1));
    void firstValueFrom(auth.renovar());

    expect(http.expectOne(API.auth.renovar).request.headers.has('X-Empresa')).toBe(false);
  });

  it('si se inició sesión en otro dispositivo, sale con ese aviso', async () => {
    await entrar();
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const llamada = firstValueFrom(TestBed.inject(HttpClient).get(API.empresas));
    const reemplazada = { title: 'Tu sesión se cerró…', codigo: 'sesion-reemplazada' };

    http.expectOne(API.empresas).flush(reemplazada, { status: 401, statusText: 'Unauthorized' });
    http
      .expectOne(API.auth.renovar)
      .flush(reemplazada, { status: 401, statusText: 'Unauthorized' });

    await expect(llamada).rejects.toBeInstanceOf(HttpErrorResponse);
    expect(auth.autenticado()).toBe(false);
    expect(auth.tomarMotivoSalida()).toBe('reemplazada');
  });

  it('al confirmar el correo entra con las credenciales en memoria solo una vez y solo para ese correo', async () => {
    auth.recordarParaConfirmar({ correo: 'W@e.pe', clave: 'Factura2027' }, true);
    expect(auth.confirmandoRegistro()).toBe(true);
    expect(auth.entrarTrasConfirmar('otro@e.pe')).toBeNull();
    expect(auth.confirmandoRegistro()).toBe(false);

    auth.recordarParaConfirmar({ correo: 'W@e.pe', clave: 'Factura2027' }, false);
    const entrada = auth.entrarTrasConfirmar('w@e.pe');
    expect(entrada).not.toBeNull();
    const promesa = firstValueFrom(entrada!);
    const peticion = http.expectOne(API.auth.iniciarSesion);
    expect(peticion.request.body).toEqual({ correo: 'W@e.pe', clave: 'Factura2027' });
    peticion.flush(sesion('t-confirmado', empresa('e1'), 1));
    expect(await promesa).toBe('sesion');
    expect(auth.entrarTrasConfirmar('w@e.pe')).toBeNull();
  });
});
