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
import { apiResponseInterceptor } from '../../interceptors/api-response.interceptor';
import { SessionCompany, Session } from '../../models/session.model';
import { AuthService, PATH_CHOOSE_COMPANY, AUTH_PATHS } from './auth.service';
import { ReauthenticationService } from './reauthentication.service';

const company = (publicId: string): SessionCompany => ({
  publicId,
  ruc: '20601234565',
  legalName: `Empresa ${publicId}`,
  role: 'Administrador',
  permissions: [],
});

const session = (token: string, active: SessionCompany | null = null, companiesTotal = 0): Session => ({
  accessToken: token,
  expiresAt: '2027-01-15T15:00:00Z',
  user: {
    publicId: 'u1',
    names: 'Wilmer',
    paternalSurname: 'Gómez',
    maternalSurname: 'Prado',
    email: 'w@e.pe',
    emailConfirmed: false,
    mustChangePassword: false,
  },
  company: active,
  companiesTotal,
});

describe('AuthService and interceptor', () => {
  let auth: AuthService;
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor, apiResponseInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    auth = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  async function enter(token = 'token-1', response = session(token)): Promise<void> {
    const promise = firstValueFrom(auth.signIn({ email: 'w@e.pe', password: 'Factura2027' }));
    http.expectOne(API.auth.signIn).flush(response);
    await promise;
  }

  it('keeps the token only in memory', async () => {
    await enter();

    expect(auth.authenticated()).toBe(true);
    expect(auth.token()).toBe('token-1');
    expect(
      JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }),
    ).not.toContain('token-1');
  });

  it('with two-step verification, the password alone neither opens a session nor stores a token', async () => {
    const step1 = firstValueFrom(auth.signIn({ email: 'w@e.pe', password: 'Factura2027' }));
    http
      .expectOne(API.auth.signIn)
      .flush(
        { requiresSecondFactor: true, challenge: 'd-1', expiresAt: '2027-01-15T14:05:00Z' },
        { status: 202, statusText: 'Accepted' },
      );

    expect(await step1).toBe('secondFactor');
    expect(auth.authenticated()).toBe(false);
    expect(auth.token()).toBeNull();
    expect(auth.pendingSecondFactor()).toBe(true);
    expect(auth.secondFactorExpires()).toBe('2027-01-15T14:05:00Z');

    const step2 = firstValueFrom(auth.verifySecondFactor('123456'));
    const request = http.expectOne(API.auth.secondFactor);
    expect(request.request.body).toEqual({ challenge: 'd-1', code: '123456' });
    request.flush(session('token-mfa'));
    await step2;

    expect(auth.token()).toBe('token-mfa');
    expect(auth.pendingSecondFactor()).toBe(false);
  });

  it('a wrong code does not open a session and discarding the step forgets it', async () => {
    const step1 = firstValueFrom(auth.signIn({ email: 'w@e.pe', password: 'Factura2027' }));
    http
      .expectOne(API.auth.signIn)
      .flush({ requiresSecondFactor: true, challenge: 'd-2', expiresAt: '2027-01-15T14:05:00Z' });
    await step1;

    const step2 = firstValueFrom(auth.verifySecondFactor('000000'));
    http
      .expectOne(API.auth.secondFactor)
      .flush({ title: 'El código no es correcto.' }, { status: 401, statusText: 'Unauthorized' });
    await expect(step2).rejects.toBeInstanceOf(HttpErrorResponse);
    expect(auth.authenticated()).toBe(false);
    expect(auth.pendingSecondFactor()).toBe(true);

    auth.discardSecondFactor();
    expect(auth.pendingSecondFactor()).toBe(false);
  });

  it('restores the session with the cookie and does not fail if there is none', async () => {
    const withoutSession = auth.restore();
    http
      .expectOne(API.auth.renew)
      .flush({ title: 'Tu sesión venció.' }, { status: 401, statusText: 'Unauthorized' });
    await withoutSession;
    expect(auth.authenticated()).toBe(false);

    const withSession = auth.restore();
    http.expectOne(API.auth.renew).flush(session('token-r'));
    await withSession;
    expect(auth.token()).toBe('token-r');
  });

  it('adds the token and, on a 401, renews once and retries the call', async () => {
    await enter();
    const client = TestBed.inject(HttpClient);
    const a = firstValueFrom(client.get(API.companies));
    const b = firstValueFrom(client.get(API.companies));

    const first = http.match(API.companies);
    expect(first.map((r) => r.request.headers.get('Authorization'))).toEqual([
      'Bearer token-1',
      'Bearer token-1',
    ]);
    first.forEach((r) => r.flush(null, { status: 401, statusText: 'Unauthorized' }));

    http.expectOne(API.auth.renew).flush(session('token-2'));
    const repeated = http.match(API.companies);
    expect(repeated.map((r) => r.request.headers.get('Authorization'))).toEqual([
      'Bearer token-2',
      'Bearer token-2',
    ]);
    repeated.forEach((r) => r.flush({ items: [], total: 0 }));

    await expect(Promise.all([a, b])).resolves.toHaveLength(2);
  });

  it('a critical action asks to confirm identity and is retried with the new token', async () => {
    await enter();
    const reauth = TestBed.inject(ReauthenticationService);
    const call = firstValueFrom(TestBed.inject(HttpClient).post(API.security.roles, {}));

    http.expectOne(API.security.roles).flush(
      {
        status: false,
        value: null,
        message: 'Confirma tu identidad.',
        errorCode: 'reauthentication-required',
        messageCode: 'HttpErrors.Message008',
        metadata: { requiresCode: true },
      },
      { status: 403, statusText: 'Forbidden' },
    );
    expect(reauth.order()).toEqual({ requiresCode: true });

    auth.replaceToken('token-reauth', '2027-01-15T15:10:00Z');
    reauth.finish(true);
    const repeated = http.expectOne(API.security.roles);
    expect(repeated.request.headers.get('Authorization')).toBe('Bearer token-reauth');
    repeated.flush({ publicId: 'p1' });

    await expect(call).resolves.toEqual({ publicId: 'p1' });
    expect(reauth.order()).toBeNull();
  });

  it('if identity is not confirmed, the critical action is not performed', async () => {
    await enter();
    const reauth = TestBed.inject(ReauthenticationService);
    const call = firstValueFrom(
      TestBed.inject(HttpClient).delete(`${API.security.users}/u2`),
    );

    http
      .expectOne(`${API.security.users}/u2`)
      .flush({ code: 'reauthentication-required' }, { status: 403, statusText: 'Forbidden' });
    expect(reauth.order()).toEqual({ requiresCode: false });
    reauth.finish(false);

    await expect(call).rejects.toBeInstanceOf(HttpErrorResponse);
    expect(auth.token()).toBe('token-1');
  });

  it('if it cannot renew, signs out with the expired-session notice', async () => {
    await enter();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const call = firstValueFrom(TestBed.inject(HttpClient).get(API.companies));

    http.expectOne(API.companies).flush(null, { status: 401, statusText: 'Unauthorized' });
    http.expectOne(API.auth.renew).flush(null, { status: 401, statusText: 'Unauthorized' });

    await expect(call).rejects.toBeInstanceOf(HttpErrorResponse);
    expect(auth.authenticated()).toBe(false);
    expect(navigate).toHaveBeenCalledWith([AUTH_PATHS.login]);
    expect(auth.takeOutputReason()).toBe('expired');
    expect(auth.takeOutputReason()).toBeNull();
  });

  it('does not send the token to other domains', async () => {
    await enter();
    void firstValueFrom(TestBed.inject(HttpClient).get('https://otro.pe/datos'));

    expect(http.expectOne('https://otro.pe/datos').request.headers.has('Authorization')).toBe(
      false,
    );
  });

  it('on sign-out notifies the API and returns to sign-in', async () => {
    await enter();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    auth.signOut();

    http.expectOne(API.auth.signOut).flush(null, { status: 204, statusText: 'No Content' });
    expect(auth.token()).toBeNull();
    expect(navigate).toHaveBeenCalledWith([AUTH_PATHS.login]);
    expect(auth.takeOutputReason()).toBe('signed-out');
  });

  it('with several companies and none chosen, asks to choose the company after signing in', async () => {
    auth.rememberDestination('/sales/issue');
    await enter('token-1', session('token-1', null, 3));

    expect(auth.mustChooseCompany()).toBe(true);
    expect(auth.destinationAfterEnter()).toBe(PATH_CHOOSE_COMPANY);
    // La pantalla pendiente se abre después de elegir.
    expect(auth.takeDestination()).toBe('/sales/issue');
  });

  it('with one company signs in directly', async () => {
    await enter('token-1', session('token-1', company('e1'), 1));

    expect(auth.mustChooseCompany()).toBe(false);
    expect(auth.destinationAfterEnter()).toBe('/start');
  });

  it('every call carries the active screen company and keeps it when retried after renewing', async () => {
    await enter('token-1', session('token-1', company('e1'), 2));
    const call = firstValueFrom(TestBed.inject(HttpClient).get(API.series));

    http.expectOne(API.series).flush(null, { status: 401, statusText: 'Unauthorized' });
    // Mientras tanto, en otra pestaña se cambió a la empresa e2.
    http.expectOne(API.auth.renew).flush(session('token-2', company('e2'), 2));
    const repeated = http.expectOne(API.series);

    expect(repeated.request.headers.get('X-Company')).toBe('e1');
    expect(repeated.request.headers.get('Authorization')).toBe('Bearer token-2');
    repeated.flush(
      { title: 'Cambiaste de empresa en otra pestaña.', code: 'company-changed' },
      { status: 409, statusText: 'Conflict' },
    );
    await expect(call).rejects.toBeInstanceOf(HttpErrorResponse);
    expect(auth.company()?.publicId).toBe('e2');
  });

  it('session calls do not carry the active screen company', async () => {
    await enter('token-1', session('token-1', company('e1'), 1));
    void firstValueFrom(auth.renew());

    expect(http.expectOne(API.auth.renew).request.headers.has('X-Company')).toBe(false);
  });

  it('if signed in on another device, exits with that notice', async () => {
    await enter();
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const call = firstValueFrom(TestBed.inject(HttpClient).get(API.companies));
    const replaced = { title: 'Tu sesión se cerró…', code: 'session-replaced' };

    http.expectOne(API.companies).flush(replaced, { status: 401, statusText: 'Unauthorized' });
    http
      .expectOne(API.auth.renew)
      .flush(replaced, { status: 401, statusText: 'Unauthorized' });

    await expect(call).rejects.toBeInstanceOf(HttpErrorResponse);
    expect(auth.authenticated()).toBe(false);
    expect(auth.takeOutputReason()).toBe('replaced');
  });

  it('after confirming the email signs in with the in-memory credentials only once and only for that email', async () => {
    auth.rememberForConfirm({ email: 'W@e.pe', password: 'Factura2027' }, true);
    expect(auth.recordConfirming()).toBe(true);
    expect(auth.enterAfterConfirm('otro@e.pe')).toBeNull();
    expect(auth.recordConfirming()).toBe(false);

    auth.rememberForConfirm({ email: 'W@e.pe', password: 'Factura2027' }, false);
    const input = auth.enterAfterConfirm('w@e.pe');
    expect(input).not.toBeNull();
    const promise = firstValueFrom(input!);
    const request = http.expectOne(API.auth.signIn);
    expect(request.request.body).toEqual({ email: 'W@e.pe', password: 'Factura2027' });
    request.flush(session('t-confirmed', company('e1'), 1));
    expect(await promise).toBe('session');
    expect(auth.enterAfterConfirm('w@e.pe')).toBeNull();
  });
});
