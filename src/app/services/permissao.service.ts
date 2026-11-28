import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable, of } from 'rxjs';
import { catchError, map, shareReplay, tap } from 'rxjs/operators';
import { environment } from '../../environments/environment';

/** Códigos das permissões por perfil (permissao.codigo). */
export const VER_FICHAS = 'VER_FICHAS';
export const EDITAR_FICHAS = 'EDITAR_FICHAS';
export const VER_PERFORMANCE = 'VER_PERFORMANCE';
export const GERIR_PRESENCAS = 'GERIR_PRESENCAS';
export const VER_JOGOS = 'VER_JOGOS';
export const EDITAR_JOGOS = 'EDITAR_JOGOS';

/** Permissão de um perfil na gestão (PermissaoData do backend). */
export interface PermissaoAdminData {
  codigo: string;
  nome: string;
  descricao: string | null;
  ativo: boolean;
  omissao: boolean;
  requer: string | null;
}

/** Um perfil configurável com as 6 permissões (PermissaoPerfilData do backend). */
export interface PermissaoPerfilData {
  perfil: string;
  alteradoPor: string | null;
  dataAlteracao: string | number | null;
  permissoes: PermissaoAdminData[];
}

/** Resposta de getPermissoesAdmin. restricoesAceites=false: o servidor recusa (409) retirar permissões. */
export interface PermissoesAdminData {
  restricoesAceites: boolean;
  perfis: PermissaoPerfilData[];
}

/**
 * Permissões do perfil da sessão (PermissaoWS), no padrão do FuncionalidadeService.
 *
 * Lidas uma vez por sessão (garantir) e guardadas em memória; limpas no login e no logout.
 * Erro na leitura = tudo desligado (como o backend), exceto para o ADMIN, que tem sempre tudo.
 * Só decide o que se mostra: quem recusa é o backend.
 * Sem LoginServiceService (o perfil vem do localStorage) para não criar um ciclo de dependências.
 */
@Injectable({
  providedIn: 'root'
})
export class PermissaoService {

  URLGetPermissoes = environment.apiUrl + '/sm/getPermissoes/';
  URLGetPermissoesAdmin = environment.apiUrl + '/sm/getPermissoesAdmin/';
  URLSetPermissoesPerfil = environment.apiUrl + '/sm/setPermissoesPerfil/';
  URLReporPermissoesPerfil = environment.apiUrl + '/sm/reporPermissoesPerfil/';

  private estadoSubject = new BehaviorSubject<Record<string, boolean> | null>(null);
  private pedido$: Observable<void> | null = null;
  private sessao = 0;
  private falhou = false;

  /** Estado por código (null enquanto não carregado). */
  readonly estado$ = this.estadoSubject.asObservable();

  constructor(private http: HttpClient) { }

  /** Carrega as permissões do perfil, uma vez por sessão. Nunca dá erro. */
  garantir(): Observable<void> {
    if (this.estadoSubject.value !== null) { return of(undefined); }
    if (!this.pedido$) {
      const sessao = this.sessao;
      const headers = { 'Content-Type': 'application/json' };
      this.pedido$ = this.http.put<{ codigo: string; ativo: boolean }[]>(this.URLGetPermissoes + environment.tenant_id, {}, { headers }).pipe(
        map(lista => {
          const estado: Record<string, boolean> = {};
          (lista ?? []).forEach(p => estado[p.codigo] = p.ativo === true);
          return { estado, falhou: false };
        }),
        catchError(err => {
          console.error('PermissaoService | garantir | erro', err);
          return of({ estado: {} as Record<string, boolean>, falhou: true });
        }),
        // ignora a resposta se entretanto houve limpar() (logout/login a meio do pedido)
        tap(r => {
          if (sessao === this.sessao) { this.falhou = r.falhou; this.estadoSubject.next(r.estado); this.pedido$ = null; }
        }),
        map(() => undefined),
        shareReplay(1)
      );
    }
    return this.pedido$;
  }

  /** O perfil da sessão tem a permissão? ADMIN: sempre. Outros: falso enquanto não carregado ou com erro. */
  tem(codigo: string): boolean {
    if (this.perfil() === 'ADMIN') { return true; }
    return this.estadoSubject.value?.[codigo] === true;
  }

  /** A leitura falhou (só relevante para perfis que não sejam ADMIN): o ecrã mostra uma mensagem. */
  get erro(): boolean {
    return this.falhou && this.perfil() !== 'ADMIN';
  }

  /** Esquece o estado (login e logout): o próximo garantir() volta a ler. */
  limpar(): void {
    this.sessao++;
    this.pedido$ = null;
    this.falhou = false;
    this.estadoSubject.next(null);
  }

  /** Os 3 perfis configuráveis com as permissões, a omissão e a última alteração (só ADMIN). */
  getPermissoesAdmin(): Observable<PermissoesAdminData> {
    const headers = { 'Content-Type': 'application/json' };
    return this.http.put<PermissoesAdminData>(this.URLGetPermissoesAdmin + environment.tenant_id, {}, { headers });
  }

  /** Grava as 6 permissões de um perfil (só ADMIN). Devolve o perfil atualizado. */
  setPermissoesPerfil(perfil: string, permissoes: { codigo: string; ativo: boolean }[]): Observable<PermissaoPerfilData> {
    const headers = { 'Content-Type': 'application/json' };
    return this.http.put<PermissaoPerfilData>(this.URLSetPermissoesPerfil + environment.tenant_id, { perfil, permissoes }, { headers });
  }

  /** Volta o perfil aos valores por omissão (só ADMIN). Devolve o perfil atualizado. */
  reporPermissoesPerfil(perfil: string): Observable<PermissaoPerfilData> {
    const headers = { 'Content-Type': 'application/json' };
    return this.http.put<PermissaoPerfilData>(this.URLReporPermissoesPerfil + environment.tenant_id, { perfil }, { headers });
  }

  /** Perfil da sessão, em maiúsculas (lido do localStorage, como no equipa.service). */
  perfil(): string {
    try {
      return (JSON.parse(localStorage.getItem('token') ?? '{}')?.perfil ?? '').toUpperCase();
    } catch {
      return '';
    }
  }
}
