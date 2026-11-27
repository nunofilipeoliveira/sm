import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ToastrService } from 'ngx-toastr';
import { BalnearioService } from '../../../services/balneario.service';
import { ConfirmacaoService } from '../../../services/confirmacao.service';
import { BalnearioData, ConfigBalneariosData, EscalaoBalneariosData, UsoBalneario } from '../../micro-ciclo/microCicloData';
import { mensagemErroGravar, mensagemErroLista } from '../convite-link';

/** Linha editável de um balneário (a libertação vazia = a global do clube). */
interface LinhaBalneario {
  id: number; nome: string; libertacao: number | null; ativo: boolean; emUso: boolean; original: BalnearioData;
  // v2 "Quem pode usar" (uso undefined com o backend v1: o campo esconde-se)
  uso: UsoBalneario | undefined; usoEscaloes: number[]; usoAdversarios: boolean;
}

/** Destinatário de uma regra: um escalão ou os adversários. */
type Destinatario = number | 'ADV';

export const MENSAGEM_SEM_ESCALAO = 'Escolha pelo menos um escalão.';

export const MAXIMO_MINUTOS = 240;
export const MAXIMO_NOME = 30;

// Balneários do clube (desenho §7.1, FE-2): catálogo, tempos, preferências e prioridade.
// Só o ADMIN, com MICRO_CICLO: o separador esconde-se nos outros casos, mas é o backend que recusa (403).
@Component({
  selector: 'app-admin-balnearios',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './admin-balnearios.component.html',
  styleUrls: ['../admin-seccao.css', './admin-balnearios.component.css']
})
export class AdminBalneariosComponent implements OnInit {
  readonly MAXIMO_NOME = MAXIMO_NOME;
  readonly MAXIMO_MINUTOS = MAXIMO_MINUTOS;

  loading = true;
  indisponivel = false;
  erroLista = '';
  erro = '';
  aGravar = false;

  linhas: LinhaBalneario[] = [];
  /** Ordem local dos ids (gravada com as regras). */
  ordem: number[] = [];
  ordemMudou = false;
  novoNome = '';
  antecedencia: number | null = 30;
  permanencia: number | null = 30;
  libertacao: number | null = 0;
  escaloes: EscalaoBalneariosData[] = [];
  preferenciaAdversarios: number[] = [];
  prioridade: number[] = [];
  /** O select "Acrescentar" de cada lista (chave da lista → id escolhido). */
  escolha: Record<string, number | null> = {};

  constructor(private balnearioService: BalnearioService, private confirmacao: ConfirmacaoService, private toastr: ToastrService) { }

  ngOnInit(): void {
    this.carregar();
  }

  carregar(): void {
    this.loading = true;
    this.erroLista = '';
    this.erro = '';
    this.balnearioService.getConfig().subscribe({
      next: (c) => { this.aplicar(c); this.loading = false; },
      error: (err) => {
        console.error('Erro ao carregar balneários:', err);
        this.loading = false;
        // 403 (sem ADMIN ou MICRO_CICLO) ou 404 (backend antigo): a secção não existe
        if (err?.status === 403 || err?.status === 404) { this.indisponivel = true; return; }
        this.erroLista = mensagemErroLista(err, 'Os balneários não estão disponíveis.', 'Não foi possível carregar os balneários.');
      }
    });
  }

  /** Aplica a configuração do servidor (tudo: depois de carregar ou de gravar as regras). */
  private aplicar(c: ConfigBalneariosData): void {
    this.aplicarCatalogo(c, true);
    this.antecedencia = c.antecedencia;
    this.permanencia = c.permanencia;
    this.libertacao = c.libertacao;
    this.escaloes = (c.escaloes ?? []).map(e => ({ ...e, preferencias: [...(e.preferencias ?? [])] }));
    this.preferenciaAdversarios = [...(c.preferenciaAdversarios ?? [])];
    this.prioridade = [...(c.prioridade ?? [])];
    this.ordemMudou = false;
  }

  /**
   * Depois de gravar ou apagar um balneário: refaz as linhas sem perder as regras por gravar.
   * Com `tudo`, a ordem vem do servidor; senão mantém-se a local e os novos vão para o fim.
   */
  private aplicarCatalogo(c: ConfigBalneariosData, tudo: boolean): void {
    const lista = c.balnearios ?? [];
    const ids = lista.map(b => b.id);
    this.linhas = lista.map(b => ({
      id: b.id, nome: b.nome, libertacao: b.libertacao, ativo: b.ativo, emUso: b.emUso, original: b,
      uso: b.uso, usoEscaloes: [...(b.usoEscaloes ?? [])], usoAdversarios: !!b.usoAdversarios
    }));
    this.ordem = tudo ? ids : [...this.ordem.filter(id => ids.includes(id)), ...ids.filter(id => !this.ordem.includes(id))];
    if (!tudo) {
      const existe = (id: number) => ids.includes(id);
      this.escaloes.forEach(e => e.preferencias = e.preferencias.filter(existe));
      this.preferenciaAdversarios = this.preferenciaAdversarios.filter(existe);
    }
  }

  get linhasOrdenadas(): LinhaBalneario[] {
    return this.ordem.map(id => this.linhas.find(l => l.id === id)).filter((l): l is LinhaBalneario => !!l);
  }

  get temBalnearios(): boolean { return this.linhas.length > 0; }

  nome(id: number): string { return this.linhas.find(l => l.id === id)?.nome ?? String(id); }
  inativo(id: number): boolean { return this.linhas.find(l => l.id === id)?.original.ativo === false; }
  nomeEscalao(id: number): string { return this.escaloes.find(e => e.idEscalao === id)?.nome ?? String(id); }

  // --- Balneários ----------------------------------------------------------------------------------------
  mudouLinha(l: LinhaBalneario): boolean {
    return l.nome !== l.original.nome || (l.libertacao ?? null) !== (l.original.libertacao ?? null) || l.ativo !== l.original.ativo
      || this.mudouUso(l);
  }

  /** Em "Todos" as listas não contam (o servidor descarta-as). */
  private mudouUso(l: LinhaBalneario): boolean {
    const o = l.original;
    if (o.uso === undefined || (l.uso === 'TODOS' && o.uso === 'TODOS')) { return false; }
    if (l.uso !== o.uso) { return true; }
    const ordena = (x: number[]) => [...x].sort((a, b) => a - b).join(',');
    return ordena(l.usoEscaloes) !== ordena(o.usoEscaloes ?? []) || l.usoAdversarios !== !!o.usoAdversarios;
  }

  // --- Quem pode usar (v2) -----------------------------------------------------------------------------------
  temRegra(l: LinhaBalneario): boolean { return l.uso === 'DEDICADO' || l.uso === 'EXCLUSAO'; }

  alternarEscalao(l: LinhaBalneario, id: number): void {
    l.usoEscaloes = l.usoEscaloes.includes(id) ? l.usoEscaloes.filter(x => x !== id) : [...l.usoEscaloes, id];
  }

  /** A mesma regra do `permite` do servidor (CalculoBalnearios). */
  private pode(l: LinhaBalneario, d: Destinatario): boolean {
    if (!this.temRegra(l)) { return true; }
    const naLista = d === 'ADV' ? l.usoAdversarios : l.usoEscaloes.includes(d);
    return l.uso === 'DEDICADO' ? naLista : !naLista;
  }

  /** R48: avisos de um escalão (ou dos adversários) sobre as suas preferências. Só contam os balneários ativos. */
  avisosDestinatario(d: Destinatario, nome: string, preferencias: number[]): string[] {
    const adv = d === 'ADV';
    const ativos = this.linhas.filter(l => l.ativo);
    const avisos = preferencias.map(id => this.linhas.find(l => l.id === id))
      .filter((l): l is LinhaBalneario => !!l && l.ativo && !this.pode(l, d))
      .map(l => adv ? `Os adversários preferem o ${l.nome}, mas não o podem usar: esta preferência é ignorada`
        : `O ${nome} prefere o ${l.nome}, mas não o pode usar: esta preferência é ignorada`);
    if (ativos.length && !ativos.some(l => this.pode(l, d))) {
      avisos.push(adv ? 'Os adversários não podem usar nenhum balneário ativo' : `O ${nome} não pode usar nenhum balneário ativo`);
    }
    return avisos;
  }

  /** R48: um balneário ativo dedicado só a escalões sem equipas na época ativa. */
  semUtilizadores(l: LinhaBalneario): boolean {
    return l.ativo && l.uso === 'DEDICADO' && !l.usoAdversarios && l.usoEscaloes.length > 0
      && l.usoEscaloes.every(id => !this.escaloes.find(e => e.idEscalao === id)?.comEquipas);
  }

  /** Validação do cliente (o servidor valida o mesmo). Devolve a mensagem ou null. */
  private erroBalneario(nome: string, libertacao: number | null): string | null {
    if (!nome.trim()) { return 'Indique o nome do balneário.'; }
    if (nome.trim().length > MAXIMO_NOME) { return `O nome tem no máximo ${MAXIMO_NOME} caracteres.`; }
    if (!this.minutosValidos(libertacao, true)) { return `A libertação tem de estar entre 0 e ${MAXIMO_MINUTOS} minutos.`; }
    return null;
  }

  minutosValidos(v: number | null, vazioValido: boolean): boolean {
    if (v === null || v === undefined || (v as unknown) === '') { return vazioValido; }
    return Number.isInteger(v) && v >= 0 && v <= MAXIMO_MINUTOS;
  }

  gravarLinha(l: LinhaBalneario): void {
    const libertacao = (l.libertacao as unknown) === '' ? null : l.libertacao;
    const erro = this.erroBalneario(l.nome, libertacao);
    if (erro) { this.erro = erro; return; }
    if (this.temRegra(l) && !l.usoEscaloes.length && !l.usoAdversarios) { this.erro = MENSAGEM_SEM_ESCALAO; return; }
    // Backend v1 (uso undefined): não se envia a regra. Backend v2: envia-se sempre (com TODOS o servidor descarta a lista).
    const uso = l.original.uso === undefined ? {} : { uso: l.uso, usoEscaloes: [...l.usoEscaloes], usoAdversarios: l.usoAdversarios };
    this.gravarBalneario({ id: l.id, nome: l.nome.trim(), libertacao, ativo: l.ativo, ...uso }, `Balneário ${l.nome.trim()} gravado.`);
  }

  acrescentar(): void {
    const erro = this.erroBalneario(this.novoNome, null);
    if (erro) { this.erro = erro; return; }
    const nome = this.novoNome.trim();
    this.gravarBalneario({ id: 0, nome, libertacao: null, ativo: true }, `Balneário ${nome} acrescentado.`, () => this.novoNome = '');
  }

  private gravarBalneario(b: Parameters<BalnearioService['gravarBalneario']>[0], ok: string, depois?: () => void): void {
    this.erro = '';
    this.aGravar = true;
    this.balnearioService.gravarBalneario(b).subscribe({
      next: (c) => { this.aGravar = false; this.aplicarCatalogo(c, false); depois?.(); this.toastr.success(ok); },
      error: (err) => {
        console.error('Erro ao gravar balneário:', err);
        this.aGravar = false;
        this.erro = mensagemErroGravar(err, 'Não foi possível gravar o balneário.');
      }
    });
  }

  async apagar(l: LinhaBalneario): Promise<void> {
    const ok = await this.confirmacao.confirmar({
      titulo: `Apagar o balneário ${l.original.nome}?`,
      texto: 'Sai também das preferências. Esta ação não se pode desfazer.',
      botaoConfirmar: `Apagar ${l.original.nome}`, perigo: true
    });
    if (!ok) { return; }
    this.erro = '';
    this.aGravar = true;
    this.balnearioService.apagarBalneario(l.id).subscribe({
      next: (c) => { this.aGravar = false; this.aplicarCatalogo(c, false); this.toastr.success(`Balneário ${l.original.nome} apagado.`); },
      error: (err) => {
        console.error('Erro ao apagar balneário:', err);
        this.aGravar = false;
        this.erro = mensagemErroGravar(err, 'Não foi possível apagar o balneário.');
      }
    });
  }

  moverOrdem(i: number, delta: number): void {
    if (this.mover(this.ordem, i, delta)) { this.ordemMudou = true; }
  }

  // --- Listas ordenadas (preferências e prioridade) ---------------------------------------------------------
  mover(lista: number[], i: number, delta: number): boolean {
    const j = i + delta;
    if (j < 0 || j >= lista.length) { return false; }
    [lista[i], lista[j]] = [lista[j], lista[i]];
    return true;
  }

  retirar(lista: number[], i: number): void { lista.splice(i, 1); }

  acrescentarA(lista: number[], chave: string): void {
    const id = Number(this.escolha[chave]);
    if (id && !lista.includes(id)) { lista.push(id); }
    this.escolha[chave] = null;
  }

  /** Balneários ativos que ainda não estão na lista. */
  balneariosFora(lista: number[]): { id: number; nome: string }[] {
    return this.linhasOrdenadas.filter(l => l.original.ativo && !lista.includes(l.id)).map(l => ({ id: l.id, nome: l.original.nome }));
  }

  escaloesFora(lista: number[]): { id: number; nome: string }[] {
    return this.escaloes.filter(e => !lista.includes(e.idEscalao)).map(e => ({ id: e.idEscalao, nome: e.nome }));
  }

  // --- Gravar regras ---------------------------------------------------------------------------------------
  get erroTempos(): string | null {
    const campos: [string, number | null][] = [['A antecedência', this.antecedencia], ['A permanência', this.permanencia], ['A libertação', this.libertacao]];
    const mau = campos.find(([, v]) => !this.minutosValidos(v, false));
    return mau ? `${mau[0]} tem de estar entre 0 e ${MAXIMO_MINUTOS} minutos.` : null;
  }

  gravarRegras(): void {
    const erro = this.erroTempos;
    if (erro) { this.erro = erro; return; }
    this.erro = '';
    this.aGravar = true;
    const pedido: ConfigBalneariosData = {
      antecedencia: this.antecedencia as number, permanencia: this.permanencia as number, libertacao: this.libertacao as number,
      balnearios: [], ordem: [...this.ordem],
      escaloes: this.escaloes.map(e => ({ ...e, preferencias: [...e.preferencias] })),
      preferenciaAdversarios: [...this.preferenciaAdversarios], prioridade: [...this.prioridade]
    };
    this.balnearioService.gravarRegras(pedido).subscribe({
      next: (c) => { this.aGravar = false; this.aplicar(c); this.toastr.success('Regras dos balneários gravadas.'); },
      error: (err) => {
        console.error('Erro ao gravar regras dos balneários:', err);
        this.aGravar = false;
        this.erro = mensagemErroGravar(err, 'Não foi possível gravar as regras.');
      }
    });
  }

  trackId = (_: number, x: { id: number } | number) => typeof x === 'number' ? x : x.id;
}
