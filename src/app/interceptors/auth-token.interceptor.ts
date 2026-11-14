import { Injectable, Injector } from '@angular/core';
import { HttpBackend, HttpClient, HttpErrorResponse, HttpEvent, HttpHandler, HttpInterceptor, HttpRequest } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import { catchError, map, switchMap } from 'rxjs/operators';
import { environment } from '../../environments/environment';
import { LoginServiceService } from '../services/login-service.service';

/**
 * Adiciona o token de sessão (JWT) a todos os pedidos feitos à API do SM.
 *
 * O token é o mesmo que o LoginService guarda no localStorage após o login
 * ('AuthToken'). O envio é feito no cabeçalho standard:
 *
 *   Authorization: Bearer <token>
 *
 * Notas:
 *  - o token só é enviado para pedidos cujo URL começa por environment.apiUrl,
 *    para nunca o expor a serviços externos;
 *  - os endpoints públicos (login, registo, ativação, sonda) ignoram o cabeçalho,
 *    por isso é seguro enviá-lo sempre que exista;
 *  - num 401 tenta renovar a sessão uma vez (extendSession) e repete o pedido;
 *    se não conseguir, limpa a sessão e volta ao login (sessionExpired=true).
 */
@Injectable()
export class AuthTokenInterceptor implements HttpInterceptor {

  private readonly AUTH_TOKEN_KEY = 'AuthToken';
  // Pedidos de sessão que não podem disparar a renovação (evita ciclos)
  private readonly SEM_RETRY = ['/sm/login', '/sm/isAuthenticated', '/sm/extendSession'];
  // HttpClient sem interceptores: chama o extendSession sem passar por aqui
  private readonly httpSemInterceptor: HttpClient;

  constructor(httpBackend: HttpBackend, private injector: Injector) {
    this.httpSemInterceptor = new HttpClient(httpBackend);
  }

  intercept(req: HttpRequest<any>, next: HttpHandler): Observable<HttpEvent<any>> {
    if (!req.url.startsWith(environment.apiUrl)) {
      return next.handle(req);
    }

    const token = localStorage.getItem(this.AUTH_TOKEN_KEY);
    if (!token || token.length === 0) {
      return next.handle(req);
    }

    return next.handle(this.comToken(req, token)).pipe(
      catchError((erro: any) => {
        if (!(erro instanceof HttpErrorResponse) || erro.status !== 401
          || this.SEM_RETRY.some(rota => req.url.startsWith(environment.apiUrl + rota))) {
          return throwError(() => erro);
        }
        // Token expirado: uma única tentativa de renovar a sessão e repetir o pedido
        return this.renovaSessao(token).pipe(
          switchMap(novoToken => {
            if (!novoToken) {
              this.sessaoExpirada();
              return throwError(() => erro);
            }
            return next.handle(this.comToken(req, novoToken));
          })
        );
      })
    );
  }

  private comToken(req: HttpRequest<any>, token: string): HttpRequest<any> {
    return req.clone({ setHeaders: { Authorization: `Bearer ${token}` } });
  }

  private renovaSessao(token: string): Observable<string> {
    return this.httpSemInterceptor.put<any>(environment.apiUrl + '/sm/extendSession', { token }).pipe(
      map(resposta => {
        const novoToken: string = resposta?.token ?? '';
        if (novoToken) {
          localStorage.setItem(this.AUTH_TOKEN_KEY, novoToken);
          const login = this.injector.get(LoginServiceService).getLoginData();
          if (login && login.user) {
            login.token = novoToken;
            localStorage.setItem('token', JSON.stringify(login));
          }
        }
        return novoToken;
      }),
      catchError(() => of(''))
    );
  }

  private sessaoExpirada(): void {
    // Obtido só aqui, para não criar dependência circular com o HttpClient
    this.injector.get(LoginServiceService).clear();
    this.injector.get(Router).navigate(['/'], { queryParams: { sessionExpired: 'true' }, replaceUrl: true });
  }
}
