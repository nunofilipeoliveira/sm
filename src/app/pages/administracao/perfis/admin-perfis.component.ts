import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ToastrService } from 'ngx-toastr';
import { PermissaoAdminData, PermissaoPerfilData, PermissaoService } from '../../../services/permissao.service';
import { ConfirmacaoService } from '../../../services/confirmacao.service';
import { mensagemErroGravar, mensagemErroLista } from '../convite-link';

// Nome e descrição de cada perfil configurável (Q15). O ADMIN não é configurável (R2).
const PERFIS: Record<string, { nome: string; descricao: string }> = {
  TREINADOR: { nome: 'Treinador', descricao: 'Contas de treinadores e treinadores-adjuntos.' },
  UTILIZADOR: { nome: 'Utilizador', descricao: 'Perfil por omissão das contas criadas à mão na Administração.' },
  STAFF: { nome: 'Staff', descricao: 'Seccionistas e outras funções de apoio (só as suas equipas).' }
};

// Perfis e permissões: 3 perfis x 6 permissões, gravação por perfil inteiro (D-G).
// "Editar" implica "Ver" (R6) e é o ecrã que o aplica: o servidor devolve o valor gravado e recusa (400) o que não cumpre.
// Só o ADMIN entra; o servidor recusa os outros e outros tenants (403).
@Component({
  selector: 'app-admin-perfis',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './admin-perfis.component.html',
  styleUrls: ['../admin-seccao.css', './admin-perfis.component.css']
})
export class AdminPerfisComponent implements OnInit {
  perfis: PermissaoPerfilData[] = [];
  restricoesAceites = true;
  loading = true;
  erroLista = '';
  aGravar: string | null = null;
  /** Estado em edição por perfil (o que os interruptores mostram), separado do gravado. */
  edicao: Record<string, Record<string, boolean>> = {};

  constructor(private permissaoService: PermissaoService, private confirmacao: ConfirmacaoService,
    private toastr: ToastrService) { }

  ngOnInit(): void {
    this.carregar();
  }

  /** Catálogo (igual em todos os perfis) para a legenda. */
  get catalogo(): PermissaoAdminData[] {
    return this.perfis[0]?.permissoes ?? [];
  }

  carregar(): void {
    this.loading = true;
    this.erroLista = '';
    this.permissaoService.getPermissoesAdmin().subscribe({
      next: (data) => {
        this.restricoesAceites = data?.restricoesAceites === true;
        this.perfis = data?.perfis ?? [];
        this.perfis.forEach(p => this.repoeEdicao(p));
        this.loading = false;
      },
      error: (err) => {
        console.error('Erro ao carregar permissões:', err);
        this.erroLista = mensagemErroLista(err, 'Só o administrador do clube pode ver as permissões.',
          'Não foi possível carregar as permissões.');
        this.loading = false;
      }
    });
  }

  nome(perfil: string): string { return PERFIS[perfil]?.nome ?? perfil; }
  descricao(perfil: string): string { return PERFIS[perfil]?.descricao ?? ''; }

  /** Dependentes de uma permissão (as que a exigem). */
  private dependentes(p: PermissaoPerfilData, codigo: string): PermissaoAdminData[] {
    return p.permissoes.filter(q => q.requer === codigo);
  }

  /** Repõe a edição a partir do gravado, com o R6 aplicado (um "editar" sem o "ver" conta como desligado). */
  private repoeEdicao(p: PermissaoPerfilData): void {
    const e: Record<string, boolean> = {};
    p.permissoes.forEach(q => e[q.codigo] = q.ativo === true);
    p.permissoes.forEach(q => { if (q.requer && !e[q.requer]) { e[q.codigo] = false; } });
    this.edicao[p.perfil] = e;
  }

  /**
   * Q12: o servidor não exige token em todos os pedidos e o perfil já tem uma permissão retirada
   * (desligada com omissão ligada). Qualquer gravação dá 409: só se pode repor.
   */
  soRepor(p: PermissaoPerfilData): boolean {
    return !this.restricoesAceites && p.permissoes.some(q => q.omissao && !q.ativo);
  }

  /** Interruptor bloqueado: a gravar, perfil só com repor, ou (Q12) desligar retiraria uma permissão com omissão ligada. */
  bloqueado(p: PermissaoPerfilData, q: PermissaoAdminData): boolean {
    if (this.aGravar !== null || this.soRepor(p)) { return true; }
    const e = this.edicao[p.perfil];
    if (this.restricoesAceites || !e[q.codigo]) { return false; }
    return q.omissao || this.dependentes(p, q.codigo).some(d => d.omissao && e[d.codigo]);
  }

  /** R6: ligar "editar" liga "ver"; desligar "ver" desliga "editar". */
  mudar(p: PermissaoPerfilData, q: PermissaoAdminData, evento: Event): void {
    const ativo = (evento.target as HTMLInputElement).checked;
    const e = { ...this.edicao[p.perfil], [q.codigo]: ativo };
    if (ativo && q.requer) { e[q.requer] = true; }
    if (!ativo) { this.dependentes(p, q.codigo).forEach(d => e[d.codigo] = false); }
    this.edicao[p.perfil] = e;
  }

  /** Permissões cujo valor em edição é diferente do gravado. */
  alteracoes(p: PermissaoPerfilData): PermissaoAdminData[] {
    const e = this.edicao[p.perfil] ?? {};
    return p.permissoes.filter(q => e[q.codigo] !== (q.ativo === true));
  }

  /** O gravado já é igual aos valores por omissão: não há nada para repor. */
  igualOmissao(p: PermissaoPerfilData): boolean {
    return p.permissoes.every(q => (q.ativo === true) === (q.omissao === true));
  }

  anular(p: PermissaoPerfilData): void {
    this.repoeEdicao(p);
  }

  async gravar(p: PermissaoPerfilData): Promise<void> {
    const mudam = this.alteracoes(p);
    if (mudam.length === 0) { return; }
    const e = this.edicao[p.perfil];
    const ok = await this.confirmacao.confirmar({
      titulo: `Gravar as permissões de ${this.nome(p.perfil)}?`,
      texto: 'Vale logo nos pedidos seguintes de todas as contas deste perfil.',
      detalhes: mudam.map(q => `${q.nome}: ${e[q.codigo] ? 'passa a ligado' : 'passa a desligado'}`),
      botaoConfirmar: 'Gravar permissões'
    });
    if (!ok) { return; }
    this.aGravar = p.perfil;
    const permissoes = p.permissoes.map(q => ({ codigo: q.codigo, ativo: e[q.codigo] === true }));
    this.permissaoService.setPermissoesPerfil(p.perfil, permissoes).subscribe({
      next: (item) => {
        this.substitui(item);
        this.aGravar = null;
        this.toastr.success(`Permissões de ${this.nome(p.perfil)} gravadas.`);
      },
      error: (err) => {
        console.error('Erro ao gravar permissões:', err);
        this.aGravar = null;
        this.toastr.error(err?.status === 403
          ? 'Só o administrador do clube pode alterar permissões.'
          : mensagemErroGravar(err, `Não foi possível gravar as permissões de ${this.nome(p.perfil)}.`));
        if (err?.status === 409) { this.carregar(); } // o modo do servidor pode ter mudado: atualiza o aviso
      }
    });
  }

  async repor(p: PermissaoPerfilData): Promise<void> {
    const ok = await this.confirmacao.confirmar({
      titulo: `Repor os valores por omissão de ${this.nome(p.perfil)}?`,
      texto: 'As permissões deste perfil voltam aos valores iniciais. As alterações por gravar perdem-se.',
      botaoConfirmar: 'Repor valores por omissão'
    });
    if (!ok) { return; }
    this.aGravar = p.perfil;
    this.permissaoService.reporPermissoesPerfil(p.perfil).subscribe({
      next: (item) => {
        this.substitui(item);
        this.aGravar = null;
        this.toastr.success(`Valores por omissão repostos em ${this.nome(p.perfil)}.`);
      },
      error: (err) => {
        console.error('Erro ao repor permissões:', err);
        this.aGravar = null;
        this.toastr.error(err?.status === 403
          ? 'Só o administrador do clube pode alterar permissões.'
          : mensagemErroGravar(err, `Não foi possível repor as permissões de ${this.nome(p.perfil)}.`));
      }
    });
  }

  private substitui(item: PermissaoPerfilData): void {
    const i = this.perfis.findIndex(x => x.perfil === item?.perfil);
    if (i === -1) { this.carregar(); return; }
    this.perfis[i] = item;
    this.repoeEdicao(item);
  }

  // "Alterado por X em dd/mm/aaaa"; sem registo vale a omissão
  ultimaAlteracao(p: PermissaoPerfilData): string {
    const d = p.dataAlteracao != null ? new Date(p.dataAlteracao) : null;
    if (!d || isNaN(d.getTime())) { return 'Sem alterações: valores por omissão.'; }
    const quem = p.alteradoPor ? ` por ${p.alteradoPor}` : '';
    return `Alterado${quem} em ${d.toLocaleDateString('pt-PT')}, às ${d.toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' })}.`;
  }

  trackCodigo(_: number, q: PermissaoAdminData): string { return q.codigo; }
  trackPerfil(_: number, p: PermissaoPerfilData): string { return p.perfil; }
}
