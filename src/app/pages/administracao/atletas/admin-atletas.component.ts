import { ToastrService } from 'ngx-toastr';
import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { forkJoin } from 'rxjs';
import { LoginServiceService } from '../../../services/login-service.service';
import { EquipaService } from '../../../services/equipa.service';
import { ReenviarConviteComponent } from '../reenviar-convite/reenviar-convite.component';
import { copiarTexto, linkAtivacao, mensagemErro, normalizar } from '../convite-link';

interface AcessoAtleta {
  idJogador: number;
  estado: string;   // SEM_CONTA, PENDENTE, ATIVA, DESATIVADA, AGUARDA_PASSWORD
  idUtilizador: number | null;
  user: string | null;
  email: string | null;
  code: string | null;
}

interface LinhaAtleta extends AcessoAtleta {
  nome: string;
  escalao: string;
  pesquisa: string;
}

const PAGINA = 25;
const ESTADOS: { valor: string; texto: string; classe: string }[] = [
  { valor: 'SEM_CONTA', texto: 'Sem conta', classe: 'badge-soft-secondary' },
  { valor: 'PENDENTE', texto: 'Convite pendente', classe: 'badge-soft-info' },
  { valor: 'ATIVA', texto: 'Ativa', classe: 'badge-soft-success' },
  { valor: 'DESATIVADA', texto: 'Desativada', classe: 'badge-soft-danger' },
  { valor: 'AGUARDA_PASSWORD', texto: 'Aguarda password', classe: 'badge-soft-warning' }
];

@Component({
  selector: 'app-admin-atletas',
  standalone: true,
  imports: [CommonModule, FormsModule, ReenviarConviteComponent],
  templateUrl: './admin-atletas.component.html',
  styleUrls: ['../admin-seccao.css']
})
export class AdminAtletasComponent implements OnInit {
  readonly estados = ESTADOS;

  linhas: LinhaAtleta[] = [];
  filtradas: LinhaAtleta[] = [];
  paginaLinhas: LinhaAtleta[] = [];
  contEstado: { [estado: string]: number } = {};
  totalBase = 0;
  equipas: { id: number; escalao: string }[] = [];
  private idsPorEquipa: { [idEquipa: number]: Set<number> } = {};

  pesquisa = '';
  idEscalao = 0;
  estado = '';
  pagina = 1;

  loading = true;
  loadingEscalao = false;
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

  constructor(private toastr: ToastrService, private loginService: LoginServiceService, private equipaService: EquipaService, private router: Router) { }

  ngOnInit(): void {
    const e = this.loginService.getEstadoAdministracao().atletas;
    this.pesquisa = e.pesquisa;
    this.idEscalao = e.idEscalao;
    this.estado = e.estado;
    this.pagina = e.pagina;
    this.equipaService.getEquipasPorEpoca().subscribe({
      next: (lista) => { this.equipas = lista ?? []; },
      error: () => { this.erroEscalao = 'Não foi possível carregar os escalões da época atual.'; }
    });
    this.carregar();
  }

  carregar(): void {
    this.loading = true;
    this.erroCarregar = '';
    forkJoin([this.equipaService.getAllJogadores(), this.loginService.getAcessoAtletas()]).subscribe({
      next: ([jogadores, acessos]) => {
        this.loading = false;
        if (!Array.isArray(jogadores) || !Array.isArray(acessos)) {
          this.erroCarregar = 'Não foi possível carregar o acesso dos atletas.';
          return;
        }
        // getAcessoAtletas só devolve jogadores ativos: a lista final segue esse conjunto
        const porId = new Map<number, AcessoAtleta>(acessos.map((a: AcessoAtleta) => [a.idJogador, a]));
        this.linhas = (jogadores as JogadorSeleccao[])
          .filter(j => porId.has(j.id_Jogador))
          .map(j => ({
            ...porId.get(j.id_Jogador)!,
            nome: j.nome_Jogador ?? '',
            escalao: j.escalao ?? '',
            pesquisa: normalizar(j.nome_Jogador)
          }))
          .sort((a, b) => a.nome.localeCompare(b.nome, 'pt', { sensitivity: 'base' }));
        this.filtrarEscalao(this.idEscalao, false);
      },
      error: (err) => {
        console.error('Erro ao carregar acesso dos atletas:', err);
        this.loading = false;
        this.erroCarregar = mensagemErro(err, 'Não foi possível carregar o acesso dos atletas.');
      }
    });
  }

  // Filtro por escalão da época atual: cruza por id os jogadores da equipa (em cache), como em gestaoutilizador
  filtrarEscalao(id: number, voltarAoInicio = true): void {
    this.idEscalao = Number(id) || 0;
    this.erroEscalao = '';
    if (!this.idEscalao || this.idsPorEquipa[this.idEscalao]) {
      this.loadingEscalao = false;
      this.aplicar(voltarAoInicio);
      return;
    }
    const pedido = this.idEscalao;
    this.loadingEscalao = true;
    this.equipaService.getEquipabyIDLight(String(pedido)).subscribe({
      next: (equipa: any) => {
        if (this.idEscalao !== pedido) { return; }
        this.loadingEscalao = false;
        if (!equipa) { this.erroEscalao = 'Não foi possível carregar os jogadores do escalão.'; return; }
        // o left join devolve id 0 quando a equipa está vazia ou o jogador está inativo
        this.idsPorEquipa[pedido] = new Set((equipa.jogadores ?? []).map((j: any) => j.id).filter((x: number) => x > 0));
        this.aplicar(voltarAoInicio);
      },
      error: () => {
        if (this.idEscalao !== pedido) { return; }
        this.loadingEscalao = false;
        this.erroEscalao = 'Não foi possível carregar os jogadores do escalão.';
      }
    });
  }

  aplicar(voltarAoInicio = true): void {
    if (voltarAoInicio) { this.pagina = 1; }
    const ids = this.idEscalao ? this.idsPorEquipa[this.idEscalao] : null;
    const termo = normalizar(this.pesquisa.trim());
    const base = this.linhas.filter(l => (!ids || ids.has(l.idJogador)) && (!termo || l.pesquisa.includes(termo)));
    this.totalBase = base.length;
    this.contEstado = {};
    for (const l of base) { this.contEstado[l.estado] = (this.contEstado[l.estado] ?? 0) + 1; }
    this.filtradas = this.estado ? base.filter(l => l.estado === this.estado) : base;
    if (this.pagina > this.totalPaginas) { this.pagina = this.totalPaginas; }
    this.paginaLinhas = this.filtradas.slice((this.pagina - 1) * PAGINA, this.pagina * PAGINA);

    this.loginService.getEstadoAdministracao().atletas =
      { pesquisa: this.pesquisa, idEscalao: this.idEscalao, estado: this.estado, pagina: this.pagina };
  }

  filtrarEstado(estado: string): void {
    this.estado = estado;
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
