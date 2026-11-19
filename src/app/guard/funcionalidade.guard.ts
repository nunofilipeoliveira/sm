import { Injectable } from '@angular/core';
import { CanActivate, ActivatedRouteSnapshot, Router, UrlTree } from '@angular/router';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { FuncionalidadeService } from '../services/funcionalidade.service';

/**
 * Guard por funcionalidade do clube (só afeta o ecrã: quem decide é o backend).
 * A rota indica o código em data.funcionalidade; desligada (ou erro na leitura) volta ao dashboard.
 * Usar depois de AuthGuard e PerfilGuard:
 *   { path: 'x', component: X, canActivate: [AuthGuard, PerfilGuard, FuncionalidadeGuard],
 *     data: { funcionalidade: MICRO_CICLO } }
 */
@Injectable({
  providedIn: 'root'
})
export class FuncionalidadeGuard implements CanActivate {
  constructor(
    private funcionalidadeService: FuncionalidadeService,
    private router: Router
  ) {}

  canActivate(route: ActivatedRouteSnapshot): Observable<boolean | UrlTree> {
    const codigo: string = route.data['funcionalidade'];
    return this.funcionalidadeService.garantir().pipe(
      map(() => this.funcionalidadeService.ativa(codigo) || this.router.createUrlTree(['/dashboard']))
    );
  }
}
