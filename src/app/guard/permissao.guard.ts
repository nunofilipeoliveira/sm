import { Injectable } from '@angular/core';
import { CanActivate, ActivatedRouteSnapshot, Router, UrlTree } from '@angular/router';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { PermissaoService } from '../services/permissao.service';

/**
 * Guard por permissão do perfil (só afeta o ecrã: quem decide é o backend).
 * A rota indica o código em data.permissao. Sem a permissão (ou erro na leitura): STAFF vai para /equipa,
 * os outros para /dashboard. O ATLETA passa sempre: as suas regras são do PerfilGuard e do backend
 * (evita um ciclo de redirecionamentos com a ficha própria).
 * Usar depois de AuthGuard e PerfilGuard:
 *   { path: 'x', component: X, canActivate: [AuthGuard, PerfilGuard, PermissaoGuard], data: { permissao: VER_FICHAS } }
 */
@Injectable({
  providedIn: 'root'
})
export class PermissaoGuard implements CanActivate {
  constructor(
    private permissaoService: PermissaoService,
    private router: Router
  ) {}

  canActivate(route: ActivatedRouteSnapshot): Observable<boolean | UrlTree> {
    const codigo: string = route.data['permissao'];
    return this.permissaoService.garantir().pipe(
      map(() => {
        const perfil = this.permissaoService.perfil();
        if (perfil === 'ATLETA' || this.permissaoService.tem(codigo)) { return true; }
        return this.router.createUrlTree([perfil === 'STAFF' ? '/equipa' : '/dashboard']);
      })
    );
  }

}
