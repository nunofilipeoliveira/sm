import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';
import { Router } from '@angular/router';
import { Subject, Observable } from 'rxjs';
import { of } from 'rxjs'
import { map, catchError } from 'rxjs/operators';
import { EquipaService } from './equipa.service';
import { PresencaService } from './presenca.service';
import { FuncionalidadeService } from './funcionalidade.service';
import { PermissaoService } from './permissao.service';
import { UtilizadorData } from '../pages/gestaoutilizador/UtilizadorData';
import { UtilizadorParaAtivarData } from '../pages/gestaoutilizador/UtilizadorParaAtivarData';
import e from 'express';

@Injectable({
  providedIn: 'root'
})
export class LoginServiceService {

  private userLoggedIn = new Subject<boolean>();


  parmJson: string = ""
  urlTmp: string = "";
  errows: boolean = false;
  loginData!: loginData; // Pode ser inicializado como null ou com valores padrão
  private AUTH_TOKEN_KEY = 'AuthToken'; // Chave para armazenar o token no localStorage
  private estadoAdministracao: EstadoAdministracao = estadoAdministracaoInicial();

  constructor(private http: HttpClient, private router: Router, private equipaService: EquipaService, private presencaService: PresencaService, private funcionalidadeService: FuncionalidadeService, private permissaoService: PermissaoService) {
    this.isAuthenticated().subscribe((isAuth: boolean) => {
      this.userLoggedIn.next(isAuth);
    }); // Inicializa com o estado de autenticação atual
  }



  login(user: string, pass: string): Observable<any> {
    const headers = { 'Content-Type': 'application/json' };
    const body = { user: user, pwd: pass, tenant_id: environment.tenant_id };
    this.urlTmp = environment.apiUrl + "/sm/login";

    console.log("URL", this.urlTmp);
    //console.log("json", body);

    // Assumindo que o backend retorna um objeto com o token (ex: { ..., token: 'seu_token_jwt' })
    return this.http.put<any>(this.urlTmp, body, { headers });
  }

  // Novo método para armazenar o token
  setAuthToken(token: string): void {
    localStorage.removeItem(this.AUTH_TOKEN_KEY);
    localStorage.setItem(this.AUTH_TOKEN_KEY, token);
  }

  // Novo método para obter o token
  getAuthToken(): string | null {
    return localStorage.getItem(this.AUTH_TOKEN_KEY);
  }


  // Método para verificar se o token é válido
  isAuthenticated(): Observable<boolean> {
    const token = this.getAuthToken();
    this.urlTmp = environment.apiUrl + "/sm/isAuthenticated";


    if (!token) {
      console.warn('LoginService: Nenhum token encontrado. Usuário não autenticado.');
      return new Observable<boolean>(observer => {
        observer.next(false);
        observer.complete();
      });
    }
    // Chama o backend para validar o token
    console.info('LoginService: Token encontrado, validando...');
    return this.http.put<boolean>(`${this.urlTmp}`, { token }).pipe(
      catchError(err => {
        console.error('Erro de autenticação', err);
        return of(false);
      })
    );
  }





  // Novo método para validar o token no backend
  validateAuthToken(): Observable<any> {
    const token = this.getAuthToken();
    const headers = { 'Content-Type': 'application/json' };
    this.parmJson = "{\"token\":\"" + token + "\"}";
    this.urlTmp = environment.apiUrl + "/sm/isAuthenticated";

    console.log("URL", this.urlTmp);

    // Assumindo que o backend retorna um objeto com o token (ex: { ..., token: 'seu_token_jwt' })
    return this.http.put<any>(this.urlTmp, this.parmJson, { headers });
  }

  getHistoricoLogins() {
    const headers = { 'Content-Type': 'application/json' };
    this.urlTmp = environment.apiUrl + "/sm/gethistoricoLogins";
    console.log("URL", this.urlTmp);
    //console.log("json", this.parmJson);
    return this.http.put<any>(this.urlTmp, this.parmJson, { headers });
  }

  // O servidor usa o user, o perfil e os escalões da linha pendente do código
  createUser(parmCode: string, parmPassWord: string) {
    const headers = { 'Content-Type': 'application/json' };
    const body = { code: parmCode, password: parmPassWord };
    this.urlTmp = environment.apiUrl + "/sm/createuser/" + environment.tenant_id;
    console.log("URL", this.urlTmp);

    return this.http.put<any>(this.urlTmp, body, { headers });
  }

  validateCode(parmCode: string) {
    const headers = { 'Content-Type': 'application/json' };
    this.urlTmp = environment.apiUrl + "/sm/activateuser/" + parmCode;
    return this.http.put<any>(this.urlTmp, { headers });
  }

  setLogin(parmLogin: loginData) {
    this.loginData = parmLogin;
    console.log("loginService - setLogin");
    this.userLoggedIn.next(true); // Notifica que o utilizador está logado
  }

  getLoginData(): loginData {
    console.log("loginService - getLogin");
    // Se loginData não estiver definido, tenta carregar do localStorage (se necessário)
    // ou redireciona para login se não houver sessão ativa.
    if (!this.loginData && this.isAuthenticated()) {
      const loginTokenString = localStorage.getItem('token');
      if (loginTokenString) {
        this.loginData = JSON.parse(loginTokenString) as loginData;
        // Limpa a password guardada por versões anteriores da aplicação
        if ('password' in this.loginData) {
          delete (this.loginData as any).password;
          localStorage.setItem('token', JSON.stringify(this.loginData));
        }
        return this.loginData;
      } else {
        this.router.navigate(['/']);
      }

      return {} as loginData; // Retorna um objeto vazio para evitar erros de tipo
    } else if (!this.isAuthenticated()) {
      console.log("loginService - Não autenticado, redirecionando para login.");
      this.router.navigate(['/']);
      return {} as loginData; // Retorna um objeto vazio para evitar erros de tipo
    }
    return this.loginData;
  }

  clear() {
    console.log("loginService - Clear");
    // Limpa o token e os dados de login
    localStorage.removeItem(this.AUTH_TOKEN_KEY);
    localStorage.removeItem("UserLogin"); // Manter se ainda for usado para algo específico
    localStorage.removeItem("idequipa_escalao");
    localStorage.removeItem("descritivo_escalao");
    localStorage.removeItem('token'); // Limpa o token do localStorage
    localStorage.removeItem("jogadores_selecionados");
    localStorage.removeItem("convocatoria_jogo");
    localStorage.removeItem("convocatoria_jogo_id");
    this.loginData = {} as loginData; // Limpa os dados em memória
    this.estadoAdministracao = estadoAdministracaoInicial();
    this.equipaService.clear(); // Limpa os dados da equipa
    this.presencaService.clear(); // Limpa os dados de presença
    this.funcionalidadeService.limpar(); // A próxima sessão volta a ler as funcionalidades do clube
    this.permissaoService.limpar(); // e as permissões do perfil
    this.userLoggedIn.next(false); // Notifica que o utilizador fez logout
    this.router.navigate(['/']); // Redireciona para a página de login

  }

  clearEquipa() {
    console.log("loginService - clearEquipa");
    // Limpa o token e os dados de login
    localStorage.removeItem("idequipa_escalao");
    localStorage.removeItem("descritivo_escalao");
    this.equipaService.clear(); // Limpa os dados da equipa
    this.presencaService.clear(); // Limpa os dados de presença

  }




  getUserLoggedIn(): Observable<boolean> {
    return this.userLoggedIn.asObservable();
  }

  setUserLoggedIn(userLoggedIn: boolean) {
    this.userLoggedIn.next(userLoggedIn);
  }


  extendSession(): Observable<string> {
    const token = this.getAuthToken(); // Obtém o token atual
    const headers = { 'Content-Type': 'application/json' };
    const body = { token }; // Corpo da requisição com o token
    this.urlTmp = environment.apiUrl + "/sm/extendSession"; // URL do endpoint
    console.log("URL", this.urlTmp);
    // Faz a requisição PUT para estender a sessão
    return this.http.put<any>(this.urlTmp, body, { headers }).pipe( // Use 'any' para o tipo de retorno
      map(response => {
        const newToken = response.token; // Acessa a propriedade 'token' do objeto JSON
        if (newToken) {
          this.setAuthToken(newToken); // Armazena o novo token
          this.loginData.token = newToken; // Atualiza o token em loginData
          return newToken; // Retorna o novo token
        } else {
          console.warn("Nenhum novo token recebido.");
          return ''; // Retorna uma string vazia se não houver novo token
        }
      }),
      catchError(error => {
        console.error("Erro ao estender a sessão:", error);
        return of(''); // Retorna uma string vazia em caso de erro
      })
    );
  }


  getAllUser() {
    const headers = { 'Content-Type': 'application/json' };
    this.urlTmp = environment.apiUrl + "/sm/getAllUser/" + + environment.tenant_id;
    console.log("URL", this.urlTmp);
    return this.http.put<any>(this.urlTmp, { headers });
  }

  getUser(parmIdUser: number) {
    const headers = { 'Content-Type': 'application/json' };
    this.urlTmp = environment.apiUrl + "/sm/getUser/" + parmIdUser + '/' + environment.tenant_id;
    console.log("URL", this.urlTmp);
    return this.http.put<any>(this.urlTmp, { headers });
  }


  getEscaloesByUser(parmIdUser: number) {
    const headers = { 'Content-Type': 'application/json' };
    this.urlTmp = environment.apiUrl + "/sm/getEscaloesByUser/" + parmIdUser;
    console.log("URL", this.urlTmp);
    return this.http.put<any>(this.urlTmp, { headers });
  }

  // NOVO MÉTODO: Atualiza o usuário e seus escalões
  updateUserWithEscaloes(userId: number, escalaoIds: number[]): Observable<any> {
    const headers = { 'Content-Type': 'application/json' };
    const body = {

      escalaoIds: escalaoIds,

    };
    // ATENÇÃO: Você precisará criar este endpoint no seu backend para receber e processar esses dados.
    const url = `${environment.apiUrl}/sm/updateUserWithEscaloes/${userId}`;
    return this.http.put<any>(url, body, { headers });
  }


  //ATUALIZAR DADOS DO UTILIZADOR
  updateUser(userId: number, userData: UtilizadorData): Observable<any> {
    const headers = { 'Content-Type': 'application/json' };
    const url = `${environment.apiUrl}/sm/updateUser/${userId}`;
    return this.http.put<any>(url, userData, { headers });
  }

  createUserToAtivate(userData: UtilizadorParaAtivarData): Observable<any> {
    const headers = { 'Content-Type': 'application/json' };
    const url = `${environment.apiUrl}/sm/createUtilizador/${environment.tenant_id}`;
    console.log('URL:', url);
    return this.http.put<any>(url, userData, { headers });
  }


  getAllUserWait() {
    const headers = { 'Content-Type': 'application/json' };
    this.urlTmp = environment.apiUrl + "/sm/getAllUserWait/" + + environment.tenant_id;
    console.log("URL", this.urlTmp);
    return this.http.put<any>(this.urlTmp, { headers });
  }

  // Método para reenviar email de ativação (exemplo)
  reenviarEmailAtivacao(userData: UtilizadorParaAtivarData): Observable<any> {
    const headers = { 'Content-Type': 'application/json' };
    // Adapte esta URL e o corpo da requisição para o seu endpoint de backend real
    const url = `${environment.apiUrl}/sm/reenviarEmailAtivacao/` + environment.tenant_id;
    console.log(' URL:', url);

    // Retorne um Observable, simulando uma chamada HTTP
    return this.http.put<any>(url, userData, { headers });
  }

  getUserbyUserName(userName: String): Observable<any> {
    const headers = { 'Content-Type': 'application/json' };
    const url = `${environment.apiUrl}/sm/getUserByUserName/${userName}` + '/' + environment.tenant_id;
    console.log(' URL:', url);
    // o endpoint não lê corpo (só parâmetros na rota): corpo vazio e headers nas opções
    return this.http.put<any>(url, {}, { headers });
  }

  enableUser(userId: number): Observable<any> {
    const headers = { 'Content-Type': 'application/json' };
    const url = `${environment.apiUrl}/sm/enableUser/${userId}`;
    console.log('LoginService: Habilitando usuário:', userId);
    console.log(' URL:', url);
    return this.http.put<any>(url, { headers });
  }

  disableUser(userId: number): Observable<any> {
    const headers = { 'Content-Type': 'application/json' };
    const url = `${environment.apiUrl}/sm/disableUser/${userId}`;
    console.log('LoginService: Desabilitando usuário:', userId);
    console.log(' URL:', url);
    return this.http.put<any>(url, { headers });
  }

  resetPWD(userId: number): Observable<any> {
    const headers = { 'Content-Type': 'application/json' };
    const url = `${environment.apiUrl}/sm/resetPWD/${userId}`;
    console.log('LoginService: Resetando senha do usuário:', userId);
    console.log(' URL:', url);
    return this.http.put<any>(url, { headers });
  }

  // Convida um jogador a aceder à sua ficha (só ADMIN). Devolve o código gerado.
  convidarAtleta(idJogador: number, user: string, email: string): Observable<any> {
    const headers = { 'Content-Type': 'application/json' };
    const url = `${environment.apiUrl}/sm/convidarAtleta/${environment.tenant_id}`;
    console.log(' URL:', url);
    return this.http.put<any>(url, { idJogador: idJogador, user: user, email: email }, { headers });
  }

  // Estado da conta de atleta de um jogador: SEM_CONTA, PENDENTE, ATIVA, DESATIVADA ou AGUARDA_PASSWORD
  getAcessoAtleta(idJogador: number): Observable<any> {
    const headers = { 'Content-Type': 'application/json' };
    const url = `${environment.apiUrl}/sm/getAcessoAtleta/${idJogador}/${environment.tenant_id}`;
    console.log(' URL:', url);
    return this.http.put<any>(url, { headers });
  }

  // Estado de acesso de todos os jogadores ativos do tenant (uma linha por jogador, com idJogador)
  getAcessoAtletas(): Observable<any> {
    const headers = { 'Content-Type': 'application/json' };
    const url = `${environment.apiUrl}/sm/getAcessoAtletas/${environment.tenant_id}`;
    console.log(' URL:', url);
    return this.http.put<any>(url, { headers });
  }

  // Convida um elemento do staff a ter conta (só ADMIN). O perfil e as equipas vêm do plantel. Devolve o código gerado.
  convidarStaff(idStaff: number, user: string, email: string): Observable<any> {
    const headers = { 'Content-Type': 'application/json' };
    const url = `${environment.apiUrl}/sm/convidarStaff/${environment.tenant_id}`;
    console.log(' URL:', url);
    return this.http.put<any>(url, { idStaff: idStaff, user: user, email: email }, { headers });
  }

  // Estado da conta de um elemento do staff (mesmo formato do getAcessoAtleta, com idStaff, perfil e temContaAtleta)
  getAcessoStaff(idStaff: number): Observable<any> {
    const headers = { 'Content-Type': 'application/json' };
    const url = `${environment.apiUrl}/sm/getAcessoStaff/${idStaff}/${environment.tenant_id}`;
    console.log(' URL:', url);
    return this.http.put<any>(url, { headers });
  }

  // Estado de acesso de todos os elementos do staff ativos do tenant (uma linha por elemento, com idStaff)
  getAcessoStaffs(): Observable<any> {
    const headers = { 'Content-Type': 'application/json' };
    const url = `${environment.apiUrl}/sm/getAcessoStaffs/${environment.tenant_id}`;
    console.log(' URL:', url);
    return this.http.put<any>(url, { headers });
  }

  // ===== Administração › Atletas: ativar, desativar e unificar fichas =====
  getAtletasAdmin(): Observable<any> {
    return this.http.put<any>(`${environment.apiUrl}/sm/getAtletasAdmin/${environment.tenant_id}`, {});
  }

  previewDesativarJogador(idJogador: number): Observable<any> {
    return this.http.put<any>(`${environment.apiUrl}/sm/previewDesativarJogador/${idJogador}/${environment.tenant_id}`, {});
  }

  desativarJogador(idJogador: number): Observable<any> {
    return this.http.put<any>(`${environment.apiUrl}/sm/desativarJogador/${idJogador}/${environment.tenant_id}`, {});
  }

  reativarJogador(idJogador: number): Observable<any> {
    return this.http.put<any>(`${environment.apiUrl}/sm/reativarJogador/${idJogador}/${environment.tenant_id}`, {});
  }

  previewUnificarJogadores(idPrincipal: number, idSecundario: number): Observable<any> {
    return this.http.put<any>(`${environment.apiUrl}/sm/previewUnificarJogadores/${idPrincipal}/${idSecundario}/${environment.tenant_id}`, {});
  }

  unificarJogadores(idPrincipal: number, idSecundario: number,
    pedido: { campos: { [campo: string]: string }; contaFica: 'P' | 'S'; confirmacao: boolean }): Observable<any> {
    return this.http.put<any>(`${environment.apiUrl}/sm/unificarJogadores/${idPrincipal}/${idSecundario}/${environment.tenant_id}`, pedido);
  }

  // Associar conta existente a ficha de staff (só ADMIN). Respostas: AssociacaoStaffData.
  getFichasStaffAssociaveis(): Observable<any> {
    return this.http.put<any>(`${environment.apiUrl}/sm/getFichasStaffAssociaveis/${environment.tenant_id}`, {});
  }

  previewAssociarContaStaff(idStaff: number, idUtilizador: number): Observable<any> {
    return this.http.put<any>(`${environment.apiUrl}/sm/previewAssociarContaStaff/${idStaff}/${idUtilizador}/${environment.tenant_id}`, {});
  }

  associarContaStaff(idStaff: number, idUtilizador: number): Observable<any> {
    return this.http.put<any>(`${environment.apiUrl}/sm/associarContaStaff/${idStaff}/${idUtilizador}/${environment.tenant_id}`, {});
  }

  desassociarContaStaff(idUtilizador: number): Observable<any> {
    return this.http.put<any>(`${environment.apiUrl}/sm/desassociarContaStaff/${idUtilizador}/${environment.tenant_id}`, {});
  }

  // Marca como cancelados os convites pendentes do user (409 se já não houver nenhum)
  cancelarConvite(user: string): Observable<any> {
    const headers = { 'Content-Type': 'application/json' };
    const url = `${environment.apiUrl}/sm/cancelarConvite/${environment.tenant_id}`;
    console.log(' URL:', url);
    return this.http.put<any>(url, { user: user }, { headers });
  }

  // Reenvia o email de ativação; com sucesso, o email fica gravado no convite. Falha: 400/409 com message
  reenviarConvite(user: string, email: string, nome: string): Observable<any> {
    const headers = { 'Content-Type': 'application/json' };
    const url = `${environment.apiUrl}/sm/reenviarConvite/${environment.tenant_id}`;
    console.log(' URL:', url);
    return this.http.put<any>(url, { user: user, email: email, nome: nome }, { headers });
  }

  // Estado da página de Administração (secção, pesquisa, filtros, página), mantido ao ir e voltar de gestao-utilizador
  getEstadoAdministracao(): EstadoAdministracao {
    return this.estadoAdministracao;
  }

  setEstadoAdministracao(estado: EstadoAdministracao) {
    this.estadoAdministracao = estado;
  }

  isAtleta(): boolean {
    return (this.getLoginData()?.perfil ?? '').toUpperCase() === 'ATLETA';
  }

  isStaff(): boolean {
    return (this.getLoginData()?.perfil ?? '').toUpperCase() === 'STAFF';
  }

  // Só serve para mostrar ou esconder no ecrã; quem decide é o backend
  isSuperUtilizador(): boolean {
    const l = this.getLoginData();
    return !!l?.superUtilizador && (l?.perfil ?? '').toUpperCase() === 'ADMIN';
  }

  // Página inicial depois do login: o STAFF não tem Dashboard
  paginaEntrada(): string {
    return this.isStaff() ? '/equipa' : '/dashboard';
  }

}

export interface EstadoAdministracao {
  seccao: 'utilizadores' | 'atletas' | 'staff' | 'epoca' | 'funcionalidades' | 'perfis' | 'balnearios' | 'importar' | 'whatsapp' | 'waha';
  utilizadores: { pesquisa: string; perfil: string; estado: string; ordem: string; pagina: number };
  atletas: { pesquisa: string; idEscalao: number; estado: string; pagina: number; ficha: 'ATIVOS' | 'INATIVOS' | 'TODOS' };
  staff: { pesquisa: string; estado: string; pagina: number };
}

export function estadoAdministracaoInicial(): EstadoAdministracao {
  return {
    seccao: 'utilizadores',
    utilizadores: { pesquisa: '', perfil: '', estado: '', ordem: 'nome', pagina: 1 },
    atletas: { pesquisa: '', idEscalao: 0, estado: '', pagina: 1, ficha: 'ATIVOS' },
    staff: { pesquisa: '', estado: '', pagina: 1 }
  };
}
