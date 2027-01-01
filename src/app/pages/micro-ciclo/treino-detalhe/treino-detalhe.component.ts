import { Component, Input, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NgbActiveModal, NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { ToastrService } from 'ngx-toastr';
import { ConfirmacaoService } from '../../../services/confirmacao.service';
import { JogadorSeleccaoComponent } from '../../jogador-seleccao/jogador-seleccao.component';
import { Observable } from 'rxjs';
import { switchMap } from 'rxjs/operators';
import { MicroCicloService } from '../../../services/micro-ciclo.service';
import { AvatarAtletaComponent } from '../avatar-atleta/avatar-atleta.component';
import { TreinoEditorComponent } from '../treino-editor/treino-editor.component';
import {
  AcaoEstadoTreino, ICONE_ESTADO, TEXTO_ESTADO, TEXTO_QUALIDADE, TreinoConvocadoData, TreinoData, TreinoDetalheData,
  avisoComoAdministrador, ehEvento, textoCategoria, textoTipo, restoFisico, intervaloFisico, v7Fisico, FisicoData,
  TEXTO_RESPOSTA, ICONE_RESPOSTA, EstadoResposta, estadoRespostaConvocado, TreinoAusenciaData, ContagemRespostas, textoAjustadoPor
} from '../microCicloData';
import { deYyyymmdd, formataDiaMes, formataTimestamp, inicioPassou, intervalo, nomeDia, paraYyyymmdd, segundaDe } from '../micro-ciclo-datas';
import { mensagemErro, mensagemErroGravar } from '../../administracao/convite-link';
import { NomeGrPipe } from '../../../shared/nome-gr';

/** Resultado do modal para o contentor (micro-ciclo.component). */
export type ResultadoDetalhe =
  | { acao: 'recarregar' }
  | { acao: 'editar' | 'copiar'; treino: TreinoData }
  | { acao: 'navegar'; url: string[]; queryParams?: Record<string, any> };

// Detalhe do treino: resumo, convocatória (R16), ausências (R41), histórico (R32) e ações por estado e perfil.
@Component({
  selector: 'app-treino-detalhe',
  standalone: true,
  imports: [CommonModule, FormsModule, AvatarAtletaComponent, NomeGrPipe],
  templateUrl: './treino-detalhe.component.html',
  styleUrls: ['./treino-detalhe.component.scss']
})
export class TreinoDetalheComponent implements OnInit {
  @Input({ required: true }) idTreino!: number;
  @Input() isAdmin = false;

  det: TreinoDetalheData | null = null;
  loading = true;
  erroCarregar = '';
  erro = '';
  conflito = false;
  aGravar = false;
  /** Houve alguma alteração gravada: o contentor recarrega a semana ao fechar. */
  alterou = false;

  // Ajustes locais da convocatória até "Gravar convocatória"
  retirar = new Set<number>();
  adicionar = new Map<number, string>();
  /** Acrescentados que são GR na ficha (só para mostrar "(GR)"). */
  adicionarGR = new Set<number>();
  repor = false;

  // Rejeitar e cancelar pedem motivo
  pedirMotivo: 'REJEITAR' | 'CANCELAR' | null = null;
  motivo = '';

  readonly textoEstado = TEXTO_ESTADO;
  readonly iconeEstado = ICONE_ESTADO;
  readonly textoCategoria = textoCategoria;
  readonly formataTimestamp = formataTimestamp;
  // v8 (R236): a resposta de cada convocado (ícone, texto e data quando vem)
  readonly textoResposta = TEXTO_RESPOSTA;
  readonly iconeResposta = ICONE_RESPOSTA;
  respostaDe(c: TreinoConvocadoData): EstadoResposta | null { return estadoRespostaConvocado(c); }

  constructor(public modal: NgbActiveModal, private microCicloService: MicroCicloService, private modalService: NgbModal,
    private confirmacao: ConfirmacaoService, private toastr: ToastrService) { }

  ngOnInit(): void { this.carregar(); }

  get t(): TreinoData { return this.det!.treino; }

  carregar(): void {
    this.loading = true;
    this.erroCarregar = '';
    this.conflito = false;
    this.microCicloService.getTreino(this.idTreino).subscribe({
      next: (d) => { this.loading = false; this.aplicar(d); }, // aplicar pode voltar a carregar (v6: físico ligado → principal)
      error: (err) => {
        console.error('TreinoDetalhe | carregar | erro', err);
        this.loading = false;
        this.erroCarregar = err?.status === 403
          ? 'Não tem acesso a este treino.'
          : mensagemErro(err, 'Não foi possível carregar o treino.');
      }
    });
  }

  private aplicar(d: TreinoDetalheData): void {
    // v6 (X5): um físico ligado (ex.: notificação antiga) abre o treino principal, onde se altera
    const principal = d?.treino?.idTreinoPrincipal;
    if (principal && principal !== this.idTreino) {
      this.idTreino = principal;
      this.carregar();
      return;
    }
    this.det = d;
    this.idsIndisponiveis = new Set(d.ausencias.filter(a => a.idIndisponibilidade != null).map(a => a.idJogador));
    this.linhaDecisao = this.calcularDecisao(d);
    this.retirar.clear();
    this.adicionar.clear();
    this.repor = false;
    // v7 (R192): os excluídos de cada físico (só com o backend v7, que os manda no detalhe)
    this.excluidos = new Map((d.treino.fisicos ?? []).filter(f => v7Fisico(f) && Array.isArray(f.excluidos))
      .map(f => [f.id, new Set(f.excluidos!)] as [number, Set<number>]));
  }

  // --- Apresentação -----------------------------------------------------------
  /** v5 (R123): evento do clube, sem equipa (grupo). */
  get evento(): boolean { return ehEvento(this.t); }
  get titulo(): string {
    const t = this.t;
    return (this.evento ? (t.nomeGrupo ?? '') : t.nomeEquipa) + (t.subGrupo ? ` (${t.subGrupo})` : '');
  }
  get quando(): string {
    const d = deYyyymmdd(this.t.data);
    return `${nomeDia(d)}, ${formataDiaMes(d)}, ${intervalo(this.t.horaInicio, this.t.horaFim)}`;
  }
  get tipo(): string { return textoTipo(this.t); }

  /** v3 (R66): "Aprovado por X, como treinador da equipa, em dd/mm/aaaa hh:mm"; null se o backend não enviar a decisão. */
  linhaDecisao: { rotulo: string; texto: string } | null = null;

  private calcularDecisao(d: TreinoDetalheData): { rotulo: string; texto: string } | null {
    if (!d?.decisao || !d.decididoPor) { return null; }
    const como = d.qualidadeDecisao ? `, como ${TEXTO_QUALIDADE[d.qualidadeDecisao]}` : '';
    const quando = formataTimestamp(d.dataDecisao, true);
    return {
      rotulo: d.decisao === 'APROVADO' ? 'Aprovado por' : 'Rejeitado por',
      texto: `${d.decididoPor}${como}${quando ? ' em ' + quando : ''}`
    };
  }
  /** v6 (R176): conta o início da sessão (o físico "antes", se existir). */
  get comecou(): boolean { return inicioPassou(this.t.data, this.t.inicioSessao ?? this.t.horaInicio); }
  /** v6: a sessão começa antes da pista (físico "antes"). */
  get inicioSessaoDiferente(): boolean { return !!this.t.inicioSessao && this.t.inicioSessao !== this.t.horaInicio; }
  horaFis(f: FisicoData): string { return intervaloFisico(f); }
  restoFis(f: FisicoData): string { return restoFisico(f, this.t.local); }

  // --- Indisponibilidades (D-1) ----------------------------------------------------------------------------
  // O indisponível continua convocado na BD (mantém a falta justificada), mas não se mostra nem conta na convocatória.
  idsIndisponiveis = new Set<number>();

  /** A convocatória sem os indisponíveis (com ou sem o backend que já os tira de numConvocados). */
  get convocatoriaVisivel(): TreinoConvocadoData[] {
    return (this.det?.convocatoria ?? []).filter(c => !this.idsIndisponiveis.has(c.idJogador));
  }
  get numConvocadosVisiveis(): number { return this.convocatoriaVisivel.filter(c => c.convocado).length; }
  get indisponiveis(): TreinoAusenciaData[] { return (this.det?.ausencias ?? []).filter(a => a.idIndisponibilidade != null); }
  get ausenciasManuais(): TreinoAusenciaData[] { return (this.det?.ausencias ?? []).filter(a => a.idIndisponibilidade == null); }

  /** "dd/mm a dd/mm" (ou só "dd/mm" num dia). */
  datasIndisponivel(a: TreinoAusenciaData): string {
    if (!a.indisponivelDe || !a.indisponivelAte) { return ''; }
    const dm = (n: number) => `${String(n % 100).padStart(2, '0')}/${String(Math.floor(n / 100) % 100).padStart(2, '0')}`;
    return a.indisponivelDe === a.indisponivelAte ? dm(a.indisponivelDe) : `${dm(a.indisponivelDe)} a ${dm(a.indisponivelAte)}`;
  }

  /** As respostas recontadas sem os indisponíveis, com as mesmas regras do servidor (caducada conta como sem resposta). */
  get respostasVisiveis(): ContagemRespostas | null {
    if (!this.det?.treino.respostas) { return null; }
    const r: ContagemRespostas = { vao: 0, naoVao: 0, semResposta: 0, semConta: 0 };
    for (const c of this.convocatoriaVisivel.filter(x => x.convocado)) {
      const e = estadoRespostaConvocado(c);
      if (e === null) { return this.det.treino.respostas; } // backend sem respostas por convocado: fica o do servidor
      if (e === 'VOU') { r.vao++; } else if (e === 'NAO_VOU') { r.naoVao++; } else { r.semResposta++; }
      if (e === 'SEM_CONTA') { r.semConta++; }
    }
    return r;
  }

  estadoConvocado(c: TreinoConvocadoData): string {
    if (this.repor) { return 'Por omissão (a repor)'; }
    if (c.convocado && this.retirar.has(c.idJogador)) { return 'A retirar'; }
    if (!c.convocado && this.adicionar.has(c.idJogador)) { return 'A acrescentar'; }
    if (c.novoNaEquipa && !c.convocado) { return 'Novo na equipa, não convocado'; }
    if (!c.convocado) { return 'Retirado'; }
    return c.avisou ? 'Convocado, avisou que não vem' : 'Convocado';
  }

  get novosAcrescentar(): { id: number; nome: string }[] {
    const existentes = new Set(this.det?.convocatoria.map(c => c.idJogador));
    return [...this.adicionar].filter(([id]) => !existentes.has(id)).map(([id, nome]) => ({ id, nome }));
  }
  // A lista é recriada em cada ciclo: sem trackBy, as fotos voltavam a ser criadas
  trackNovo(_: number, n: { id: number }): number { return n.id; }

  get temAjustes(): boolean { return this.repor || this.retirar.size > 0 || this.adicionar.size > 0 || this.mudouFisicos; }

  /** v2 (R62): só equipa e local; os de balneário (o backend v1 também os punha em `avisos`) têm linha própria. */
  get sobreposicoes(): string[] {
    const bal = this.t.avisosBalnearios ?? [];
    return (this.t.avisos ?? []).filter(a => !bal.includes(a));
  }

  // Ações conforme o estado e o que o backend permite (pode*)
  get podeAprovar(): boolean { return !!this.det?.podeAprovar && this.t.estado === 'PENDENTE' && !this.comecou; }
  get podeAjustar(): boolean { return !!this.det?.podeAjustar && !this.evento; }
  get podeSubmeter(): boolean { return this.isAdmin && this.t.estado === 'REJEITADO'; }
  get podeEditar(): boolean { return !!this.det?.podeEditar && !['CANCELADO', 'REALIZADO'].includes(this.t.estado); }
  get podeCancelar(): boolean { return this.isAdmin && !['CANCELADO', 'REALIZADO'].includes(this.t.estado); }
  get podeEliminar(): boolean { return this.isAdmin && this.t.estado === 'RASCUNHO'; }
  /** v4 [O] (Q50, FR-v4-10): reativar um treino cancelado, antes da hora de início. O backend valida o resto. */
  get podeReativar(): boolean { return this.isAdmin && this.t.estado === 'CANCELADO' && !this.comecou; }
  /** treinador-ve-rascunho (T13): o servidor diz se o treinador pode gravar os físicos (ausente no backend antigo = não). */
  get podeAlterarFisicos(): boolean { return !!this.det?.podeAlterarFisicos && !this.isAdmin; }
  get podeMarcar(): boolean { return !!this.det?.podeMarcarPresenca && !this.evento && this.t.estado === 'APROVADO' && !this.t.idPresenca; }

  // --- Convocatória ------------------------------------------------------------
  alternar(c: TreinoConvocadoData): void {
    this.repor = false;
    if (c.convocado) {
      this.retirar.has(c.idJogador) ? this.retirar.delete(c.idJogador) : this.retirar.add(c.idJogador);
    } else {
      this.adicionar.has(c.idJogador) ? this.adicionar.delete(c.idJogador) : this.adicionar.set(c.idJogador, c.nome);
    }
    // v7 (R189): quem sai da convocatória sai dos físicos; se voltar, volta a fazê-los
    if (!this.ficaConvocado(c.idJogador)) { this.excluidos.forEach(s => s.delete(c.idJogador)); }
  }

  textoAlternar(c: TreinoConvocadoData): string {
    if (c.convocado) { return this.retirar.has(c.idJogador) ? 'Manter' : 'Retirar'; }
    return this.adicionar.has(c.idJogador) ? 'Não acrescentar' : 'Convocar';
  }

  /**
   * v5 (R147, R148; W10): "Acrescentar jogadores" abre o mesmo seletor da convocatória do jogo (pesquisa, filtro por
   * escalão, escolha múltipla), sem os já convocados nem os já escolhidos. Os escolhidos ficam por gravar.
   */
  abrirSeletorJogadores(): void {
    const ref = this.modalService.open(JogadorSeleccaoComponent, { size: 'lg', modalDialogClass: 'modal-fullscreen-md-down' });
    const convocados = (this.det?.convocatoria ?? []).filter(c => c.convocado).map(c => c.idJogador);
    Object.assign(ref.componentInstance, {
      idEscalao: this.t.idEquipa, origem_gestao_equipa: false, excluirIds: [...convocados, ...this.adicionar.keys()],
      mensagemSemSelecao: 'inline'
    });
    ref.result.then((r: { action?: string; data?: { id_jogador: number; nome_jogador: string; gr?: boolean }[] }) => {
      if (r?.action !== 'presenca_multiple' || !r.data) { return; }
      this.repor = false;
      r.data.forEach(j => { this.adicionar.set(j.id_jogador, j.nome_jogador); if (j.gr) { this.adicionarGR.add(j.id_jogador); } });
    }, () => { });
  }

  retirarAcrescentado(id: number): void { this.adicionar.delete(id); this.excluidos.forEach(s => s.delete(id)); }

  /** treinador-ve-rascunho (R13): só o ADMIN recebe ajustadoPor; vazio nos outros casos. */
  private get detalhesAjustes(): string[] | undefined { const a = textoAjustadoPor(this.t); return a ? [a] : undefined; }

  async marcarRepor(): Promise<void> {
    if (!(await this.confirmacao.confirmar({
      titulo: 'Repor a convocatória por omissão?',
      texto: 'Todos os jogadores ativos da equipa ficam convocados e saem os acrescentados.',
      detalhes: this.detalhesAjustes,
      botaoConfirmar: 'Repor convocatória'
    }))) { return; }
    this.retirar.clear();
    this.adicionar.clear();
    this.repor = true;
    this.excluidos.forEach(s => s.clear()); // "Repor" volta a pôr todos nos físicos (X2 b)
  }

  descartarAjustes(): void { this.aplicar(this.det!); }

  // --- v7 (R188–R192): participantes de cada físico ligado ----------------------------------------
  /** Físico → quem não o faz (por gravar). Vazio = todos fazem. Só com o backend v7 (excluidos no detalhe). */
  excluidos = new Map<number, Set<number>>();

  /** Os físicos cujos participantes se mostram e escolhem aqui. */
  get fisicosV7(): FisicoData[] { return (this.det?.treino.fisicos ?? []).filter(f => this.excluidos.has(f.id)); }

  /** Os convocados depois dos ajustes por gravar (os que entram nos físicos). */
  get convocadosEfetivos(): { id: number; nome: string }[] {
    if (!this.det) { return []; }
    // "Repor": todos os da equipa (sem equipa de origem), sem os acrescentados de outras equipas
    if (this.repor) { return this.det.convocatoria.filter(c => !c.equipaOrigem).map(c => ({ id: c.idJogador, nome: c.nome })); }
    return [
      ...this.det.convocatoria.filter(c => (c.convocado && !this.retirar.has(c.idJogador)) || (!c.convocado && this.adicionar.has(c.idJogador)))
        .map(c => ({ id: c.idJogador, nome: c.nome })),
      ...this.novosAcrescentar
    ];
  }

  ficaConvocado(id: number): boolean { return this.convocadosEfetivos.some(c => c.id === id); }
  faz(f: FisicoData, id: number): boolean { return !this.excluidos.get(f.id)?.has(id); }

  alternarFisico(f: FisicoData, id: number): void {
    const s = this.excluidos.get(f.id);
    if (!s || !f.podeAjustar) { return; }
    if (s.has(id)) { s.delete(id); } else { s.add(id); }
  }

  todosFisico(f: FisicoData, todos: boolean): void {
    const s = this.excluidos.get(f.id);
    if (!s || !f.podeAjustar) { return; }
    s.clear();
    if (!todos) { this.convocadosEfetivos.forEach(c => s.add(c.id)); }
  }

  /** "8 de 14", com os ajustes por gravar. */
  contagemLocal(f: FisicoData): string {
    const conv = this.convocadosEfetivos.filter(c => !this.idsIndisponiveis.has(c.id)); // os indisponíveis não contam
    return `${conv.filter(c => this.faz(f, c.id)).length} de ${conv.length}`;
  }
  ninguemLocal(f: FisicoData): boolean {
    const conv = this.convocadosEfetivos.filter(c => !this.idsIndisponiveis.has(c.id));
    return conv.length > 0 && conv.every(c => !this.faz(f, c.id));
  }

  /** R193: "não faz o físico" junto ao nome de quem não faz nenhum. */
  naoFazFisico(id: number): boolean { return this.fisicosV7.length > 0 && this.fisicosV7.every(f => !this.faz(f, id)); }

  rotuloFisico(f: FisicoData): string { return `Físico ${f.horaInicio}`; }

  mudouFisico(f: FisicoData): boolean {
    const antes = new Set(f.excluidos ?? []);
    const agora = this.excluidos.get(f.id) ?? new Set<number>();
    return antes.size !== agora.size || [...agora].some(id => !antes.has(id));
  }
  get mudouFisicos(): boolean { return this.fisicosV7.some(f => this.mudouFisico(f)); }

  /** X4: depois do início da sessão, só os físicos ainda por começar aceitam mudanças. */
  get podeAjustarFisicos(): boolean { return this.fisicosV7.some(f => !!f.podeAjustar); }

  private pedidoConvocatoria(): Observable<TreinoDetalheData> {
    // v7 (X3): os excluídos de cada físico, só dos convocados que ficam (o servidor interseta também)
    const ficam = new Set(this.convocadosEfetivos.map(c => c.id));
    const mudados = this.fisicosV7.filter(fi => fi.podeAjustar && this.mudouFisico(fi));
    const fisicos = mudados.length ? mudados.map(fi => ({ idFisico: fi.id, excluidos: [...this.excluidos.get(fi.id)!].filter(id => ficam.has(id)) })) : undefined;
    return this.microCicloService.ajustarConvocatoria(this.idTreino, [...this.adicionar.keys()], [...this.retirar], this.repor, fisicos);
  }

  gravarConvocatoria(): void {
    this.executar(this.pedidoConvocatoria(), 'Convocatória gravada.', (d) => this.aplicar(d));
  }

  // --- Estado ------------------------------------------------------------------
  async aprovar(): Promise<void> {
    // v3 (R69): ADMIN sem a equipa confirma que aprova como administrador
    const aviso = avisoComoAdministrador(this.t, 'aprovar');
    const acao = this.temAjustes ? 'Ajustar e aprovar' : 'Aprovar';
    if (aviso && !(await this.confirmacao.confirmar({
      titulo: `${acao} o treino?`, texto: `${this.titulo}, ${this.quando}.`, detalhes: [aviso], botaoConfirmar: `${acao} treino`
    }))) { return; }
    const versao = this.t.versao;
    // "Ajustar e aprovar": a convocatória não muda a versão, por isso os dois pedidos usam a mesma (D12)
    const pedido = this.temAjustes
      ? this.pedidoConvocatoria().pipe(switchMap(() => this.microCicloService.mudarEstadoTreino(this.idTreino, 'APROVAR', versao)))
      : this.microCicloService.mudarEstadoTreino(this.idTreino, 'APROVAR', versao);
    this.executar(pedido, 'Treino aprovado.', () => this.carregar());
  }

  async reativar(): Promise<void> {
    if (!(await this.confirmacao.confirmar({
      titulo: 'Reativar o treino?', texto: `${this.titulo}, ${this.quando}. Volta a Pendente e o treinador tem de o aprovar.`,
      botaoConfirmar: 'Reativar treino'
    }))) { return; }
    this.executar(this.microCicloService.mudarEstadoTreino(this.idTreino, 'REATIVAR', this.t.versao),
      'Treino reativado: aguarda aprovação.', () => this.carregar());
  }

  submeter(): void {
    this.executar(this.microCicloService.mudarEstadoTreino(this.idTreino, 'SUBMETER', this.t.versao),
      'Treino submetido de novo para aprovação.', () => this.carregar());
  }

  abrirMotivo(acao: 'REJEITAR' | 'CANCELAR'): void {
    this.pedirMotivo = acao;
    this.motivo = '';
  }

  async confirmarMotivo(): Promise<void> {
    const motivo = this.motivo.trim();
    if (!this.pedirMotivo || !motivo) { return; }
    const acao: AcaoEstadoTreino = this.pedirMotivo;
    const aviso = acao === 'REJEITAR' ? avisoComoAdministrador(this.t, 'rejeitar') : '';
    if (aviso && !(await this.confirmacao.confirmar({
      titulo: 'Rejeitar o treino?', texto: `${this.titulo}, ${this.quando}.`, detalhes: [aviso], botaoConfirmar: 'Rejeitar treino', perigo: true
    }))) { return; }
    this.executar(this.microCicloService.mudarEstadoTreino(this.idTreino, acao, this.t.versao, motivo),
      acao === 'REJEITAR' ? 'Treino rejeitado.' : 'Treino cancelado.', () => { this.pedirMotivo = null; this.carregar(); });
  }

  async eliminar(): Promise<void> {
    if (!(await this.confirmacao.confirmar({
      titulo: 'Apagar o treino?', texto: `${this.titulo}, ${this.quando}.`, detalhes: this.detalhesAjustes, botaoConfirmar: 'Apagar treino', perigo: true
    }))) { return; }
    this.aGravar = true;
    this.microCicloService.eliminarTreino(this.idTreino).subscribe({
      next: () => {
        this.aGravar = false;
        this.toastr.success('Treino apagado.');
        this.modal.close({ acao: 'recarregar' } as ResultadoDetalhe);
      },
      error: (err) => this.falhou(err, 'Não foi possível apagar o treino.')
    });
  }

  /** treinador-ve-rascunho (T1): o editor só com os físicos, por cima do detalhe; fecha com o detalhe gravado. */
  abrirFisicos(): void {
    if (this.temAjustes) { return; }
    const ref = this.modalService.open(TreinoEditorComponent, {
      size: 'lg', modalDialogClass: 'modal-fullscreen-md-down', ariaLabelledBy: 'treino-editor-titulo'
    });
    Object.assign(ref.componentInstance, {
      treino: this.t, soFisicos: true, backendV6: true, locais: [],
      segunda: paraYyyymmdd(segundaDe(deYyyymmdd(this.t.data)))
    });
    ref.result.then((d: TreinoDetalheData) => {
      if (!d?.treino) { return; }
      this.alterou = true;
      this.toastr.success('Treino físico gravado.');
      this.aplicar(d);
    }, () => { });
  }

  private executar<T>(pedido: Observable<T>, ok: string, depois: (r: T) => void): void {
    this.aGravar = true;
    this.erro = '';
    this.conflito = false;
    pedido.subscribe({
      next: (r) => { this.aGravar = false; this.alterou = true; this.toastr.success(ok); depois(r); },
      error: (err) => this.falhou(err, 'Não foi possível gravar.')
    });
  }

  private falhou(err: any, omissao: string): void {
    console.error('TreinoDetalhe | erro', err);
    this.aGravar = false;
    // 409 de versão (CA24): alguém mudou o treino entretanto
    this.conflito = err?.status === 409 && /alterado entretanto/i.test(err?.error?.message ?? '');
    this.erro = this.conflito ? 'O treino foi alterado entretanto. Recarregue.' : mensagemErroGravar(err, omissao);
  }

  // --- Saída --------------------------------------------------------------------
  editar(): void { this.modal.close({ acao: 'editar', treino: this.t } as ResultadoDetalhe); }
  copiar(): void { this.modal.close({ acao: 'copiar', treino: this.t } as ResultadoDetalhe); }
  marcarPresenca(): void {
    this.modal.close({ acao: 'navegar', url: ['/mpresenca'], queryParams: { treino: this.idTreino } } as ResultadoDetalhe);
  }
  verPresenca(): void { this.modal.close({ acao: 'navegar', url: ['/presenca', this.t.idPresenca] } as ResultadoDetalhe); }
  fechar(): void { this.alterou ? this.modal.close({ acao: 'recarregar' } as ResultadoDetalhe) : this.modal.dismiss(); }
}
