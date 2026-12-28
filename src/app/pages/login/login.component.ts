import { PoppupEscalaoComponent } from './../poppup-escalao/poppup-escalao.component';
import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatDialog, MatDialogModule } from '@angular/material/dialog'; // Adicionar MatDialogModule
import { Router } from '@angular/router';
import { LoginServiceService } from '../../services/login-service.service';
import { EquipaService } from '../../services/equipa.service';
import { ActivatedRoute } from '@angular/router';
import { ClubConfigService } from '../../services/club-config.service';
import { FuncionalidadeService, MICRO_CICLO } from '../../services/funcionalidade.service';
import { PermissaoService } from '../../services/permissao.service';
import { PasskeyService } from '../../services/passkey.service';
import { HttpErrorResponse } from '@angular/common/http';


@Component({
  selector: 'login',
  standalone: true,
  imports: [FormsModule, CommonModule, MatDialogModule], // Adicionar MatDialogModule aqui
  templateUrl: './login.component.html',
  styleUrl: './login.component.css'
})
export class LoginComponent implements OnInit{
  loginwsdata!: loginData;
  nomeutilizador: string = "";
  loginObj: Login = new Login();
  erroLogin: boolean = false;
  srvIndisponivel: boolean = false;
  spinner: boolean = false;
  showSessionExpiredMessage = false;
  // Entrada com impressão digital (passkey): o botão só aparece com browser, aparelho e servidor a permitir
  passkeyDisponivel = false;
  erroPasskey = false;
  passkeyCancelada = false;
  // Propriedades para as cores do login
  loginBackgroundColor: string = '#f3f3f3';
  loginGradient: string = '';
  loginButtonColor: string = '#273890';
  loginButtonHoverColor: string = '#b52732';
  loginInputPlaceholderColor: string = '#273890';
  // Imagem de fundo do login
  loginBackgroundImage: string = '';

  constructor(private router: Router, private dialog: MatDialog, private loginws: LoginServiceService, private equipaservice:EquipaService, private route: ActivatedRoute, public clubConfigService: ClubConfigService, private funcionalidadeService: FuncionalidadeService, private permissaoService: PermissaoService, private passkeyService: PasskeyService) { }

  ngOnInit(){

    console.log('LoginComponent | ngOnInit');
    
    // Carrega as cores do clube atual
    this.loginBackgroundColor = this.clubConfigService.getCurrentLoginBackgroundColor();
    this.loginGradient = this.clubConfigService.getCurrentLoginGradient();
    this.loginButtonColor = this.clubConfigService.getCurrentLoginButtonColor();
    this.loginButtonHoverColor = this.clubConfigService.getCurrentLoginButtonHoverColor();
    this.loginInputPlaceholderColor = this.clubConfigService.getCurrentLoginInputPlaceholderColor();
    // Carrega a imagem de fundo do clube atual
    this.loginBackgroundImage = this.clubConfigService.getCurrentLoginBackgroundImage();

    this.passkeyService.disponivel().subscribe(v => this.passkeyDisponivel = v);
    

    //Apaga elementos da equipa da sessão anterior
   // this.equipaservice.clear();
    //this.loginws.clear(); // Garante que a sessão anterior é limpa ao carregar a página

    

    console.log('LoginComponent | ngOnInit');
this.route.queryParams.subscribe(params => {
  console.log('Parâmetros de consulta:', params);
  this.showSessionExpiredMessage = params['sessionExpired'] === 'true';
  console.log('LoginComponent | ngOnInit | sessionExpired:', this.showSessionExpiredMessage);
});

      // Opcional: Limpa os parâmetros da URL após 5 segundos
      setTimeout(() => {
        this.showSessionExpiredMessage = false;
        console.log('LoginComponent | ngOnInit | Limpa mensagem de sessão expirada:', this.showSessionExpiredMessage);
      }, 5000);
   
  }

  

  doLogin() {
    this.spinner = true;
    this.erroPasskey = false;
    this.passkeyCancelada = false;
   

    this.loginws.login(this.loginObj.user, this.loginObj.password).subscribe(
      {
        next: data => {
          console.log("LoginComponent | Serviço Login OK!!");
          this.loginwsdata = data;
          
          if (data != null && data.token) { // Verifica se data e data.token existem
            // Depois do redirect, oferece a entrada com impressão digital neste aparelho (só no login por palavra-passe)
            this.concluirEntrada(data, this.loginObj.user, () => this.passkeyService.oferecer(data.id));

          } else {
            this.spinner = false;
            this.erroLogin = true;
            this.loginObj.user = ''
            this.loginObj.password = ''
            console.warn("Login falhou: Token não recebido ou dados inválidos.");
          }
        },
        error: error => {
          console.error("LoginComponent | Serviço Login Erro!!", error);
          this.spinner = false;
          this.srvIndisponivel = true;
          this.erroLogin = false;
          this.loginObj.user = ''
          this.loginObj.password = ''
        }
      });

      console.log("LoginComponent | doLogin | Fim");
      console.log("LoginComponent | doLogin | loginObj:", this.loginws.getLoginData());

  }

  // Fim comum do login por palavra-passe e por impressão digital (R8): o mesmo estado e o mesmo redirect
  private concluirEntrada(data: loginData, userLogin: string, depois?: () => void) {
    this.loginwsdata = data;
    this.spinner = false;
    this.erroLogin = false;
    delete (this.loginwsdata as any).password; // Nunca guardar a password no localStorage

    // Armazena o token no localStorage
    this.loginws.setAuthToken(data.token!);

    // Armazena os dados de login (incluindo o token, se a interface loginData foi atualizada)
    this.loginws.setLogin(this.loginwsdata);
    this.funcionalidadeService.limpar(); // a sessão nova lê a configuração atual do clube
    this.permissaoService.limpar(); // e as permissões atuais do perfil

    localStorage.removeItem('token');
    localStorage.setItem('token', JSON.stringify(this.loginwsdata));

    // Opcional: Manter UserLogin se ainda for usado para algo específico
    localStorage.removeItem('UserLogin');
    localStorage.setItem('UserLogin', userLogin);

    this.redirect(this.loginwsdata, depois);
  }

  // Só ao toque no botão (R7). Cancelar no aparelho não é um erro: volta ao formulário com um aviso curto.
  entrarPasskey() {
    this.spinner = true;
    this.erroLogin = false;
    this.srvIndisponivel = false;
    this.erroPasskey = false;
    this.passkeyCancelada = false;
    this.passkeyService.entrar().subscribe({
      next: data => {
        if (data != null && data.token) {
          this.concluirEntrada(data, data.user);
        } else {
          this.spinner = false;
          this.erroPasskey = true;
        }
      },
      error: err => {
        this.spinner = false;
        if (err instanceof HttpErrorResponse) {
          this.srvIndisponivel = true;
        } else if (err?.name === 'NotAllowedError' || err?.name === 'AbortError') {
          this.passkeyCancelada = true;
        } else {
          this.erroPasskey = true;
        }
      }
    });
  }

redirect(longids: loginData, depois?: () => void) {
    // O atleta só tem acesso à própria ficha, sem escolha de escalão
    if ((longids.perfil ?? '').toUpperCase() === 'ATLETA') {
      localStorage.removeItem('idequipa_escalao');
      localStorage.removeItem('descritivo_escalao');
      // v5 (R140, Q75): com o Micro Ciclo ligado, entra no Micro Ciclo; desligado (ou erro), na ficha
      this.funcionalidadeService.garantir().subscribe(() => {
        if (this.funcionalidadeService.ativa(MICRO_CICLO)) {
          this.router.navigate(['/microciclo']).then(() => depois?.());
        } else {
          this.router.navigate(['/fichaJogador', longids.idJogador]).then(() => depois?.());
        }
      });
    } else if (longids.escalaoEpoca && longids.escalaoEpoca.length > 1) {
      localStorage.removeItem('idequipa_escalao');
      localStorage.removeItem('descritivo_escalao');
      const dialogRef = this.dialog.open(PoppupEscalaoComponent, {
        width: '250px',
        height: '200px',
        data: longids.escalaoEpoca,
        disableClose: true // Impede fechar clicando fora ou com ESC
      });

      dialogRef.afterClosed().subscribe(result => {
        // Só navega se um escalão foi selecionado (idequipa_escalao está definido)
        const idequipa = localStorage.getItem('idequipa_escalao');
        if (idequipa) {
          this.router.navigate(['/', { skipLocationChange: true }]).then(() => {
            this.router.navigate([this.loginws.paginaEntrada()]).then(() => depois?.());
          });
        }
        // Caso contrário, o modal permanece aberto (não faz nada)
      });
    } else if (longids.escalaoEpoca && longids.escalaoEpoca.length === 1) {
      localStorage.setItem('descritivo_escalao', longids.escalaoEpoca[0].descritivo_escalao);
      localStorage.setItem('idequipa_escalao', longids.escalaoEpoca[0].id_escalao_epoca.toString());
      this.router.navigate([this.loginws.paginaEntrada()]).then(() => depois?.());
    } else {
      console.warn("Nenhum escalão encontrado para redirecionamento.");
      this.erroLogin = true; // Ou outra mensagem de erro
    }
  }
}

export class Login {
  user: string;
  password: string;

  constructor() {
    this.user = '';
    this.password = '';
  }
}
