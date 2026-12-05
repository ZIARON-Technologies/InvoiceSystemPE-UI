import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';

import { App } from './app';
import { routes } from './app.routes';
import { API } from './core/config/api.config';
import { Sesion } from './core/models/sesion.model';
import { AuthService } from './core/services/auth/auth.service';

const SESION: Sesion = {
  accessToken: 'token',
  expiraEl: '2027-01-15T15:00:00Z',
  usuario: {
    idPublico: 'u1',
    nombres: 'Wilmer',
    apellidoPaterno: 'Gómez',
    apellidoMaterno: 'Prado',
    correo: 'wilmer@ejemplo.pe',
    correoConfirmado: false,
    debeCambiarClave: false,
  },
  empresa: {
    idPublico: 'e1',
    ruc: '20601234565',
    razonSocial: 'Pollería El Buen Sabor S.A.C.',
    perfil: 'Administrador',
    permisos: ['clientes.ver', 'clientes.editar', 'comprobantes.emitir', 'seguridad.administrar'],
  },
  totalEmpresas: 1,
};

describe('App', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter(routes), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    // El menú consulta una vez los permisos de plataforma del usuario (aquí, ninguno).
    http.match(API.plataforma.misPermisos).forEach((solicitud) => solicitud.flush([]));
    http.verify();
  });

  async function navegar(url: string): Promise<HTMLElement> {
    const fixture = TestBed.createComponent(App);
    await TestBed.inject(Router).navigateByUrl(url);
    await fixture.whenStable();
    responderCargasIniciales();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  /** Respuestas mínimas de las consultas que inicia el panel al abrir el inicio. */
  function responderCargasIniciales(): void {
    http.match(API.plan).forEach((solicitud) =>
      solicitud.flush({
        codigo: 'PRUEBA',
        nombre: 'Plan inicial',
        estado: 'Prueba',
        empresasUsadas: 1,
        empresasMaximas: 3,
        usuariosUsados: 1,
        usuariosMaximos: 2,
        comprobantesUsados: 0,
        comprobantesMaximos: 100,
        permiteApi: false,
      }),
    );
    http.match(API.panel.base).forEach((solicitud) =>
      solicitud.flush({
        ventasHoy: 0,
        ventasMes: 0,
        emitidosHoy: 0,
        pendientes: 0,
        rechazados: 0,
        ventasSemana: [],
        ultimosComprobantes: [],
        alertas: [],
      }),
    );
    http.match(API.panel.multiempresa).forEach((solicitud) => solicitud.flush([]));
    http.match(API.plataforma.misPermisos).forEach((solicitud) => solicitud.flush([]));
  }

  async function conSesion(sesion: Sesion = SESION): Promise<void> {
    const auth = TestBed.inject(AuthService);
    const promesa = new Promise<void>((resolve) =>
      auth.iniciarSesion({ correo: 'x', clave: 'y' }).subscribe(() => resolve()),
    );
    http.expectOne(API.auth.iniciarSesion).flush(sesion);
    await promesa;
  }

  it('sin sesión lleva a /auth/login (URL limpia) y recuerda en memoria a dónde se iba', async () => {
    const html = await navegar('/ventas/emitir');

    expect(TestBed.inject(Router).url).toBe('/auth/login');
    expect(TestBed.inject(AuthService).tomarDestino()).toBe('/ventas/emitir');
    expect(html.querySelector('.auth-title')?.textContent).toContain('Inicia sesión');
    expect(html.querySelector('.app-sidebar')).toBeNull();
  });

  it('las direcciones anteriores llevan a /auth', async () => {
    await navegar('/login');
    expect(TestBed.inject(Router).url).toBe('/auth/login');
  });

  it('muestra el registro en /auth/register', async () => {
    const html = await navegar('/auth/register');
    expect(html.querySelector('.auth-title')?.textContent).toContain('Crea tu cuenta');
  });

  it('con sesión muestra el layout con la marca, la empresa y el pie', async () => {
    await conSesion();
    const html = await navegar('/inicio');

    expect(html.querySelector('.app-page-title')?.textContent).toContain('Inicio');
    expect(html.querySelector('.app-sidebar .app-brand-name')?.textContent).toBe('InvoiceSystem');
    expect(html.querySelector('.app-user-empresa')?.textContent).toContain(
      'Pollería El Buen Sabor',
    );
    expect(html.querySelector('.app-footer')?.textContent).toContain('ZIARON Technologies');
  });

  it('un usuario sin empresas ve la invitación a registrar la primera', async () => {
    await conSesion({ ...SESION, empresa: null, totalEmpresas: 0 });
    const html = await navegar('/inicio');

    expect(html.querySelector('.app-elegir-usuario')?.textContent).toContain('Wilmer Gómez');
    expect(html.textContent).toContain('Registra la empresa que vas a gestionar');
  });

  it('con sesión, el inicio de sesión redirige al panel', async () => {
    await conSesion();
    await navegar('/auth/login');

    expect(TestBed.inject(Router).url).toBe('/inicio');
  });

  it('el menú solo muestra lo que permite el perfil', async () => {
    await conSesion({
      ...SESION,
      empresa: { ...SESION.empresa!, perfil: 'Caja', permisos: ['clientes.ver'] },
    });
    const html = await navegar('/inicio');
    const opciones = [...html.querySelectorAll('.app-sidebar .app-menu-label')].map((e) =>
      e.textContent?.trim(),
    );

    expect(opciones).toContain('Catálogos');
    expect(opciones).not.toContain('Seguridad');
    expect(opciones).not.toContain('Ventas');
    expect(html.querySelector('.app-header .ui-btn-brand')).toBeNull();
  });

  it('sin permiso, una pantalla protegida vuelve al inicio', async () => {
    await conSesion({ ...SESION, empresa: { ...SESION.empresa!, permisos: [] } });
    await navegar('/seguridad/usuarios');

    expect(TestBed.inject(Router).url).toBe('/inicio');
  });

  it('con contraseña temporal solo puede ir a cambiarla', async () => {
    await conSesion({ ...SESION, usuario: { ...SESION.usuario, debeCambiarClave: true } });
    const html = await navegar('/inicio');

    expect(TestBed.inject(Router).url).toBe('/auth/change-password');
    expect(html.querySelector('.auth-title')?.textContent).toContain('Crea tu contraseña');
  });

  it('con varias empresas y ninguna elegida, cualquier pantalla lleva a "Elige tu empresa"', async () => {
    await conSesion({ ...SESION, empresa: null, totalEmpresas: 2 });
    const html = await navegar('/ventas/emitir');

    expect(TestBed.inject(Router).url).toBe('/elegir-empresa');
    expect(html.querySelector('.app-sidebar')).toBeNull();
    http
      .expectOne((r) => r.url === API.empresas)
      .flush({
        items: [
          { idPublico: 'e1', ruc: '20601234565', razonSocial: 'Pollería Uno', perfil: 'Emisor' },
          {
            idPublico: 'e2',
            ruc: '20512345671',
            razonSocial: 'Pizzería Dos',
            perfil: 'Administrador',
          },
        ],
        total: 2,
      });
    await TestBed.inject(Router).navigateByUrl('/elegir-empresa');
    const pagina = document.querySelector('app-elegir-empresa') ?? html;
    expect(pagina.textContent).toContain('¿Con qué empresa vas a trabajar?');
    // Después de elegir se abre la pantalla que se pidió.
    expect(TestBed.inject(AuthService).tomarDestino()).toBe('/ventas/emitir');
  });
});
