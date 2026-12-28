import { ToastrService } from 'ngx-toastr';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { CommonModule } from '@angular/common'; // Importar CommonModule para *ngIf

import { LoginServiceService } from '../../services/login-service.service';
import { EquipaService } from '../../services/equipa.service';
import { UtilizadorData } from './UtilizadorData';
import { UtilizadorParaAtivarData } from './UtilizadorParaAtivarData';
import { mensagemErroGravar } from '../administracao/convite-link';
import { FiltroJogadorPipe } from '../jogador-seleccao/filtroJogador.pipe';
import { RouterLink } from '@angular/router';
import { AssociarStaffComponent, desassociarTexto } from '../administracao/associar-staff/associar-staff.component';
import { PasskeyService } from '../../services/passkey.service';
import { ConfirmacaoService } from '../../services/confirmacao.service';
import { PasskeyData } from '../meus-aparelhos/passkeyData';
import { FuncionalidadeService, LOGIN_PASSKEY } from '../../services/funcionalidade.service';


// Adicione esta interface se não existir em outro lugar
interface EscalaoData {
  id: number;
  escalao: string;
}

interface EscalaoDataApresentacao {
  id: number;
  escalaoDescritivo: string;
  check: boolean;
}



@Component({
  selector: 'app-gestaoutilizador',
  templateUrl: './gestaoutilizador.component.html',
  styleUrls: ['./gestaoutilizador.component.css'],
  standalone: true,
  imports: [FormsModule, CommonModule, FiltroJogadorPipe, RouterLink, AssociarStaffComponent] // Adicionar CommonModule aqui
})
export class GestaoutilizadorComponent implements OnInit {

  mostrarModal: boolean = false; // Controlar a visibilidade do modal
  modalTitulo: string = 'Editar Utilizador'; // Título do modal
  modoNovoUtilizador: boolean = false; // Controlar se estamos a criar um novo utilizador
  // Não precisamos de 'utilizadorEditando' separado, pois editaremos 'utilizador' diretamente
  iduser: number = 0;

  // Modelo para o utilizador carregado e para o formulário do modal
  utilizador: UtilizadorData = {
    id: 0,
    nome: '',
    email: '',
    perfil: 'Utilizador',
    user: '',
    estado: ''
  };

  // Objeto temporário para o formulário do modal (para não alterar o 'utilizador' diretamente antes de salvar)
  novoUtilizador: UtilizadorData = {
    id: 0,
    nome: '',
    email: '',
    perfil: 'Utilizador',
    user: '',
    estado: ''
  };

  escaloesEpocaAtual: EscalaoData[] = [];
  escaloesUtilizador: EscalaoData[] = [];
  escaloesApresentacao: EscalaoDataApresentacao[] = [];
  userJaExiste: boolean = false;

  // "Novo utilizador" com perfil Atleta (conta ligada a um jogador, via convidarAtleta)
  jogadores: JogadorSeleccao[] = [];
  jogadoresCarregados: boolean = false;
  filtroJogador: string = '';
  idJogadorSel: number | null = null;
  jogadorSel: any = null;
  acessoJogador: any = null;
  emailOpcao: string = '';
  erroCriar: string = '';
  aCriar: boolean = false;
  idEscalaoFiltro: number = 0;                       // 0 = Todos
  jogadoresBase: JogadorSeleccao[] = [];             // todos, ou os do escalão escolhido
  private idsPorEquipa: { [idEquipa: number]: Set<number> } = {};
  erroPesquisa: string = '';
  // Notificação como em Administração › Perfis e permissões (toastr); não fica no ecrã
  get erroAcao(): string { return ''; }
  set erroAcao(m: string) { if (m) { this.toastr.error(m); } }
  // Notificação como em Administração › Perfis e permissões (toastr); não fica no ecrã
  get sucessoAcao(): string { return ''; }
  set sucessoAcao(m: string) { if (m) { this.toastr.success(m); } }
  associarAberto = false;
  // Entrada com impressão digital da conta (R13): o ADMIN vê e remove, não cria
  passkeys: PasskeyData[] | null = null;
  erroPasskeys = '';
  aRemoverPasskey = false;
  // v1.1: a secção aparece com LOGIN_PASSKEY ligada no clube ou se a conta ainda tiver aparelhos (para os poder remover)
  passkeyAtiva = false;

  constructor(private toastr: ToastrService, 
    private router: Router,
    private route: ActivatedRoute,
    private loginws: LoginServiceService,
    private equipaService: EquipaService,
    private passkeyService: PasskeyService,
    private confirmacao: ConfirmacaoService,
    private funcionalidadeService: FuncionalidadeService
  ) { }

  ngOnInit(): void {
    const routeParams = this.route.snapshot.paramMap;
    this.iduser = Number(routeParams.get('idUtilizador'));



    if (this.iduser && this.iduser > 0) {
      this.carregarUtilizador(this.iduser);
      this.carregarPasskeys();
      this.funcionalidadeService.garantir().subscribe(() => this.passkeyAtiva = this.funcionalidadeService.ativa(LOGIN_PASSKEY));
    } else {
      this.modoNovoUtilizador = true;
      this.mostrarModal = true;
      this.modalTitulo = 'Novo Utilizador';
      this.novoUtilizador.perfil = 'UTILIZADOR';

      //carrega escaloes da epoca
      this.equipaService.getEquipasPorEpoca().subscribe({
        next: (escaloes: EscalaoData[]) => {
          console.log('Escalões da época atual carregados:', escaloes);
          this.escaloesEpocaAtual = escaloes;

          //carregamento dos escaloes a apresentar
          for (let i = 0; i < this.escaloesEpocaAtual.length; i++) {
            if (this.escaloesUtilizador.find(e => e.id === this.escaloesEpocaAtual[i].id)) {
              this.escaloesApresentacao.push({
                id: this.escaloesEpocaAtual[i].id,
                escalaoDescritivo: this.escaloesEpocaAtual[i].escalao,
                check: true
              });
            } else {
              this.escaloesApresentacao.push({
                id: this.escaloesEpocaAtual[i].id,
                escalaoDescritivo: this.escaloesEpocaAtual[i].escalao,
                check: false
              });
            }

          }

        },
        error: (err) => {
          console.error('Erro ao carregar escaloes da época atual:', err);
          // Tratar erro, talvez redirecionar ou mostrar mensagem
          this.escaloesEpocaAtual = []; // Resetar para estado inicial em caso de erro
        }
      });

      // Vindo da Administração > Atletas: abre já com o perfil Atleta e, se indicado, o jogador escolhido
      const query = this.route.snapshot.queryParamMap;
      if (query.get('perfil') === 'ATLETA') {
        this.novoUtilizador.perfil = 'ATLETA';
        this.onPerfilChange();
        const idJogador = Number(query.get('idJogador'));
        if (idJogador > 0) { this.selecionarJogador(idJogador); }
      }
    }





  }

  carregarUtilizador(id: number): void {
    this.loginws.getUser(id).subscribe({
      next: (user: UtilizadorData) => {
        console.log('Utilizador carregado:', user);
        this.utilizador = user;

        //carrega escales do user:
        this.loginws.getEscaloesByUser(id).subscribe({
          next: (escaloes: EscalaoData[]) => {
            console.log('Escalões do utilizador carregados:', escaloes);
            this.escaloesUtilizador = escaloes;

            //carrega escaloes da epoca
            this.equipaService.getEquipasPorEpoca().subscribe({
              next: (escaloes: EscalaoData[]) => {
                console.log('Escalões da época atual carregados:', escaloes);
                this.escaloesEpocaAtual = escaloes;

                //carregamento dos escaloes a apresentar
                for (let i = 0; i < this.escaloesEpocaAtual.length; i++) {
                  if (this.escaloesUtilizador.find(e => e.id === this.escaloesEpocaAtual[i].id)) {
                    this.escaloesApresentacao.push({
                      id: this.escaloesEpocaAtual[i].id,
                      escalaoDescritivo: this.escaloesEpocaAtual[i].escalao,
                      check: true
                    });
                  } else {
                    this.escaloesApresentacao.push({
                      id: this.escaloesEpocaAtual[i].id,
                      escalaoDescritivo: this.escaloesEpocaAtual[i].escalao,
                      check: false
                    });
                  }

                }

                console.log('Escalões para apresentação:', this.escaloesApresentacao);


              },
              error: (err) => {
                console.error('Erro ao carregar escaloes da época atual:', err);
                // Tratar erro, talvez redirecionar ou mostrar mensagem
                this.escaloesEpocaAtual = []; // Resetar para estado inicial em caso de erro
              }
            });

          },
          error: (err) => {
            console.error('Erro ao carregar escaloes do utilizador:', err);
            // Tratar erro, talvez redirecionar ou mostrar mensagem
            this.escaloesUtilizador = []; // Resetar para estado inicial em caso de erro
          }
        });

      },
      error: (err) => {
        console.error('Erro ao carregar utilizador:', err);
        // Tratar erro, talvez redirecionar ou mostrar mensagem
        this.utilizador = { // Resetar para estado inicial em caso de erro
          id: 0,
          nome: '',
          email: '',
          perfil: 'Utilizador',
          user: '',
          estado: ''
        };
      }
    });




  }

  // Conta ligada a um jogador: o perfil e os escalões não se alteram (o backend recusa com 409)
  get isContaAtleta(): boolean {
    return (this.utilizador?.perfil ?? '').toUpperCase() === 'ATLETA';
  }

  // Conta ligada a uma ficha de staff: o perfil vem da função no plantel (só ADMIN ou o perfil atual; o backend recusa com 409)
  get isContaStaff(): boolean {
    return this.utilizador?.idStaff != null;
  }

  // Conta solta (não ligada a staff nem a jogador, e não ATLETA) pode ser associada a uma ficha de staff
  get podeAssociarStaff(): boolean {
    return !this.modoNovoUtilizador && !!this.utilizador?.id && !this.isContaStaff && !this.isContaAtleta
      && this.utilizador.idJogador == null;
  }

  associadoStaff(mensagem: string): void {
    this.associarAberto = false;
    this.erroAcao = '';
    this.sucessoAcao = mensagem;
    this.escaloesApresentacao = [];
    this.carregarUtilizador(this.utilizador.id);
  }

  desassociarStaff(): void {
    if (!confirm(desassociarTexto(this.utilizador.user))) { return; }
    this.erroAcao = '';
    this.sucessoAcao = '';
    this.loginws.desassociarContaStaff(this.utilizador.id).subscribe({
      next: () => {
        this.sucessoAcao = `Conta ${this.utilizador.user} desassociada da ficha de staff.`;
        this.escaloesApresentacao = [];
        this.carregarUtilizador(this.utilizador.id);
      },
      error: (err) => this.erroAcao = err?.error?.message || 'Não foi possível desassociar a conta.'
    });
  }

  // Numa conta de staff (exceto ADMIN) as equipas vêm do plantel e não se editam aqui
  get equipasSoLeitura(): boolean {
    return this.isContaStaff && (this.utilizador?.perfil ?? '').toUpperCase() !== 'ADMIN';
  }

  textoPerfil(perfil: string | null | undefined): string {
    switch ((perfil ?? '').toUpperCase()) {
      case 'ADMIN': return 'Administrador';
      case 'TREINADOR': return 'Treinador';
      case 'STAFF': return 'Staff';
      case 'UTILIZADOR': return 'Utilizador';
      case 'ATLETA': return 'Atleta';
      default: return perfil ?? '';
    }
  }

  // O ADMIN não se pode desativar nem tirar o próprio perfil ADMIN (o servidor também recusa com 409)
  get isPropriaConta(): boolean {
    return !!this.utilizador?.id && this.utilizador.id === this.loginws.getLoginData()?.id;
  }

  textoEstado(estado: string): string {
    return estado === '1' ? 'Ativo' : estado === '2' ? 'Aguarda password' : 'Inativo';
  }

  abrirEditarUtilizador(): void {
    this.erroCriar = '';
    // Copia os dados do utilizador atual para o objeto do modal
    this.novoUtilizador = { ...this.utilizador };
    this.modalTitulo = 'Editar Utilizador';
    this.mostrarModal = true;
  }

  fecharModal(): void {
    this.mostrarModal = false;
  }

  cancelarModal(): void {
    this.fecharModal();
    this.router.navigate(['/administracao']);
  }

  salvarUtilizador(): void {
    const anterior = { ...this.utilizador };
    this.erroAcao = '';

    // Simulação de sucesso:
    this.utilizador = { ...this.novoUtilizador }; // Atualiza o utilizador exibido

    // Conta de staff: as equipas só se gravam se for ADMIN antes e depois (senão o servidor recusa ou recalcula-as do plantel)
    const equipasSoLeitura = this.isContaStaff &&
      ((anterior.perfil ?? '').toUpperCase() !== 'ADMIN' || (this.utilizador.perfil ?? '').toUpperCase() !== 'ADMIN');
    if (!this.isContaAtleta && !equipasSoLeitura) this.loginws.updateUserWithEscaloes(this.utilizador.id, this.escaloesApresentacao.filter(e => e.check).map(e => e.id)).subscribe({
      next: (response) => {
        console.log('Utilizador atualizado com sucesso:', response);
        this.utilizador = { ...this.novoUtilizador }; // Atualiza o utilizador exibido
        this.fecharModal();
      },
      error: (err) => {
        console.error('Erro ao atualizar utilizador:', err);
        // Tratar erro
      }
    });

    this.loginws.updateUser(this.utilizador.id, this.utilizador).subscribe({
      next: (response) => {
        console.log('Utilizador atualizado com sucesso:', response);
        this.utilizador = { ...this.novoUtilizador }; // Atualiza o utilizador exibido
        this.fecharModal();
        // Conta de staff que deixa de ser ADMIN: o servidor grava o perfil e as equipas do plantel; mostrar os gravados
        if (this.isContaStaff && (anterior.perfil ?? '').toUpperCase() === 'ADMIN' && (this.utilizador.perfil ?? '').toUpperCase() !== 'ADMIN') {
          this.escaloesApresentacao = [];
          this.carregarUtilizador(this.utilizador.id);
        }
      },
      error: (err) => {
        console.error('Erro ao atualizar utilizador:', err);
        // o modal pode já ter sido fechado pela gravação dos escalões: mostrar na página e repor os dados
        this.utilizador = anterior;
        this.erroAcao = err?.error?.message || 'Não foi possível gravar o utilizador.';
      }
    });

    console.log('Utilizador salvo:', this.utilizador);
  }

  desativarUtilizador(): void {
    if (confirm(`Tem certeza que deseja desativar o utilizador ${this.utilizador.nome}?`)) {
      this.erroAcao = '';
      // Chamar serviço para desativar
      // Ex: this.loginws.desativarUser(this.utilizador.id).subscribe(...)
      this.loginws.disableUser(this.utilizador.id).subscribe({
        next: (response) => {
          console.log(`Utilizador ${this.utilizador.nome} desativado com sucesso:`, response);
          this.utilizador.estado = '0'; // Simulação
        },
        error: (err) => {
          console.error('Erro ao desativar utilizador:', err);
          this.erroAcao = err?.error?.message || `Não foi possível desativar o utilizador ${this.utilizador.nome}.`;
        }
      });
      console.log(`Utilizador ${this.utilizador.nome} desativado.`);
    }
  }

  ativarUtilizador(): void {
    if (confirm(`Tem certeza que deseja ativar o utilizador ${this.utilizador.nome}?`)) {
      // Chamar serviço para ativar
      // Ex: this.loginws.ativarUser(this.utilizador.id).subscribe(...)
      this.loginws.enableUser(this.utilizador.id).subscribe({
        next: (response) => {
          console.log(`Utilizador ${this.utilizador.nome} ativado com sucesso:`, response);
          this.utilizador.estado = '1'; // Simulação
        },
        error: (err) => {
          console.error('Erro ao ativar utilizador:', err);
          // Tratar erro
        }
      });
    }
  }

resetPWD(): void {
    if (confirm(`Tem certeza que deseja resetar a senha do utilizador ${this.utilizador.nome}?`)) {
      this.loginws.resetPWD(this.utilizador.id).subscribe({
        next: (response) => {
          console.log(`Senha do utilizador ${this.utilizador.nome} resetada com sucesso:`, response);
          this.router.navigate(['/administracao']);
        },
        error: (err) => {
          console.error('Erro ao resetar senha do utilizador:', err);
          // Tratar erro
        }
      });
    }
  }

  // ===== Entrada com impressão digital (passkeys) da conta =====
  carregarPasskeys(): void {
    this.erroPasskeys = '';
    this.passkeyService.getDoUtilizador(this.iduser).subscribe({
      next: lista => this.passkeys = lista ?? [],
      error: () => this.erroPasskeys = 'Não foi possível carregar os aparelhos com impressão digital.'
    });
  }

  async removerPasskey(p: PasskeyData): Promise<void> {
    const ok = await this.confirmacao.confirmar({
      titulo: `Remover ${p.nomeAparelho}?`,
      texto: `${this.utilizador.nome} deixa de poder entrar com impressão digital neste aparelho. A palavra-passe continua a funcionar.`,
      botaoConfirmar: 'Remover aparelho',
      perigo: true
    });
    if (!ok) { return; }
    this.aRemoverPasskey = true;
    this.passkeyService.removerDoUtilizador(this.iduser, p.id).subscribe({
      next: lista => {
        this.aRemoverPasskey = false;
        this.passkeys = lista ?? [];
        this.sucessoAcao = `${p.nomeAparelho} removido.`;
      },
      error: err => {
        this.aRemoverPasskey = false;
        this.erroAcao = err?.error?.message || 'Não foi possível remover o aparelho.';
      }
    });
  }

  async removerTodasPasskeys(): Promise<void> {
    const n = this.passkeys?.length ?? 0;
    const ok = await this.confirmacao.confirmar({
      titulo: 'Remover todos os aparelhos?',
      texto: `${this.utilizador.nome} deixa de poder entrar com impressão digital em ${n === 1 ? '1 aparelho' : n + ' aparelhos'}. A palavra-passe continua a funcionar.`,
      botaoConfirmar: 'Remover todos',
      perigo: true
    });
    if (!ok) { return; }
    this.aRemoverPasskey = true;
    this.passkeyService.removerTodasDoUtilizador(this.iduser).subscribe({
      next: lista => {
        this.aRemoverPasskey = false;
        this.passkeys = lista ?? [];
        this.sucessoAcao = 'Aparelhos removidos.';
      },
      error: err => {
        this.aRemoverPasskey = false;
        this.erroAcao = err?.error?.message || 'Não foi possível remover os aparelhos.';
      }
    });
  }

  voltar(): void {
    this.router.navigate(['/administracao']);
  }


  removerEspacos(value: string): string {
    this.userJaExiste = false;
  return value.replace(/\s/g, '');
}

  // ===== Novo utilizador com perfil Atleta =====
  get isNovoAtleta(): boolean {
    return this.modoNovoUtilizador && this.novoUtilizador.perfil === 'ATLETA';
  }

  onPerfilChange(): void {
    this.erroCriar = '';
    if (this.isNovoAtleta) {
      if (!this.jogadoresCarregados) {
        this.jogadoresCarregados = true;
        this.equipaService.getAllJogadores().subscribe({
          next: (lista: JogadorSeleccao[]) => {
            // nome NULL na BD partiria o filtro
            this.jogadores = (lista ?? [])
              .map(j => ({ ...j, nome_Jogador: j.nome_Jogador ?? '', escalao: j.escalao ?? '' }))
              .sort((a, b) => a.nome_Jogador.localeCompare(b.nome_Jogador, 'pt'));
            this.filtrarPorEscalao(this.idEscalaoFiltro); // o escalão pode ter sido escolhido antes
          },
          error: () => {
            this.jogadoresCarregados = false;
            this.erroCriar = 'Não foi possível carregar os jogadores.';
          }
        });
      }
    } else {
      this.novoUtilizador.nome = '';
      this.novoUtilizador.email = '';
      this.idJogadorSel = null;
      this.jogadorSel = null;
      this.acessoJogador = null;
      this.emailOpcao = '';
    }
  }

  // Filtro por escalão da época ativa: cruza por id os jogadores da equipa (em cache) com a lista base
  filtrarPorEscalao(id: number): void {
    this.idEscalaoFiltro = Number(id) || 0;
    this.erroPesquisa = '';
    const ids = this.idsPorEquipa[this.idEscalaoFiltro];
    if (!this.idEscalaoFiltro || ids) {
      this.jogadoresBase = ids ? this.jogadores.filter(j => ids.has(j.id_Jogador)) : this.jogadores;
      return;
    }
    const pedido = this.idEscalaoFiltro;
    this.jogadoresBase = [];
    this.equipaService.getEquipabyIDLight(String(pedido)).subscribe({
      next: (equipa: any) => {
        if (!equipa) {
          if (this.idEscalaoFiltro === pedido) { this.erroPesquisa = 'Não foi possível carregar os jogadores do escalão.'; }
          return;
        }
        // o left join devolve id 0 quando a equipa está vazia ou o jogador está inativo
        this.idsPorEquipa[pedido] = new Set((equipa.jogadores ?? []).map((j: any) => j.id).filter((x: number) => x > 0));
        if (this.idEscalaoFiltro === pedido) { this.filtrarPorEscalao(pedido); }
      },
      error: () => {
        if (this.idEscalaoFiltro === pedido) { this.erroPesquisa = 'Não foi possível carregar os jogadores do escalão.'; }
      }
    });
  }

  selecionarJogador(id: number | null): void {
    this.idJogadorSel = id;
    this.jogadorSel = null;
    this.acessoJogador = null;
    this.emailOpcao = '';
    this.erroCriar = '';
    this.novoUtilizador.nome = '';
    this.novoUtilizador.email = '';
    if (!id) { return; }
    this.loginws.getAcessoAtleta(id).subscribe({
      next: (acesso) => {
        this.acessoJogador = acesso;
        if (!acesso) { this.erroCriar = 'Não foi possível verificar o acesso do jogador.'; }
      },
      error: () => { this.erroCriar = 'Não foi possível verificar o acesso do jogador.'; }
    });
    this.equipaService.loadJogadorbyId(id).subscribe({
      next: (jogador) => {
        this.jogadorSel = jogador;
        this.novoUtilizador.nome = jogador?.nome ?? '';
      },
      error: () => { this.erroCriar = 'Não foi possível carregar o jogador.'; }
    });
  }

  // Emails já conhecidos do jogador escolhido (igual ao cartão da ficha)
  get emailsConvite(): { label: string; email: string }[] {
    if (!this.jogadorSel) { return []; }
    return [
      { label: 'Jogador', email: this.jogadorSel.email },
      { label: 'Pai', email: this.jogadorSel.pai_email },
      { label: 'Mãe', email: this.jogadorSel.mae_email }
    ].filter(op => !!op.email && op.email.trim() !== '');
  }

  private get emailFinal(): string {
    return (this.emailOpcao === 'outro' ? this.novoUtilizador.email : this.emailOpcao) ?? '';
  }

  get podeCriarAtleta(): boolean {
    return !this.aCriar && !!this.idJogadorSel && this.acessoJogador?.estado === 'SEM_CONTA'
      && !!this.novoUtilizador.user && this.emailFinal.trim() !== '';
  }

  // Abre a gestão da conta já existente. Recarrega via /administracao porque o
  // componente é o mesmo (gestao-utilizador/0 → /<id>) e só lê o id no ngOnInit.
  gerirUtilizadorExistente(idUtilizador: number): void {
    this.router.navigateByUrl('/administracao', { skipLocationChange: true }).then(() => {
      this.router.navigate(['/gestao-utilizador', idUtilizador]);
    });
  }

  criarAtleta(): void {
    if (!this.podeCriarAtleta) { return; }
    this.aCriar = true;
    this.erroCriar = '';
    this.loginws.convidarAtleta(this.idJogadorSel!, this.novoUtilizador.user.trim(), this.emailFinal.trim()).subscribe({
      next: (codigo) => {
        this.aCriar = false;
        if (!codigo) {
          this.erroCriar = 'Não foi possível criar o convite.';
          return;
        }
        this.router.navigate(['/administracao']);
      },
      error: (err) => {
        this.aCriar = false;
        this.erroCriar = err?.error?.message || 'Não foi possível criar o convite.';
      }
    });
  }

  criarUtilizador(): void {
    if (this.isNovoAtleta) { this.criarAtleta(); return; }
    let utilizadorParaCriar: UtilizadorParaAtivarData = {

      nome: this.novoUtilizador.nome,
      user: this.novoUtilizador.user,
      email: this.novoUtilizador.email,
      perfil: this.novoUtilizador.perfil,
      estado: '1',
      code:'',
      idsescalao: this.escaloesApresentacao.filter(e => e.check).map(e => e.id).join(';')
    };


    if (this.aCriar) { return; }
    this.aCriar = true;
    this.erroCriar = '';
    this.userJaExiste = false;

    //verifica se o user já existe

    let tmpUser:UtilizadorData;
    this.loginws.getUserbyUserName(this.novoUtilizador.user).subscribe({
      next: (user) => {
        console.log('Utilizador encontrado:', user);
        tmpUser = user;
        // Se o utilizador já existe, pode-se optar por atualizar ou mostrar uma mensagem
        if(tmpUser && tmpUser.id && tmpUser.id >0){
        this.userJaExiste = true;
        this.aCriar = false;
        console.log('User já existe', this.userJaExiste);
        }else{
          // Se não existe, pode-se prosseguir com a criação
          this.criarParaAtivar(utilizadorParaCriar);
        }
      },
      error: (err) => {
        console.error('Erro ao verificar utilizador:', err);
        // Se não existe, pode-se prosseguir com a criação (o backend volta a verificar e devolve 409)
        this.criarParaAtivar(utilizadorParaCriar);
      }
    });
  }

  // O backend devolve o código de ativação; "" (ou vazio) quando falhou, 409 se o user existe, 400 se o perfil é inválido
  private criarParaAtivar(utilizadorParaCriar: UtilizadorParaAtivarData): void {
    this.loginws.createUserToAtivate(utilizadorParaCriar).subscribe({
      next: (codigo) => {
        this.aCriar = false;
        if (!codigo) {
          this.erroCriar = 'Não foi possível criar o utilizador.';
          return;
        }
        this.router.navigate(['/administracao']);
      },
      error: (err) => {
        this.aCriar = false;
        console.error('Erro ao criar utilizador:', err?.status);
        this.erroCriar = mensagemErroGravar(err, 'Não foi possível criar o utilizador.');
      }
    });
  }


}
