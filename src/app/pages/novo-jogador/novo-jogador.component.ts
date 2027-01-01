import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { ToastrService } from 'ngx-toastr';
import { FicheirosService } from './../../services/ficheiros.service';
import { AfterViewInit, Component, OnInit, ViewChild, ElementRef } from '@angular/core';
import { NgbDatepicker } from '@ng-bootstrap/ng-bootstrap';
import { ActivatedRoute, Router } from '@angular/router';
import { NgbAlertModule, NgbCollapseModule, NgbProgressbarModule, NgbDatepickerModule, NgbDateStruct } from '@ng-bootstrap/ng-bootstrap';
import { EquipaService } from './../../services/equipa.service';
import { CommonModule } from '@angular/common';
import { LoginServiceService } from '../../services/login-service.service';
import { FormsModule } from '@angular/forms';
import { EquipaData } from '../equipa/equipaData';
import { limpaNumero, mensagemErroGravar } from '../administracao/convite-link';

// nif e licenca são int no JogadorData do backend
const MAX_INT = 2147483647;



@Component({
  selector: 'user-cmp',
  templateUrl: './novo-jogador.component.html',
  styleUrl: './novo-jogador.component.css',
  standalone: true,
  imports: [NgbProgressbarModule, CommonModule, FormsModule, NgbAlertModule, NgbCollapseModule, NgbDatepickerModule, MatSlideToggleModule]
})

export class NovoJogadorComponent implements OnInit {
  @ViewChild('dp') dp?: NgbDatepicker;
  
  equipaData: EquipaData | undefined;
  jogadorData: jogadorData;

  public sbmSuccess: boolean = false;
  public sbmError: boolean = false;
  public faltas: FichaJogadorPresencasData[] = [];
  public hasFaltas: boolean = false;
  public spinner: boolean = false;
  public isCollapsed = true;
  public tirarFoto = false;
  public text_botao = "Mais dados";
  public isUploadFoto: boolean = false;
  public isAvatar: boolean = false;
  public isFotoPrincipal: boolean = false;
  public isUploadFoto_avatar = false;
  public count_presencas: ContadorPresencaData[] = [];
  public origem: string = "";
  public idEquipa: number = 0;
  // Erros mostrados como notificação (como em Administração › Perfis e permissões)
  private _mensagemErro = '';
  get mensagemErro(): string { return this._mensagemErro; }
  set mensagemErro(m: string) { this._mensagemErro = m; if (m) { this.toastr.error(m); } }

  // "Criar acesso de atleta" (só ADMIN): convite feito logo a seguir a criar o jogador
  public isAdmin: boolean = false;
  public criarAcesso: boolean = false;
  public conviteUser: string = '';
  public conviteEmailOpcao: string = '';     // 'email' | 'pai_email' | 'mae_email' | 'outro'
  public conviteEmailOutro: string = '';
  public idJogadorCriado: number = 0;

  // Propriedade para a data de nascimento formatada (AAAA-MM-DD)
  public dataNascimentoDisplay: string = '';
  public dataNascimento: NgbDateStruct | null = null;
  public showDatepicker: boolean = false;

  constructor(private toastr: ToastrService, private route: ActivatedRoute, private equipaService: EquipaService, private loginservice: LoginServiceService, private router: Router, private ficheirosService: FicheirosService) {
    this.jogadorData = {
      id: 0,
      nome: "",
      nome_completo: "",
      data_nascimento: 0, // É um número no formato AAAAMMDD
      email: "",
      telemovel: "",
      pai_nome: "",
      pai_email: "",
      pai_telemovel: "",
      mae_nome: "",
      mae_email: "",
      mae_telemovel: "",
      morada: "",
      cidade: "",
      codigo_postal: "",
      observacoes: "",
      numero: "",
      cc: "",
      nif: 0,
      licenca: 0,
      tenant_id: 0,
      guarda_redes: false,
    };
  }

  ngOnInit() {
    this.spinner = false;
    this.sbmError = false;
    this.sbmSuccess = false;
    this.isCollapsed = false;
    const routeParams = this.route.snapshot.paramMap;
    this.origem = String(routeParams.get('origem'));
    this.idEquipa = Number(routeParams.get('idEquipa'));
    console.log('NovoJogadorComponent | origem:', this.origem);
    console.log('NovoJogadorComponent | idEquipa:', this.idEquipa);

    // Inicializar dataNascimentoDisplay vazio
    this.dataNascimentoDisplay = '';
    this.isAdmin = this.loginservice.getLoginData()?.perfil === 'ADMIN';

  }

  // Campos de email preenchidos na ficha; guarda-se o campo, o valor lê-se ao gravar
  get emailsConvite(): { campo: 'email' | 'pai_email' | 'mae_email'; label: string }[] {
    const opcoes: { campo: 'email' | 'pai_email' | 'mae_email'; label: string }[] = [
      { campo: 'email', label: 'Jogador' },
      { campo: 'pai_email', label: 'Pai' },
      { campo: 'mae_email', label: 'Mãe' }
    ];
    return opcoes.filter(op => (this.jogadorData[op.campo] ?? '').trim() !== '');
  }

  private get conviteEmail(): string {
    const valor = this.conviteEmailOpcao === 'outro'
      ? this.conviteEmailOutro
      : (this.jogadorData as any)[this.conviteEmailOpcao];
    return (valor ?? '').trim();
  }

  // '' se o convite pode ser pedido; senão a mensagem a mostrar
  private validarConvite(): string {
    if (!this.jogadorData.nome?.trim()) { return 'Indique o nome do jogador.'; }
    if (!/^\S{1,20}$/.test(this.conviteUser.trim())) { return 'O user é obrigatório, sem espaços e com até 20 caracteres.'; }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(this.conviteEmail)) { return 'Indique um email válido para o convite.'; }
    return '';
  }

  private depoisDeCriar(): void {
    if (!this.criarAcesso) { this.continuar(); return; }
    // o código devolvido não é mostrado nem registado na consola
    this.loginservice.convidarAtleta(this.idJogadorCriado, this.conviteUser.trim(), this.conviteEmail).subscribe({
      next: (codigo) => codigo ? this.continuar() : this.falhaConvite('Não foi possível criar o convite.'),
      error: (err) => this.falhaConvite(err?.error?.message || 'Não foi possível criar o convite.')
    });
  }

  private falhaConvite(motivo: string): void {
    this.spinner = false;
    this.sbmError = true;
    this.mensagemErro = 'Jogador criado, mas o acesso de atleta não foi criado: ' + motivo;
  }

  // destino de hoje depois de gravar
  continuar(): void {
    if (this.origem === 'jogadorSeleccao') {
      this.router.navigate(['/gestao-equipa/' + Math.abs(this.idEquipa)]);
    } else {
      this.router.navigate(['/' + this.origem + '/' + this.idEquipa + '/' + this.jogadorData.nome]);
    }
  }

  abrirFicha(): void {
    this.router.navigate(['/fichaJogador', this.idJogadorCriado]);
  }


  gravarFichaJogador() {
    // já a gravar, ou jogador já criado (convite falhado): não cria outro
    if (this.spinner || this.idJogadorCriado > 0) { return; }
    this.sbmError = false;
    this.mensagemErro = '';

    console.log("avaliar loginData");
    if (this.loginservice.getLoginData() == undefined) {
      console.log("loginData==undefined");
      this.router.navigate(['/']);
    }

    // CONVERSÃO DA STRING AAAA-MM-DD DE VOLTA PARA NÚMERO AAAAMMDD ANTES DE SALVAR
    console.log("Antes de dataNascimentoDisplay");
    if (this.dataNascimentoDisplay!='' && this.dataNascimentoDisplay.trim() !== 'AAAA-MM-DD') {
      console.log("dataNascimentoDisplay:", this.dataNascimentoDisplay);
      // Remove os hífens para obter AAAAMMDD
      const dataNumericaStr = this.dataNascimentoDisplay.replace(/-/g, '');
      // Verifica se a string resultante tem 8 dígitos e é um número válido
      if (dataNumericaStr.length === 8 && !isNaN(Number(dataNumericaStr))) {
        this.jogadorData.data_nascimento = Number(dataNumericaStr);
      } else {
        console.warn('Data de nascimento inválida para conversão AAAAMMDD:', this.dataNascimentoDisplay);
        this.jogadorData.data_nascimento = 0; // Ou algum valor padrão para inválido
        this.sbmError = true;
        document.location.href = '#top';
        this.mensagemErro = 'Data de nascimento inválida. Por favor, insira uma data no formato AAAA-MM-DD.';
      }
    } else {
      this.jogadorData.data_nascimento = 0; // Ou 0 se o campo estiver vazio

    }


    // NIF e licença: só dígitos (sem espaços); vazio continua permitido e segue como 0
    if (!this.sbmError) {
      const nif = limpaNumero(this.jogadorData.nif, MAX_INT);
      const licenca = limpaNumero(this.jogadorData.licenca, MAX_INT);
      if (nif === null || licenca === null) {
        this.sbmError = true;
        this.mensagemErro = nif === null
          ? 'O contribuinte só pode ter algarismos.'
          : 'O nº de licença só pode ter algarismos.';
        document.location.href = '#top';
      } else {
        this.jogadorData.nif = Number(nif);
        this.jogadorData.licenca = Number(licenca);
      }
    }

    // Com "Criar acesso de atleta": validar antes de criar o que quer que seja
    if (!this.sbmError && this.criarAcesso) {
      const erro = this.validarConvite();
      if (erro) {
        this.sbmError = true;
        this.mensagemErro = erro;
        document.location.href = '#top';
      }
    }

    if (this.sbmError == false) {
      // o spinner (formulário escondido) fica até à navegação ou à mensagem final
      this.spinner = true;
      this.equipaService.addJogador(this.jogadorData, this.loginservice.getLoginData().id).subscribe(
        {
          next: data => {
            console.log("FichaJogadorComponent | gravarFichaJogador", data);
            const resultado: number = Number(data) || 0; // null conta como 0
            if (resultado <= 0) {
              this.spinner = false;
              this.sbmError = true;
              this.mensagemErro = 'Erro ao gravar a ficha do jogador. Por favor, tente novamente.';
              return;
            }
            this.toastr.success('Jogador criado.');
            this.idJogadorCriado = resultado;
            this.jogadorData.id = resultado;

            // Se veio da gestão de equipa, adicionar o jogador à equipa (com sucesso ou erro, segue como hoje)
            if (this.origem === 'jogadorSeleccao') {
              // O idEquipa pode vir negativo (por causa da navegação), então converter para positivo
              const idEquipaCorrigido = Math.abs(this.idEquipa);
              this.equipaService.addJogadorEquipa(this.jogadorData, idEquipaCorrigido).subscribe({
                next: () => this.depoisDeCriar(),
                error: (error) => {
                  console.error("NovoJogadorComponent | Erro ao adicionar jogador à equipa:", error);
                  this.depoisDeCriar();
                }
              });
            } else {
              this.depoisDeCriar();
            }
          },
          error: error => {
            console.log("FichaJogadorComponent | Serviço gravarFichaJogador Erro!!");
            this.sbmError = true;
            this.spinner = false;
            this.mensagemErro = mensagemErroGravar(error, 'Erro ao gravar a ficha do jogador. Por favor, tente novamente.');
          }
        });
    }
  }

  toggleDatepicker() {
    this.showDatepicker = !this.showDatepicker;

    if (this.showDatepicker) {
      // Garante que o calendário abre sempre no mês/ano da data já preenchida
      // (ou no mês atual, caso ainda não exista data). É necessário aguardar
      // um ciclo, pois o *ngIf só cria o <ngb-datepicker> depois de showDatepicker mudar.
      setTimeout(() => {
        this.dp?.navigateTo(this.dataNascimento ?? undefined);
      });
    }
  }

  onDateChange(date: NgbDateStruct | null) {
    console.log("NovoJogadorComponent | onDateChange | date:", date);
    if (date) {
      // Converter NgbDateStruct para string AAAA-MM-DD
      const year = date.year;
      const month = String(date.month).padStart(2, '0');
      const day = String(date.day).padStart(2, '0');
      this.dataNascimentoDisplay = `${year}-${month}-${day}`;
      console.log("NovoJogadorComponent | onDateChange | dataNascimentoDisplay:", this.dataNascimentoDisplay);
    } else {
      this.dataNascimentoDisplay = '';
    }
    this.showDatepicker = false; // Fechar calendário após selecionar
  }

  handleInput(event: Event) {
    const input = event.target as HTMLInputElement;
    const start = input.selectionStart !== null ? input.selectionStart : 0;
    const end = input.selectionEnd !== null ? input.selectionEnd : 0;
    const value = this.dataNascimentoDisplay;

    // Substitui o caractere na posição do cursor
    this.dataNascimentoDisplay = value.substring(0, start);
    console.log("NovoJogadorComponent | handleInput | input.value:", input.value);
    console.log("NovoJogadorComponent | handleInput | input.value.length:", input.value.length);

    if (input.value.length == 0) {
      console.log("NovoJogadorComponent | handleInput | dataNascimentoDisplay: AAAA-MM-DD");
      this.dataNascimentoDisplay = '';
      input.setSelectionRange(0, 0);
    }
    console.log("NovoJogadorComponent | handleInput | dataNascimentoDisplay:", this.dataNascimentoDisplay);
    if (this.dataNascimentoDisplay.trim()  === 'AAAA-MM-DD') {
      console.log("NovoJogadorComponent | handleInput | vai substituir:", this.dataNascimentoDisplay);
      input.setSelectionRange(0, 0);
    } else {
      console.log("NovoJogadorComponent | handleInput | vai substituir:", this.dataNascimentoDisplay);
      input.value = input.value.replace(/A/gi, '');
      input.value = input.value.replace(/M/gi, '');
      input.value = input.value.replace(/D/gi, '');
      input.value = input.value.replace(/-/gi, '');
    }
    this.dataNascimentoDisplay = input.value;
    // // Move o cursor para a direita
    // input.setSelectionRange(start + 1, start + 1);
  }

  cancelar() {
    console.log("NovoJogadorComponent | Cancelar");
    // Se veio da gestão de equipa, voltar para a gestão-equipa da equipa correta
    if (this.origem === 'jogadorSeleccao') {
      const idEquipaCorrigido = Math.abs(this.idEquipa);
      this.router.navigate(['/gestao-equipa/' + idEquipaCorrigido]);
    } else {
      // Navegação padrão para outras origens
      this.router.navigate(['/' + this.origem + '/' + this.idEquipa]);
    }
  }
}
