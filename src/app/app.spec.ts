import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';

import { App } from './app';
import { routes } from './app.routes';
import { API } from './core/config/api.config';
import { Session } from './core/models/session.model';
import { AuthService } from './core/services/auth/auth.service';

const SESSION: Session = {
  accessToken: 'token',
  expiresAt: '2027-01-15T15:00:00Z',
  user: {
    publicId: 'u1',
    names: 'Wilmer',
    paternalSurname: 'Gómez',
    maternalSurname: 'Prado',
    email: 'wilmer@ejemplo.pe',
    emailConfirmed: false,
    mustChangePassword: false,
  },
  company: {
    publicId: 'e1',
    ruc: '20601234565',
    legalName: 'Pollería El Buen Sabor S.A.C.',
    role: 'Administrador',
    permissions: ['customers.view', 'customers.edit', 'documents.issue', 'security.manage'],
  },
  companiesTotal: 1,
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
    http.match(API.platform.myPermissions).forEach((request) => request.flush([]));
    http.match(API.languages).forEach((request) => request.flush([]));
    http.verify();
  });

  async function navigate(url: string): Promise<HTMLElement> {
    const fixture = TestBed.createComponent(App);
    await TestBed.inject(Router).navigateByUrl(url);
    await fixture.whenStable();
    respondInitialLoads();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  /** Respuestas mínimas de las consultas que inicia el panel al abrir el inicio. */
  function respondInitialLoads(): void {
    http.match(API.plan).forEach((request) =>
      request.flush({
        code: 'PRUEBA',
        name: 'Plan inicial',
        status: 'Test',
        usedCompanies: 1,
        maximaCompanies: 3,
        usedUsers: 1,
        maxUsers: 2,
        usedDocuments: 0,
        maxDocuments: 100,
        allowsApi: false,
      }),
    );
    http.match(API.panel.base).forEach((request) =>
      request.flush({
        todaySales: 0,
        monthSales: 0,
        todayIssued: 0,
        pending: 0,
        rejected: 0,
        weekSales: [],
        lastDocuments: [],
        alerts: [],
      }),
    );
    http.match(API.panel.multicompany).forEach((request) => request.flush([]));
    http.match(API.platform.myPermissions).forEach((request) => request.flush([]));
  }

  async function withSession(session: Session = SESSION): Promise<void> {
    const auth = TestBed.inject(AuthService);
    const promise = new Promise<void>((resolve) =>
      auth.signIn({ email: 'x', password: 'y' }).subscribe(() => resolve()),
    );
    http.expectOne(API.auth.signIn).flush(session);
    await promise;
  }

  it('without a session leads to /auth/login (clean URL) and remembers in memory where it was going', async () => {
    const html = await navigate('/sales/issue');

    expect(TestBed.inject(Router).url).toBe('/auth/login');
    expect(TestBed.inject(AuthService).takeDestination()).toBe('/sales/issue');
    expect(html.querySelector('.auth-title')?.textContent).toContain('Inicia sesión');
    expect(html.querySelector('.app-sidebar')).toBeNull();
  });

  it('the old addresses lead to /auth', async () => {
    await navigate('/login');
    expect(TestBed.inject(Router).url).toBe('/auth/login');
  });

  it('shows sign-up at /auth/register', async () => {
    const html = await navigate('/auth/register');
    expect(html.querySelector('.auth-title')?.textContent).toContain('Crea tu cuenta');
  });

  it('with a session shows the layout with the brand, the company and the footer', async () => {
    await withSession();
    const html = await navigate('/start');

    expect(html.querySelector('.app-page-title')?.textContent).toContain('Inicio');
    expect(html.querySelector('.app-sidebar .app-brand-name')?.textContent).toBe('InvoiceSystem');
    expect(html.querySelector('.app-user-company')?.textContent).toContain(
      'Pollería El Buen Sabor',
    );
    expect(html.querySelector('.app-footer')?.textContent).toContain('ZIARON Technologies');
  });

  it('a user without companies sees the invitation to register the first one', async () => {
    await withSession({ ...SESSION, company: null, companiesTotal: 0 });
    const html = await navigate('/start');

    expect(html.querySelector('.app-choose-user')?.textContent).toContain('Wilmer Gómez');
    expect(html.textContent).toContain('Registra tu empresa');
  });

  it('with a session, sign-in redirects to the dashboard', async () => {
    await withSession();
    await navigate('/auth/login');

    expect(TestBed.inject(Router).url).toBe('/start');
  });

  it('the menu only shows what the role allows', async () => {
    await withSession({
      ...SESSION,
      company: { ...SESSION.company!, role: 'Caja', permissions: ['customers.view'] },
    });
    const html = await navigate('/start');
    const options = [...html.querySelectorAll('.app-sidebar .app-menu-label')].map((e) =>
      e.textContent?.trim(),
    );

    expect(options).toContain('Catálogos');
    expect(options).not.toContain('Security');
    expect(options).not.toContain('Ventas');
    expect(html.querySelector('.app-header .ui-btn-brand')).toBeNull();
  });

  it('without permission, a protected screen returns to start', async () => {
    await withSession({ ...SESSION, company: { ...SESSION.company!, permissions: [] } });
    await navigate('/security/users');

    expect(TestBed.inject(Router).url).toBe('/start');
  });

  it('with a temporary password can only go change it', async () => {
    await withSession({ ...SESSION, user: { ...SESSION.user, mustChangePassword: true } });
    const html = await navigate('/start');

    expect(TestBed.inject(Router).url).toBe('/auth/change-password');
    expect(html.querySelector('.auth-title')?.textContent).toContain('Crea tu contraseña');
  });

  it('with several companies and none chosen, any screen leads to company selection', async () => {
    await withSession({ ...SESSION, company: null, companiesTotal: 2 });
    const html = await navigate('/sales/issue');

    expect(TestBed.inject(Router).url).toBe('/choose-company');
    expect(html.querySelector('.app-sidebar')).toBeNull();
    http
      .expectOne((r) => r.url === API.companies)
      .flush({
        items: [
          { publicId: 'e1', ruc: '20601234565', legalName: 'Pollería Uno', role: 'Emisor' },
          {
            publicId: 'e2',
            ruc: '20512345671',
            legalName: 'Pizzería Dos',
            role: 'Administrador',
          },
        ],
        total: 2,
      });
    await TestBed.inject(Router).navigateByUrl('/choose-company');
    const page = document.querySelector('app-choose-company') ?? html;
    expect(page.textContent).toContain('¿Con qué empresa vas a trabajar?');
    // Después de elegir se abre la pantalla que se pidió.
    expect(TestBed.inject(AuthService).takeDestination()).toBe('/sales/issue');
  });
});
