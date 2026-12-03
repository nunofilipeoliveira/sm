import { ToastrService } from 'ngx-toastr';
import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { LoginServiceService } from '../../../services/login-service.service';
import { EquipaService } from '../../../services/equipa.service';
import { ReenviarConviteComponent } from '../reenviar-convite/reenviar-convite.component';
import { UnificarAtletaComponent } from '../unificar-atleta/unificar-atleta.component';
import { FichaAtletaAdmin } from '../unificar-atleta/unificacaoData';
import { copiarTexto, linkAtivacao, mensagemErro, normalizar } from '../convite-link';

export interface LinhaAtleta extends FichaAtletaAdmin {
  escalao: string;
  pesquisa: string;
}

type FiltroFicha = 'ATIVOS' | 'INATIVOS' | 'TODOS';

const PAGINA = 25;
const ESTADOS: { valor: string; texto: string; classe: string }[] = [
  { valor: 'SEM_CONTA', texto: 'Sem conta', classe: 'badge-soft-secondary' },
  { valor: 'PENDENTE', texto: 'Convite pendente', classe: 'badge-soft-info' },
  { valor: 'ATIVA', texto: 'Ativa', classe: 'badge-soft-success' },
  { valor: 'DESATIVADA', texto: 'Desativada', classe: 'badge-soft-danger' },
  { valor: 'AGUARDA_PASSWORD', texto: 'Aguarda password', classe: 'badge-soft-warning' }
];
const FICHAS: { valor: FiltroFicha; texto: string }[] = [
  { valor: 'ATIVOS', texto: 'Ativos' },
  { valor: 'INATIVOS', texto: 'Inativos' },
  { valor: 'TODOS', texto: 'Todos' }
];

@Component({
  selector: 'app-admin-atletas',
  standalone: true,
  imports: [CommonModule, FormsModule, ReenviarConviteComponent, UnificarAtletaComponent],
  templateUrl: './admin-atletas.component.html',
  styleUrls: ['../admin-seccao.css']
})
export class AdminAtletasComponent implements OnInit {
  readonly estados = ESTADOS;
  readonly fichas = FICHAS;

  linhas: LinhaAtleta[] = [];
  filtradas: LinhaAtleta[] = [];
  paginaLinhas: LinhaAtleta[] = [];
  contEstado: { [estado: string]: number } = {};
  contFicha: { [ficha: string]: number } = {};
  totalBase = 0;
  equipas: { id: number; escalao: string }[] = [];

  pesquisa = '';
  idEscalao = 0;
  estado = '';
  ficha: FiltroFicha = 'ATIVOS';
  pagina = 1;

  loading = true;
  erroCarregar = '';
  erroEscalao = '';
  // Notificação como em Administração › Perfis e permissões (toastr); não fica no ecrã
  get sucesso(): string { return ''; }
  set sucesso(m: string) { if (m) { this.toastr.success(m); } }
  // Notificação como em Administração › Perfis e permissões (toastr); não fica no ecrã
  get erro(): string { return ''; }
  set erro(m: string) { if (m) { this.toastr.error(m); } }
  copiado: number | null = null;
  conviteReenvio: { user: string; email: string; nome: string } | null = null;
  unificando: LinhaAtleta | null = null;
  aGravar = false;

  constructor(private toastr: ToastrService, private loginService: LoginServiceService, private equipaService: EquipaService, private router: Router) { }

  ngOnInit(): void {
    const e = this.loginService.getEstadoAdministracao().atletas;
    this.pesquisa = e.pesquisa;
    this.idEscalao = e.idEscalao;
    this.estado = e.estado;
    this.ficha = e.ficha ?? 'ATIVOS';
    this.pagina = e.pagina;
    this.equipaService.getEquipasPorEpoca().subscribe({
      next: (lista) => { this.equipas = lista ?? []; this.preencheEscaloes(); },
      error: () => { this.erroEscalao = 'Não foi possível carregar os escalões da época atual.'; }
    });
    this.carregar();
  }

  carregar(): void {
    this.loading = true;
    this.erroCarregar = '';
    this.loginService.getAtletasAdmin().subscribe({
      next: (atletas) => {
        this.loading = false;
        if (!Array.isArray(atletas)) {
          this.erroCarregar = 'Não foi possível carregar os atletas.';
          return;
        }
        this.linhas = (atletas as FichaAtletaAdmin[])
          .map(a => ({ ...a, nome: a.nome ?? '', equipas: a.equipas ?? [], duplicados: a.duplicados ?? [], escalao: '', pesquisa: normalizar(a.nome) }))
          .sort((a, b) => a.nome.localeCompare(b.nome, 'pt', { sensitivity: 'base' }));
        this.preencheEscaloes();
        this.aplicar(false);
      },
      error: (err) => {
        console.error('Erro ao carregar os atletas:', err);
        this.loading = false;
        this.erroCarregar = mensagemErro(err, 'Não foi possível carregar os atletas.');
      }
    });
  }

  // Texto do escalão a partir das equipas da época atual que vêm em cada linha (funciona com inativos)
  private preencheEscaloes(): void {
    const nomes = new Map(this.equipas.map(e => [e.id, e.escalao]));
    for (const l of this.linhas) {
      l.escalao = l.equipas.map(id => nomes.get(id)).filter(n => !!n).join(', ');
    }
  }

  filtrarEscalao(id: number): void {
    this.idEscalao = Number(id) || 0;
    this.aplicar();
  }

  aplicar(voltarAoInicio = true): void {
    if (voltarAoInicio) { this.pagina = 1; }
    const termo = normalizar(this.pesquisa.trim());
    const pesquisadas = this.linhas.filter(l => (!this.idEscalao || l.equipas.includes(this.idEscalao))
      && (!termo || l.pesquisa.includes(termo)));
    this.contFicha = {
      ATIVOS: pesquisadas.filter(l => l.estadoFicha === '1').length,
      INATIVOS: pesquisadas.filter(l => l.estadoFicha !== '1').length,
      TODOS: pesquisadas.length
    };
    const base = pesquisadas.filter(l => this.ficha === 'TODOS' || (this.ficha === 'ATIVOS') === (l.estadoFicha === '1'));
    this.totalBase = base.length;
    this.contEstado = {};
    for (const l of base) { this.contEstado[l.estado] = (this.contEstado[l.estado] ?? 0) + 1; }
    this.filtradas = this.estado ? base.filter(l => l.estado === this.estado) : base;
    if (this.pagina > this.totalPaginas) { this.pagina = this.totalPaginas; }
    this.paginaLinhas = this.filtradas.slice((this.pagina - 1) * PAGINA, this.pagina * PAGINA);

    this.loginService.getEstadoAdministracao().atletas =
      { pesquisa: this.pesquisa, idEscalao: this.idEscalao, estado: this.estado, pagina: this.pagina, ficha: this.ficha };
  }

  filtrarEstado(estado: string): void {
    this.estado = estado;
    this.aplicar();
  }

  filtrarFicha(ficha: FiltroFicha): void {
    this.ficha = ficha;
    this.aplicar();
  }

  irPagina(p: number): void {
    this.pagina = p;
    this.aplicar(false);
  }

  get totalPaginas(): number {
    return Math.max(1, Math.ceil(this.filtradas.length / PAGINA));
  }

  get primeiraLinha(): number {
    return this.filtradas.length === 0 ? 0 : (this.pagina - 1) * PAGINA + 1;
  }

  get ultimaLinha(): number {
    return Math.min(this.pagina * PAGINA, this.filtradas.length);
  }

  textoEstado(estado: string): string {
    return ESTADOS.find(e => e.valor === estado)?.texto ?? estado;
  }

  classeEstado(estado: string): string {
    return ESTADOS.find(e => e.valor === estado)?.classe ?? 'badge-soft-secondary';
  }

  textoFicha(l: LinhaAtleta): string {
    if (l.idUnificadoEm) { return `Unificado em ${l.nomeUnificadoEm} (${l.idUnificadoEm})`; }
    return l.estadoFicha === '1' ? 'Ativo' : 'Inativo';
  }

  classeFicha(l: LinhaAtleta): string {
    if (l.idUnificadoEm) { return 'badge-soft-secondary'; }
    return l.estadoFicha === '1' ? 'badge-soft-success' : 'badge-soft-danger';
  }

  // ===== Ativar e desativar a ficha =====
  desativar(l: LinhaAtleta): void {
    if (this.aGravar) { return; }
    this.aGravar = true;
    this.loginService.previewDesativarJogador(l.idJogador).subscribe({
      next: (p: any) => {
        if (!p) { this.aGravar = false; this.erro = `Não foi possível verificar as convocatórias de ${l.nome}; nada foi alterado.`; return; }
        const texto = `Desativar ${l.nome}?\n\n`
          + 'Sai das listas de seleção, convocatórias e marcações futuras, e a conta de atleta deixa de poder entrar. '
          + 'As equipas e o histórico mantêm-se.\n\n'
          + `Convocatórias futuras: ${p?.jogosFuturos ?? 0} jogo(s) e ${p?.treinosFuturos ?? 0} treino(s) `
          + '(mantêm-se; ajuste-as se for preciso).'
          + (p?.convitesPendentes ? '\nO convite pendente é cancelado.' : '');
        if (!confirm(texto)) { this.aGravar = false; return; }
        this.loginService.desativarJogador(l.idJogador).subscribe({
          next: (r) => {
            this.aGravar = false;
            if (!r) { this.erro = `Não foi possível desativar ${l.nome}.`; return; }
            this.sucesso = `${l.nome} desativado.`;
            this.carregar();
          },
          error: (err) => { this.aGravar = false; this.erro = mensagemErro(err, `Não foi possível desativar ${l.nome}.`); }
        });
      },
      error: (err) => { this.aGravar = false; this.erro = mensagemErro(err, `Não foi possível desativar ${l.nome}.`); }
    });
  }

  reativar(l: LinhaAtleta): void {
    if (this.aGravar) { return; }
    if (!confirm(`Reativar ${l.nome}?\n\nA conta de atleta, se existir, não é reativada automaticamente.`)) { return; }
    this.aGravar = true;
    this.loginService.reativarJogador(l.idJogador).subscribe({
      next: (r) => {
        this.aGravar = false;
        if (!r) { this.erro = `Não foi possível reativar ${l.nome}.`; return; }
        this.sucesso = `${l.nome} reativado.`;
        this.carregar();
      },
      error: (err) => { this.aGravar = false; this.erro = mensagemErro(err, `Não foi possível reativar ${l.nome}.`); }
    });
  }

  // ===== Unificar =====
  abrirUnificar(l: LinhaAtleta): void {
    this.unificando = l;
  }

  unificacaoConcluida(mensagem: string): void {
    this.unificando = null;
    this.sucesso = mensagem;
    this.carregar();
  }

  // ===== Navegação =====
  convidar(linha?: LinhaAtleta): void {
    const queryParams: any = { perfil: 'ATLETA' };
    if (linha) { queryParams.idJogador = linha.idJogador; }
    this.router.navigate(['/gestao-utilizador/0'], { queryParams });
  }

  gerir(linha: LinhaAtleta): void {
    this.router.navigate(['/gestao-utilizador/' + linha.idUtilizador]);
  }

  // ===== Convites pendentes =====
  copiarLink(linha: LinhaAtleta): void {
    if (!linha.code) { return; }
    const link = linkAtivacao(linha.code);
    copiarTexto(link).then(ok => {
      if (ok) {
        this.copiado = linha.idJogador;
        setTimeout(() => { if (this.copiado === linha.idJogador) { this.copiado = null; } }, 3000);
      } else {
        // alternativa quando a cópia não é possível: mostrar o link para copiar à mão
        window.prompt('Não foi possível copiar automaticamente. Copie o link de ativação:', link);
      }
    });
  }

  abrirReenvio(linha: LinhaAtleta): void {
    this.conviteReenvio = { user: linha.user ?? '', email: linha.email ?? '', nome: linha.nome };
  }

  reenvioConcluido(mensagem: string): void {
    this.conviteReenvio = null;
    this.limparMensagens();
    this.sucesso = mensagem;
    this.carregar();
  }

  cancelarConvite(linha: LinhaAtleta): void {
    if (!linha.user) { return; }
    if (!confirm(`Cancelar o convite de ${linha.user} (${linha.nome})?\n\nO link de ativação deixa de funcionar.`)) { return; }
    this.limparMensagens();
    this.loginService.cancelarConvite(linha.user).subscribe({
      next: () => {
        this.sucesso = `Convite de ${linha.user} cancelado.`;
        this.carregar();
      },
      error: (err) => {
        this.erro = mensagemErro(err, `Não foi possível cancelar o convite de ${linha.user}.`);
        this.carregar();
      }
    });
  }

  limparMensagens(): void {
    this.sucesso = '';
    this.erro = '';
  }
}
