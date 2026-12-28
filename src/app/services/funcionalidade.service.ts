import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable, of } from 'rxjs';
import { catchError, map, shareReplay, tap } from 'rxjs/operators';
import { environment } from '../../environments/environment';

/** Código da funcionalidade Micro Ciclo (funcionalidade.codigo). */
export const MICRO_CICLO = 'MICRO_CICLO';

/** Entrada com impressão digital (passkeys); só o super-utilizador liga ou desliga (o backend decide). */
export const LOGIN_PASSKEY = 'LOGIN_PASSKEY';

/** Item de getFuncionalidadesAdmin / setFuncionalidade (FuncionalidadeData do backend). */
export interface FuncionalidadeAdminData {
  codigo: string;
  nome: string;
  descricao: string | null;
  ativo: boolean;
  alteradoPor: string | null;
  dataAlteracao: string | number | null;
  impactoDesligar: string | null;
}

/**
 * Funcionalidades ativas no clube (tenant). Endpoints em FuncionalidadeWS.
 *
 * O estado é lido uma vez por sessão (garantir) e fica em memória. Erro na leitura (ex.: backend antigo)
 * = tudo desligado. É limpo no login e no logout, e atualizado quando o ADMIN grava (atualiza).
 * Só decide o que se mostra: quem recusa as operações é o backend.
 *
 * Uso numa rota: canActivate: [AuthGuard, PerfilGuard, FuncionalidadeGuard], data: { funcionalidade: MICRO_CICLO }.
 * Uso num componente: subscrever estado$ (ou garantir()) e perguntar ativa(MICRO_CICLO).
 */
@Injectable({
  providedIn: 'root'
})
export class FuncionalidadeService {

  URLGetFuncionalidades = environment.apiUrl + '/sm/getFuncionalidades/';
  URLGetFuncionalidadesAdmin = environment.apiUrl + '/sm/getFuncionalidadesAdmin/';
  URLSetFuncionalidade = environment.apiUrl + '/sm/setFuncionalidade/';

  private estadoSubject = new BehaviorSubject<Record<string, boolean> | null>(null);
  private pedido$: Observable<void> | null = null;
  private sessao = 0;

  /** Estado por código (null enquanto não carregado). */
  readonly estado$ = this.estadoSubject.asObservable();

  constructor(private http: HttpClient) { }

  /** Carrega o estado do tenant, uma vez por sessão. Nunca dá erro. */
  garantir(): Observable<void> {
    if (this.estadoSubject.value !== null) { return of(undefined); }
    if (!this.pedido$) {
      const sessao = this.sessao;
      const headers = { 'Content-Type': 'application/json' };
      this.pedido$ = this.http.put<{ codigo: string; ativo: boolean }[]>(this.URLGetFuncionalidades + environment.tenant_id, {}, { headers }).pipe(
        map(lista => {
          const estado: Record<string, boolean> = {};
          (lista ?? []).forEach(f => estado[f.codigo] = f.ativo === true);
          return estado;
        }),
        catchError(err => {
          console.error('FuncionalidadeService | garantir | erro', err);
          return of({} as Record<string, boolean>);
        }),
        // ignora a resposta se entretanto houve limpar() (logout/login a meio do pedido)
        tap(estado => { if (sessao === this.sessao) { this.estadoSubject.next(estado); this.pedido$ = null; } }),
        map(() => undefined),
        shareReplay(1)
      );
    }
    return this.pedido$;
  }

  /** A funcionalidade está ativa no clube? Falso enquanto não carregado. */
  ativa(codigo: string): boolean {
    return this.estadoSubject.value?.[codigo] === true;
  }

  /** Atualiza o estado em memória da sessão atual (depois de gravar). */
  atualiza(codigo: string, ativo: boolean): void {
    this.estadoSubject.next({ ...(this.estadoSubject.value ?? {}), [codigo]: ativo });
  }

  /** Esquece o estado (login e logout): o próximo garantir() volta a ler. */
  limpar(): void {
    this.sessao++;
    this.pedido$ = null;
    this.estadoSubject.next(null);
  }

  /** Catálogo com o estado, quem alterou e quando (só ADMIN). */
  getFuncionalidadesAdmin(): Observable<FuncionalidadeAdminData[]> {
    const headers = { 'Content-Type': 'application/json' };
    return this.http.put<FuncionalidadeAdminData[]>(this.URLGetFuncionalidadesAdmin + environment.tenant_id, {}, { headers });
  }

  /** Liga ou desliga a funcionalidade no clube (só ADMIN). Devolve o item atualizado. */
  setFuncionalidade(codigo: string, ativo: boolean): Observable<FuncionalidadeAdminData> {
    const headers = { 'Content-Type': 'application/json' };
    return this.http.put<FuncionalidadeAdminData>(this.URLSetFuncionalidade + environment.tenant_id, { codigo, ativo }, { headers });
  }
}
