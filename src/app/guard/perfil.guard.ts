import { Injectable } from '@angular/core';
import { CanActivate, ActivatedRouteSnapshot, RouterStateSnapshot, Router, UrlTree } from '@angular/router';
import { LoginServiceService } from '../services/login-service.service';

/**
 * Guard de controlo de acesso por perfil (só afeta o ecrã: quem decide é o backend).
 *  - ATLETA: só entra em rotas com data.atleta === true; em fichaJogador/:id só na própria ficha.
 *    Caso contrário volta à própria ficha.
 *  - STAFF: só entra em rotas com data.staff === true; caso contrário vai para /equipa (não tem Dashboard).
 *  - Outros perfis (nulo = UTILIZADOR): se a rota tiver data.perfis e não incluir o perfil,
 *    volta ao dashboard.
 */
@Injectable({
  providedIn: 'root'
})
export class PerfilGuard implements CanActivate {
  constructor(
    private loginService: LoginServiceService,
    private router: Router
  ) {}

  canActivate(route: ActivatedRouteSnapshot, state: RouterStateSnapshot): boolean | UrlTree {
    const login = this.loginService.getLoginData();
    const perfil = (login?.perfil || 'UTILIZADOR').toUpperCase();

    if (perfil === 'ATLETA') {
      if (login.idJogador == null) { // sessão inconsistente: sem ficha para onde voltar
        this.loginService.clear();
        return false;
      }
      const fichaPropria = this.router.createUrlTree(['/fichaJogador', login.idJogador]);
      if (route.data['atleta'] !== true) {
        return fichaPropria;
      }
      if (route.routeConfig?.path === 'fichaJogador/:id' && Number(route.paramMap.get('id')) !== login.idJogador) {
        return fichaPropria;
      }
      return true;
    }

    if (perfil === 'STAFF') {
      return route.data['staff'] === true ? true : this.router.createUrlTree(['/equipa']);
    }

    const perfis: string[] | undefined = route.data['perfis'];
    if (perfis && !perfis.includes(perfil)) {
      console.warn('PerfilGuard: Acesso negado a', state.url, '(perfil:', perfil + ')');
      return this.router.createUrlTree(['/dashboard']);
    }
    return true;
  }
}
