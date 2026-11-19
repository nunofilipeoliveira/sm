import { Component, NgZone, OnDestroy, OnInit, TemplateRef, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { NgbModal, NgbModalRef } from '@ng-bootstrap/ng-bootstrap';
import { ToastrService } from 'ngx-toastr';
import { Subscription } from 'rxjs';
import { MicroCicloService } from '../../services/micro-ciclo.service';
import { EquipaService } from '../../services/equipa.service';
import { LoginServiceService } from '../../services/login-service.service';
import { ConfirmacaoService } from '../../services/confirmacao.service';
import {
  EstadoTreino, ForaDoPlanoData, GrupoEventoData, JogoSemanaData, SUGESTOES_CORES, SemanaMicroCicloData, TEXTO_ESTADO,
  TEXTO_ESTADO_MC, TipoTreino, TreinoData, ChaveOrdem, avisoComoAdministrador, chaveFora, chaveJogo, chaveTreino,
  comparaItens, corDaEquipa, ehEvento, equipaJogo, parecidaCom, simboloClube, textoCasaFora, textoTipo, contrasteDe, tomEscuro
} from './microCicloData';
import {
  abrevDia, deYyyymmdd, formataDiaMes, formataSemana, hoje, intervalo, nomeDia, paraYyyymmdd, segundaDe, somaDias
} from './micro-ciclo-datas';
import { TreinoCartaoComponent } from './treino-cartao/treino-cartao.component';
import { JogoCartaoComponent } from './jogo-cartao/jogo-cartao.component';
import { CopiarTreinoComponent } from './copiar-treino/copiar-treino.component';
import { MicroCicloAtletaComponent } from './micro-ciclo-atleta/micro-ciclo-atleta.component';
import { DiaPdf, JogoPdf, MicroCicloPdfService, TreinoPdf } from '../../services/micro-ciclo-pdf.service';
import { CalendarioSemanaComponent, MudancaTreino, NovoIntervalo } from './calendario-semana/calendario-semana.component';
import { EquipaOpcao, TreinoEditorComponent } from './treino-editor/treino-editor.component';
import { ResultadoDetalhe, TreinoDetalheComponent } from './treino-detalhe/treino-detalhe.component';
import { mensagemErroGravar, mensagemErroLista } from '../administracao/convite-link';

type Vista = 'meus' | 'grelha' | 'calendario';

/** Vista escolhida, lembrada enquanto a aplicação estiver aberta. */
let vistaDaSessao: Vista | null = null;

interface Dia {
  data: number;
  date: Date;
  abrev: string;
  nome: string;
  diaMes: string;
  hoje: boolean;
  passado: boolean;
  treinos: TreinoData[];
  fora: ForaDoPlanoData[];
  /** v4: jogos do dia (só o filtro de equipa se aplica). */
  jogos: JogoSemanaData[];
  /** Treinos, eventos, "fora do plano" e jogos juntos, pela ordem de comparaItens (R105). */
  itens: ItemDia[];
}

interface ItemDia { chave: string; ordem: ChaveOrdem; treino?: TreinoData; fora?: ForaDoPlanoData; jogo?: JogoSemanaData; }

interface Lote { ambito: string; texto: string; itens: TreinoData[]; fora: string[]; }

// Página do Micro Ciclo. Staff: "Os meus treinos" (as suas equipas), grelha semanal (≥ 768px) ou vista por dia
// (< 768px) e calendário (≥ 992px; só o ADMIN o edita). ATLETA (v5, W13): só o componente micro-ciclo-atleta.
// A semana e o treino aberto ficam no URL (?semana=yyyymmdd&treino=id&vista=…&estado=…).
@Component({
  selector: 'app-micro-ciclo',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, TreinoCartaoComponent, CalendarioSemanaComponent, JogoCartaoComponent,
    MicroCicloAtletaComponent],
  templateUrl: './micro-ciclo.component.html',
  styleUrls: ['./micro-ciclo.component.scss']
})
export class MicroCicloComponent implements OnInit, OnDestroy {
  @ViewChild('tplCancelar') tplCancelar!: TemplateRef<any>;
  private readonly nomeUtilizador: string;

  semana: SemanaMicroCicloData | null = null;
  segunda: Date = segundaDe(hoje());
  dias: Dia[] = [];
  loading = true;
  erroCarregar = '';
  avisos: string[] = [];
  aGravar = false;

  equipas: EquipaOpcao[] = [];
  filtroEquipa: string = 'todas'; // 'todas' | 'minhas' | id
  filtroEstado: '' | EstadoTreino = '';
  filtroTipo: '' | TipoTreino = '';

  estreito = false;            // < 768px
  largo = false;               // ≥ 992px: o calendário com horas só existe aqui
  vista: Vista = 'grelha';
  private coresGuardadas: Record<number, string | null> = {};
  /** Equipas do painel "Cores das equipas": coresEquipas (todas as da época) ou, no backend antigo, a lista de equipas. */
  equipasPainel: EquipaOpcao[] = [];
  vistaSemana = false;
  diaEscolhido = 0;

  copiarDeIso = '';
  motivoCancelar = '';

  readonly isAdmin: boolean;
  readonly isTreinador: boolean;
  readonly isAtleta: boolean;
  readonly minhasEquipas: number[];
  readonly destaqueMinhas: Set<number>;
  readonly textoEstado = TEXTO_ESTADO;
  readonly textoEstadoMc = TEXTO_ESTADO_MC;
  readonly estados: EstadoTreino[] = ['RASCUNHO', 'PENDENTE', 'APROVADO', 'REJEITADO', 'CANCELADO', 'REALIZADO'];
  readonly sugestoes = SUGESTOES_CORES;
  readonly contrasteDe = contrasteDe;
  readonly tomEscuro = tomEscuro;

  private sub?: Subscription;
  private detalheRef: NgbModalRef | null = null;
  private idTreinoAberto = 0;
  private mq?: MediaQueryList;
  private readonly onMq = (e: MediaQueryListEvent) => this.zone.run(() => this.estreito = e.matches);
  private mqLargo?: MediaQueryList;
  private readonly onMqLargo = (e: MediaQueryListEvent) => this.zone.run(() => this.largo = e.matches);

  constructor(private route: ActivatedRoute, private router: Router, private modalService: NgbModal,
    private microCicloService: MicroCicloService, private equipaService: EquipaService,
    loginService: LoginServiceService, private zone: NgZone, private pdfService: MicroCicloPdfService,
    private confirmacao: ConfirmacaoService, private toastr: ToastrService) {
    const login = loginService.getLoginData();
    this.nomeUtilizador = login?.nome || login?.user || '';
    const perfil = (login?.perfil || 'UTILIZADOR').toUpperCase();
    this.isAdmin = perfil === 'ADMIN';
    this.isTreinador = perfil === 'TREINADOR';
    this.isAtleta = perfil === 'ATLETA';
    this.minhasEquipas = (login?.escalaoEpoca ?? []).map(e => Number(e.id_escalao_epoca));
    this.destaqueMinhas = new Set(this.minhasEquipas);
    if (this.isTreinador && this.minhasEquipas.length > 0) { this.filtroEquipa = 'minhas'; } // R22; o ADMIN começa em "Todas" (Q45)
    // W14: "Os meus treinos" é a vista inicial do TREINADOR e do ADMIN com equipas
    this.vista = vistaDaSessao ?? (this.minhasEquipas.length > 0 && (this.isTreinador || this.isAdmin) ? 'meus' : 'grelha');
  }

  ngOnInit(): void {
    if (this.isAtleta) { this.loading = false; return; } // W13: o atleta só vê o micro-ciclo-atleta
    this.mq = window.matchMedia('(max-width: 767.98px)');
    this.estreito = this.mq.matches;
    this.mq.addEventListener('change', this.onMq);
    this.mqLargo = window.matchMedia('(min-width: 992px)');
    this.largo = this.mqLargo.matches;
    this.mqLargo.addEventListener('change', this.onMqLargo);

    this.equipaService.getEquipasPorEpoca().subscribe({
      next: (lista: EquipaOpcao[]) => { this.equipas = lista ?? []; this.aplicarCores(); },
      error: (err) => console.error('MicroCiclo | equipas | erro', err)
    });

    this.sub = this.route.queryParamMap.subscribe(params => {
      // ?vista=meus&estado=PENDENTE (lembrete do dashboard, R145)
      const v = params.get('vista');
      if (v === 'meus' || v === 'grelha' || v === 'calendario') { this.vista = v; }
      const est = params.get('estado') as EstadoTreino | null;
      if (est && this.estados.includes(est)) { this.filtroEstado = est; }
      const n = Number(params.get('semana'));
      const segunda = /^\d{8}$/.test(String(n)) ? segundaDe(deYyyymmdd(n)) : segundaDe(hoje());
      if (paraYyyymmdd(segunda) !== paraYyyymmdd(this.segunda) || !this.semana) {
        this.segunda = segunda;
        this.carregar();
      } else if (this.semana) {
        this.montarDias();
      }
      this.sincronizarDetalhe(Number(params.get('treino')) || 0);
    });
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
    this.mq?.removeEventListener('change', this.onMq);
    this.mqLargo?.removeEventListener('change', this.onMqLargo);
    this.detalheRef?.dismiss();
  }

  // --- Carregar ---------------------------------------------------------------
  carregar(): void {
    this.loading = true;
    this.erroCarregar = '';
    const pedida = paraYyyymmdd(this.segunda);
    this.microCicloService.getMicroCiclo(pedida).subscribe({
      next: (s) => {
        if (pedida !== paraYyyymmdd(this.segunda)) { return; } // resposta de uma semana anterior
        this.aplicarSemana(s);
        this.loading = false;
      },
      error: (err) => {
        console.error('MicroCiclo | carregar | erro', err);
        this.loading = false;
        this.semana = null;
        this.dias = [];
        this.erroCarregar = mensagemErroLista(err, 'Não tem acesso ao Micro Ciclo deste clube.',
          'Não foi possível carregar o Micro Ciclo.');
      }
    });
  }

  private aplicarSemana(s: SemanaMicroCicloData): void {
    this.semana = s;
    this.aplicarCores();
    this.montarDias();
  }

  montarDias(): void {
    const h = paraYyyymmdd(hoje());
    const treinos = (this.semana?.treinos ?? []).filter(t => this.passaFiltro(t));
    const fora = (this.semana?.foraDoPlano ?? []).filter(f => this.passaEquipa(f.idEquipa) && !this.filtroEstado && !this.filtroTipo);
    // v4 (R95): os jogos só seguem o filtro de equipa; os de estado e tipo são de treinos
    const jogos = (this.semana?.jogos ?? []).filter(j => this.passaEquipa(j.idEquipa));
    this.dias = [0, 1, 2, 3, 4, 5, 6].map(i => {
      const date = somaDias(this.segunda, i);
      const data = paraYyyymmdd(date);
      const dTreinos = treinos.filter(t => t.data === data).sort((a, b) => comparaItens(chaveTreino(a), chaveTreino(b)));
      const dFora = fora.filter(f => f.data === data);
      const dJogos = jogos.filter(j => j.data === data);
      // v5 (R105): uma só ordem para todas as vistas e para o PDF
      const itens: ItemDia[] = [
        ...dTreinos.map(t => ({ chave: 't' + t.id, ordem: chaveTreino(t), treino: t })),
        ...dFora.map(f => ({ chave: 'p' + f.idPresenca, ordem: chaveFora(f), fora: f })),
        ...dJogos.map(j => ({ chave: 'j' + j.id, ordem: chaveJogo(j), jogo: j }))
      ].sort((a, b) => comparaItens(a.ordem, b.ordem));
      return {
        data, date, abrev: abrevDia(date), nome: nomeDia(date), diaMes: formataDiaMes(date),
        hoje: data === h, passado: data < h, treinos: dTreinos, fora: dFora, jogos: dJogos, itens
      };
    });
    if (!this.dias[this.diaEscolhido] || this.diaEscolhido === 0) {
      const iHoje = this.dias.findIndex(d => d.hoje);
      this.diaEscolhido = iHoje >= 0 ? iHoje : 0;
    }
    // Listas derivadas calculadas aqui (e não em getters) para o *ngFor não receber arrays novos a cada verificação
    this.diasMeus = this.calcDiasMeus();
    this.contadores = this.calcContadores();
    this.rejeitados = this.calcRejeitados();
    this.lotes = this.calcLotes();
  }

  diasMeus: { dia: Dia; itens: ItemDia[] }[] = [];
  contadores: { estado: EstadoTreino; n: number; texto: string }[] = [];
  rejeitados: TreinoData[] = [];
  lotes: Lote[] = [];

  private passaEquipa(idEquipa: number): boolean {
    if (this.filtroEquipa === 'todas') { return true; }
    if (this.filtroEquipa === 'minhas') { return this.minhasEquipas.includes(idEquipa); }
    return Number(this.filtroEquipa) === idEquipa;
  }

  private passaFiltro(t: TreinoData): boolean {
    return this.passaEquipa(t.idEquipa) && (!this.filtroEstado || t.estado === this.filtroEstado)
      && (!this.filtroTipo || t.tipo === this.filtroTipo);
  }

  // --- "Os meus treinos" (W14): só as equipas do utilizador, por dia ------------------------------------
  private calcDiasMeus(): { dia: Dia; itens: ItemDia[] }[] {
    return this.dias.map(d => ({
      dia: d,
      itens: d.itens.filter(it => (it.treino && this.minhasEquipas.includes(it.treino.idEquipa))
        || (it.jogo && this.minhasEquipas.includes(it.jogo.idEquipa)))
    }));
  }

  get vistaEfetiva(): Vista {
    if (this.vista === 'meus' && this.minhasEquipas.length > 0) { return 'meus'; }
    if (this.vista === 'calendario' && this.largo) { return 'calendario'; }
    return 'grelha';
  }

  mudarVista(v: Vista): void {
    this.vista = v;
    vistaDaSessao = v;
  }

  // --- Cabeçalho -----------------------------------------------------------------
  get tituloSemana(): string { return formataSemana(this.segunda); }
  get estaSemana(): boolean { return paraYyyymmdd(this.segunda) === paraYyyymmdd(segundaDe(hoje())); }
  get mc() { return this.semana?.microCiclo ?? null; }
  get todosTreinos(): TreinoData[] { return this.semana?.treinos ?? []; }

  /** "12 aprovados, 3 pendentes, 1 rejeitado" (R6), sobre todos os treinos da semana. */
  private calcContadores(): { estado: EstadoTreino; n: number; texto: string }[] {
    const plural: Record<EstadoTreino, [string, string]> = {
      RASCUNHO: ['rascunho', 'rascunhos'], PENDENTE: ['pendente', 'pendentes'], APROVADO: ['aprovado', 'aprovados'],
      REJEITADO: ['rejeitado', 'rejeitados'], CANCELADO: ['cancelado', 'cancelados'], REALIZADO: ['realizado', 'realizados']
    };
    return this.estados
      .map(e => ({ estado: e, n: this.todosTreinos.filter(t => t.estado === e).length }))
      .filter(c => c.n > 0)
      .map(c => ({ ...c, texto: `${c.n} ${plural[c.estado][c.n === 1 ? 0 : 1]}` }));
  }

  private aprovavel(t: TreinoData): boolean { return t.estado === 'PENDENTE' && t.podeAprovar && !t.naoAprovadoATempo; }
  private get pendentesAprovaveis(): TreinoData[] { return this.todosTreinos.filter(t => this.aprovavel(t)); }

  /** Destaque do TREINADOR e do UTILIZADOR (igual a antes). */
  get paraAprovar(): number { return this.pendentesAprovaveis.length; }

  /** v3 (Q46): destaque do ADMIN com dois números, das suas equipas e do clube. */
  get pendentesMinhas(): number { return this.pendentesAprovaveis.filter(t => this.minhasEquipas.includes(t.idEquipa)).length; }
  get pendentesClube(): number { return this.pendentesAprovaveis.length; }

  verPendentes(ambito: 'minhas' | 'todas'): void {
    this.filtroEquipa = ambito;
    this.filtroEstado = 'PENDENTE';
    if (this.vista === 'meus' && ambito === 'todas') { this.mudarVista('grelha'); }
    this.montarDias();
  }

  private calcRejeitados(): TreinoData[] { return this.todosTreinos.filter(t => t.estado === 'REJEITADO'); }

  get equipasSemTreinador(): string[] {
    return (this.semana?.equipasSemTreinador ?? []).map(id =>
      this.equipas.find(e => e.id === id)?.escalao ?? this.todosTreinos.find(t => t.idEquipa === id)?.nomeEquipa ?? `Equipa ${id}`);
  }

  get podeEditarSemana(): boolean {
    return this.isAdmin && !!this.mc && this.mc.estado !== 'CANCELADO' && !this.semana?.somenteLeitura;
  }

  get haTreinosVisiveis(): boolean { return this.dias.some(d => d.itens.length > 0); }

  trackItem(_: number, i: ItemDia): string { return i.chave; }

  // --- Navegação -----------------------------------------------------------------
  irPara(segunda: Date): void {
    this.router.navigate([], { relativeTo: this.route, queryParams: { semana: paraYyyymmdd(segunda), treino: null }, queryParamsHandling: 'merge' });
  }
  anterior(): void { this.irPara(somaDias(this.segunda, -7)); }
  seguinte(): void { this.irPara(somaDias(this.segunda, 7)); }
  irHoje(): void { this.irPara(segundaDe(hoje())); }
  irData(iso: string): void {
    const n = Number((iso ?? '').replace(/-/g, ''));
    if (/^\d{8}$/.test(String(n))) { this.irPara(segundaDe(deYyyymmdd(n))); }
  }
  get segundaIso(): string { return this.iso(paraYyyymmdd(this.segunda)); }
  private iso(n: number): string {
    return `${Math.floor(n / 10000)}-${String(Math.floor(n / 100) % 100).padStart(2, '0')}-${String(n % 100).padStart(2, '0')}`;
  }

  escolherDia(i: number): void { this.diaEscolhido = i; }
  teclaDias(ev: KeyboardEvent): void {
    const passo = ev.key === 'ArrowRight' ? 1 : ev.key === 'ArrowLeft' ? -1 : 0;
    if (!passo) { return; }
    ev.preventDefault();
    this.diaEscolhido = (this.diaEscolhido + passo + 7) % 7;
    (document.getElementById('mc-tab-' + this.diaEscolhido) as HTMLElement | null)?.focus();
  }

  // --- Ações do ADMIN sobre o micro ciclo ------------------------------------------
  criar(copiar: boolean): void {
    let copiarDe: number | null = null;
    if (copiar) {
      const n = Number(this.copiarDeIso.replace(/-/g, ''));
      copiarDe = paraYyyymmdd(this.copiarDeIso ? segundaDe(deYyyymmdd(n)) : somaDias(this.segunda, -7));
    }
    this.executar(this.microCicloService.createMicroCiclo(paraYyyymmdd(this.segunda), copiarDe),
      'Micro ciclo criado em rascunho.', 'Não foi possível criar o micro ciclo.');
  }

  async publicar(): Promise<void> {
    const rascunhos = this.todosTreinos.filter(t => t.estado === 'RASCUNHO');
    const jaAprovados = rascunhos.filter(t => ehEvento(t) && t.aprovarAoPublicar).length;
    const n = rascunhos.length - jaAprovados;
    const detalhes = [`${n} ${n === 1 ? 'treino passa' : 'treinos passam'} a Pendente e os treinadores podem aprová-los.`];
    if (jaAprovados > 0) { detalhes.push(`${jaAprovados} ${jaAprovados === 1 ? 'evento fica' : 'eventos ficam'} logo aprovado${jaAprovados === 1 ? '' : 's'}.`); }
    if (!(await this.confirmacao.confirmar({
      titulo: 'Publicar o micro ciclo?', texto: `Semana de ${this.tituloSemana}.`, detalhes, botaoConfirmar: 'Publicar micro ciclo'
    }))) { return; }
    this.executar(this.microCicloService.publicarMicroCiclo(this.mc!.id), 'Micro ciclo publicado.',
      'Não foi possível publicar o micro ciclo.');
  }

  abrirCancelar(): void {
    this.motivoCancelar = '';
    this.modalService.open(this.tplCancelar, { ariaLabelledBy: 'mc-cancelar-titulo', modalDialogClass: 'modal-fullscreen-sm-down' }).result.then(
      () => this.executar(this.microCicloService.cancelarMicroCiclo(this.mc!.id, this.motivoCancelar.trim()),
        'Micro ciclo cancelado.', 'Não foi possível cancelar o micro ciclo.'),
      () => { });
  }

  async eliminar(): Promise<void> {
    if (!(await this.confirmacao.confirmar({
      titulo: 'Apagar o rascunho?', texto: `O micro ciclo de ${this.tituloSemana} e todos os seus treinos são apagados.`,
      botaoConfirmar: 'Apagar rascunho', perigo: true
    }))) { return; }
    this.aGravar = true;
    this.microCicloService.eliminarMicroCiclo(this.mc!.id).subscribe({
      next: () => { this.aGravar = false; this.toastr.success('Rascunho apagado.'); this.carregar(); },
      error: (err) => { this.aGravar = false; this.toastr.error(mensagemErroGravar(err, 'Não foi possível apagar o rascunho.')); }
    });
  }

  private executar(pedido: ReturnType<MicroCicloService['createMicroCiclo']>, ok: string, falha: string): void {
    this.aGravar = true;
    this.avisos = [];
    pedido.subscribe({
      next: (s) => {
        this.aGravar = false;
        this.aplicarSemana(s);
        this.toastr.success(ok);
        this.avisos = s?.avisos ?? [];
      },
      error: (err) => { this.aGravar = false; this.toastr.error(mensagemErroGravar(err, falha)); }
    });
  }

  // --- Aprovar em lote (v5, R118–R121; W5) --------------------------------------------------------
  /** Lotes disponíveis para o perfil: semana (ADMIN), equipa do filtro (ADMIN) e "os meus" (quem tem equipas). */
  private calcLotes(): Lote[] {
    if (this.mc?.estado !== 'PUBLICADO' || this.semana?.somenteLeitura || !(this.isAdmin || this.isTreinador)) { return []; }
    const lotes: Lote[] = [];
    const monta = (ambito: string, texto: string, noAmbito: (t: TreinoData) => boolean): Lote => {
      const todos = this.todosTreinos.filter(noAmbito);
      const fora: string[] = [];
      const comecaram = todos.filter(t => t.estado === 'PENDENTE' && t.naoAprovadoATempo).length;
      const semPermissao = todos.filter(t => t.estado === 'PENDENTE' && !t.naoAprovadoATempo && !t.podeAprovar).length;
      const rejeitados = todos.filter(t => t.estado === 'REJEITADO').length;
      if (comecaram) { fora.push(`${comecaram} já ${comecaram === 1 ? 'começou' : 'começaram'} (não aprovados a tempo)`); }
      if (rejeitados) { fora.push(`${rejeitados} ${rejeitados === 1 ? 'rejeitado' : 'rejeitados'}: têm de ser corrigidos primeiro`); }
      if (semPermissao) { fora.push(`${semPermissao} de equipas que não pode aprovar`); }
      return { ambito, texto, itens: todos.filter(t => this.aprovavel(t)), fora };
    };
    if (this.isAdmin) { lotes.push(monta('SEMANA', 'Aprovar todos os treinos da semana', () => true)); }
    const id = Number(this.filtroEquipa);
    if (this.isAdmin && id > 0) {
      const nome = this.equipas.find(e => e.id === id)?.escalao ?? 'equipa';
      lotes.push(monta(`EQUIPA:${id}`, `Aprovar todos do ${nome}`, t => t.idEquipa === id));
    }
    if (this.minhasEquipas.length > 0) { lotes.push(monta('MEUS', 'Aprovar todos os meus', t => this.minhasEquipas.includes(t.idEquipa))); }
    return lotes;
  }

  trackLote(_: number, l: Lote): string { return l.ambito; }

  async aprovarLote(l: Lote): Promise<void> {
    if (!this.mc || l.itens.length === 0 || this.aGravar) { return; }
    const porEquipa = new Map<string, number>();
    let eventos = 0;
    l.itens.forEach(t => ehEvento(t) ? eventos++ : porEquipa.set(t.nomeEquipa, (porEquipa.get(t.nomeEquipa) ?? 0) + 1));
    const detalhes = [...porEquipa.entries()].sort((a, b) => comparaItens(
      { ini: 0, escalao: a[0], grupo: null, tipo: 0, sub: '', fim: 0 }, { ini: 0, escalao: b[0], grupo: null, tipo: 0, sub: '', fim: 0 }))
      .map(([nome, n]) => `${nome}: ${n}`);
    if (eventos) { detalhes.push(`Eventos do clube: ${eventos}`); }
    l.fora.forEach(f => detalhes.push(`Ficam de fora: ${f}`));
    const comoAdmin = l.itens.filter(t => t.qualidadeSeAprovar === 'ADMINISTRADOR').length;
    if (comoAdmin) { detalhes.push(`${comoAdmin} ${comoAdmin === 1 ? 'é aprovado' : 'são aprovados'} como administrador (não é treinador dessas equipas).`); }
    if (!(await this.confirmacao.confirmar({
      titulo: `Aprovar ${l.itens.length} ${l.itens.length === 1 ? 'treino' : 'treinos'}?`,
      texto: 'São aprovados com a convocatória que têm agora.', detalhes, botaoConfirmar: l.texto
    }))) { return; }
    this.aGravar = true;
    this.microCicloService.aprovarLote(this.mc.id, l.ambito, l.itens.map(t => ({ id: t.id, versao: t.versao }))).subscribe({
      next: (r) => {
        this.aGravar = false;
        const ok = r?.aprovados?.length ?? 0;
        const falhas = r?.falhas ?? [];
        const motivos = [...new Set(falhas.map(f => f.motivo))].join('; ');
        const texto = `${ok} ${ok === 1 ? 'aprovado' : 'aprovados'}` + (falhas.length ? `, ${falhas.length} não ${falhas.length === 1 ? 'aprovado' : 'aprovados'} (${motivos})` : '') + '.';
        if (falhas.length) { this.toastr.warning(texto); } else { this.toastr.success(texto); }
        if (r?.semana) { this.aplicarSemana(r.semana); } else { this.carregar(); }
      },
      error: (err) => { this.aGravar = false; this.toastr.error(mensagemErroGravar(err, 'Não foi possível aprovar em lote.')); this.carregar(); }
    });
  }

  // --- Treinos -----------------------------------------------------------------------
  novoTreino(dia: Dia | { data: number }): void {
    this.abrirEditor({ id: 0, idMicroCiclo: this.mc!.id, data: dia.data, tipo: 'ESCALAO',
      idEquipa: this.filtroEquipa !== 'todas' && this.filtroEquipa !== 'minhas' ? Number(this.filtroEquipa) : 0 });
  }

  abrirEditor(treino: Partial<TreinoData>): void {
    const ref = this.modalService.open(TreinoEditorComponent, {
      size: 'lg', modalDialogClass: 'modal-fullscreen-md-down', ariaLabelledBy: 'treino-editor-titulo'
    });
    if (this.semana && !this.semana.grupos) { this.semana.grupos = []; }
    Object.assign(ref.componentInstance, {
      treino, equipas: this.equipas, locais: this.semana?.locais ?? [], segunda: paraYyyymmdd(this.segunda),
      grupos: this.semana?.grupos ?? [], isAdmin: this.isAdmin
    });
    ref.result.then((gravado: TreinoData) => {
      this.toastr.success(treino.id ? 'Treino alterado.' : (ehEvento(gravado ?? {} as TreinoData) ? 'Evento criado.' : 'Treino criado.'));
      this.avisos = gravado?.avisos ?? [];
      this.carregar();
    }, () => { });
  }

  abrirTreino(t: TreinoData): void {
    this.router.navigate([], { relativeTo: this.route, queryParams: { treino: t.id }, queryParamsHandling: 'merge' });
  }

  /** Abre ou fecha o detalhe conforme o ?treino= do URL (o "Voltar" do browser fecha-o). */
  private sincronizarDetalhe(idTreino: number): void {
    if (idTreino === this.idTreinoAberto) { return; }
    if (this.detalheRef) { const r = this.detalheRef; this.detalheRef = null; r.dismiss('url'); }
    this.idTreinoAberto = idTreino;
    if (!idTreino) { return; }
    const ref = this.modalService.open(TreinoDetalheComponent, { size: 'lg', modalDialogClass: 'modal-fullscreen-md-down' });
    ref.componentInstance.idTreino = idTreino;
    ref.componentInstance.isAdmin = this.isAdmin;
    this.detalheRef = ref;
    ref.result.then((r: ResultadoDetalhe) => this.fechouDetalhe(ref, r), (motivo) => this.fechouDetalhe(ref, null, motivo));
  }

  private fechouDetalhe(ref: NgbModalRef, r: ResultadoDetalhe | null, motivo?: any): void {
    if (motivo === 'url') { // fechado pela navegação ("Voltar" do browser)
      if (ref.componentInstance?.alterou) { this.carregar(); }
      return;
    }
    if (this.detalheRef === ref) { this.detalheRef = null; }
    if (r?.acao === 'navegar') {
      this.idTreinoAberto = 0;
      this.router.navigate(r.url, { queryParams: r.queryParams });
      return;
    }
    this.idTreinoAberto = 0;
    this.router.navigate([], { relativeTo: this.route, queryParams: { treino: null }, queryParamsHandling: 'merge', replaceUrl: true });
    // Escape ou clique fora depois de uma alteração também recarrega
    if (r?.acao === 'recarregar' || (!r && ref.componentInstance?.alterou)) { this.carregar(); }
    if (r?.acao === 'editar') { this.abrirEditor({ ...r.treino }); }
    if (r?.acao === 'copiar') { this.abrirCopiar(r.treino); }
  }

  /** v4 (R86): "Copiar para outros dias" (substitui o "Duplicar"). */
  abrirCopiar(t: TreinoData): void {
    const ref = this.modalService.open(CopiarTreinoComponent, { modalDialogClass: 'modal-fullscreen-md-down', ariaLabelledBy: 'copiar-titulo' });
    ref.componentInstance.treino = t;
    ref.componentInstance.segunda = paraYyyymmdd(this.segunda);
    ref.result.then(() => { this.toastr.success('Treino copiado.'); this.carregar(); }, () => { });
  }

  /** v4 (R77–R81): reativar um micro ciclo cancelado; a previsão vem em semana.reativacao. */
  async reativar(): Promise<void> {
    const r = this.semana?.reativacao;
    if (!this.mc || !r) { return; }
    if (!(await this.confirmacao.confirmar({
      titulo: 'Reativar o micro ciclo?', texto: `Semana de ${this.tituloSemana}.`,
      detalhes: [`Voltam a pedir aprovação ${r.voltam} ${r.voltam === 1 ? 'treino' : 'treinos'}.`,
        `${r.ficam === 1 ? 'Fica cancelado 1' : 'Ficam cancelados ' + r.ficam} (cancelados um a um ou que já passaram).`],
      botaoConfirmar: 'Reativar micro ciclo'
    }))) { return; }
    this.executar(this.microCicloService.reativarMicroCiclo(this.mc.id), 'Micro ciclo reativado: os treinos voltaram a Pendente.',
      'Não foi possível reativar o micro ciclo.');
  }

  /** v3 (R69, opcional): "Aprovar" no cartão, com confirmação e sem ajustes de convocatória. */
  async aprovarRapido(t: TreinoData): Promise<void> {
    const d = deYyyymmdd(t.data);
    const aviso = avisoComoAdministrador(t, 'aprovar');
    if (!(await this.confirmacao.confirmar({
      titulo: 'Aprovar o treino?',
      texto: `${this.nomeItem(t)}, ${nomeDia(d)} ${t.horaInicio}.`,
      detalhes: [aviso || 'A convocatória fica como está. Para a ajustar, abra o treino.'],
      botaoConfirmar: 'Aprovar treino'
    }))) { return; }
    this.aGravar = true;
    this.microCicloService.mudarEstadoTreino(t.id, 'APROVAR', t.versao).subscribe({
      next: () => { this.aGravar = false; this.toastr.success(`${this.nomeItem(t)} aprovado.`); this.carregar(); },
      error: (err) => {
        this.aGravar = false;
        // 409 de versão: alguém mudou o treino entretanto; recarrega para mostrar a versão atual
        this.toastr.error(err?.status === 409 && /alterado entretanto/i.test(err?.error?.message ?? '')
          ? 'O treino foi alterado entretanto. A semana foi recarregada: confirme o treino e volte a aprovar.'
          : mensagemErroGravar(err, 'Não foi possível aprovar o treino.'));
        this.carregar();
      }
    });
  }

  private nomeItem(t: TreinoData): string {
    return (ehEvento(t) ? (t.nomeGrupo ?? '') : t.nomeEquipa) + (t.subGrupo ? ` (${t.subGrupo})` : '');
  }

  // --- Calendário (≥ 992px). Só o ADMIN o edita; os outros veem em leitura, com as suas equipas em destaque ------
  get calendarioEditavel(): boolean { return this.isAdmin && this.podeEditarSemana && !this.aGravar; }

  criarEm(ev: NovoIntervalo): void {
    if (!this.mc) { return; }
    this.abrirEditor({ id: 0, idMicroCiclo: this.mc.id, data: ev.data, tipo: 'ESCALAO',
      horaInicio: ev.horaInicio, horaFim: ev.horaFim,
      idEquipa: this.filtroEquipa !== 'todas' && this.filtroEquipa !== 'minhas' ? Number(this.filtroEquipa) : 0 });
  }

  /** Mover (mantém a duração) ou redimensionar: grava com a versao do treino; num Aprovado pede confirmação. */
  async mudarTreino(ev: MudancaTreino): Promise<void> {
    const t = ev.treino;
    const d = deYyyymmdd(ev.data);
    const quando = `${nomeDia(d)} ${formataDiaMes(d)}, ${ev.horaFim ? ev.horaInicio + '–' + ev.horaFim : 'a partir das ' + ev.horaInicio}`;
    // v4 (R75): também num Rejeitado, que volta a ser enviado ao treinador
    const consequencia = t.estado === 'APROVADO' ? 'O treino volta a precisar de aprovação do treinador.'
      : t.estado === 'REJEITADO' ? 'O treino volta a ser enviado ao treinador.' : '';
    if (consequencia && !(await this.confirmacao.confirmar({
      titulo: 'Mudar o treino?', texto: `${this.nomeItem(t)} passa para ${quando}.`, detalhes: [consequencia], botaoConfirmar: 'Mudar treino'
    }))) {
      return;
    }
    this.aGravar = true;
    const pedido: TreinoData = { ...t, data: ev.data, horaInicio: ev.horaInicio, horaFim: ev.horaFim };
    // Mostra já o bloco no sítio novo; a resposta (ou o erro) recarrega a semana
    const local = this.semana?.treinos.find(x => x.id === t.id);
    if (local) { Object.assign(local, { data: ev.data, horaInicio: ev.horaInicio, horaFim: ev.horaFim }); this.montarDias(); }
    this.microCicloService.gravarTreino(pedido).subscribe({
      next: (gravado) => {
        this.aGravar = false;
        this.toastr.success(`${this.nomeItem(t)} passou para ${quando}.`);
        this.avisos = gravado?.avisos ?? [];
        this.carregar();
      },
      error: (err) => {
        this.aGravar = false;
        this.toastr.error(err?.status === 409 && /alterado entretanto/i.test(err?.error?.message ?? '')
          ? 'O treino foi alterado entretanto. A semana foi recarregada: confirme o treino e volte a movê-lo.'
          : mensagemErroGravar(err, 'Não foi possível mudar o treino.'));
        this.carregar();
      }
    });
  }

  recusado(msg: string): void { this.toastr.warning(msg); }

  abrirJogo(j: JogoSemanaData): void { this.router.navigate(['/jogo', j.id]); }

  /** Cor guardada por equipa para os jogos do calendário (função estável, para não disparar ngOnChanges). */
  readonly corDeEquipa = (idEquipa: number): string | null => this.corGuardada(idEquipa);

  abrirForaDoPlano(f: ForaDoPlanoData): void { this.router.navigate(['/presenca', f.idPresenca]); }

  // --- Cores das equipas e grupos (v5, R113–R117): qualquer cor, apresentada aclarada ------------------
  aGravarCor = 0;
  corEditada: Record<number, string> = {};
  textoCor(id: number): string { return this.corEditada[id] !== undefined ? this.corEditada[id] : (this.corGuardada(id) ?? ''); }

  /**
   * Com coresEquipas (backend novo), essa lista manda: preenche o painel com todas as equipas da época e dá a cor a
   * todos os treinos. Sem ela (backend antigo), fica como antes. Os eventos levam a cor do grupo.
   */
  private aplicarCores(): void {
    const lista = this.semana?.coresEquipas;
    if (lista) {
      this.coresGuardadas = {};
      lista.forEach(c => this.coresGuardadas[c.idEquipa] = c.cor ?? null);
      this.semana!.treinos.forEach(t => { if (t.idEquipa in this.coresGuardadas) { t.corEquipa = this.coresGuardadas[t.idEquipa]; } });
      this.equipasPainel = lista.map(c => ({ id: c.idEquipa, escalao: c.nome }));
    } else {
      this.equipasPainel = this.equipas;
    }
    const grupos = this.semana?.grupos ?? [];
    this.semana?.treinos.filter(t => ehEvento(t)).forEach(t => t.corEquipa = grupos.find(g => g.idGrupo === t.idGrupo)?.cor ?? null);
  }

  /** Cor guardada conhecida para a equipa (vinda dos treinos da semana ou do último setCorEquipa). */
  corGuardada(idEquipa: number): string | null {
    if (idEquipa in this.coresGuardadas) { return this.coresGuardadas[idEquipa]; }
    return this.todosTreinos.find(t => t.idEquipa === idEquipa && t.corEquipa !== undefined)?.corEquipa ?? null;
  }

  corAtual(idEquipa: number): string { return corDaEquipa(idEquipa, this.corGuardada(idEquipa)); }

  /** R116: aviso se a cor (aclarada) ficar quase igual à de outra equipa. */
  parecida(idEquipa: number): string | null {
    const outras = this.equipasPainel.filter(e => e.id !== idEquipa).map(e => ({ nome: e.escalao, cor: this.corAtual(e.id) }));
    return parecidaCom(this.corAtual(idEquipa), outras);
  }

  /** Campo #RRGGBB: grava ao sair do campo ou com Enter, se for válido. */
  gravarCorTexto(e: EquipaOpcao): void {
    const v = (this.corEditada[e.id] ?? '').trim();
    if (!/^#[0-9a-fA-F]{6}$/.test(v)) { this.toastr.warning('Escreva a cor no formato #RRGGBB, por exemplo #BFDBFE.'); return; }
    this.escolherCor(e, v.toUpperCase());
  }

  escolherCor(e: EquipaOpcao, cor: string | null): void {
    const atual = this.corGuardada(e.id) ?? null;
    if (this.aGravarCor || (atual ?? '').toUpperCase() === (cor ?? '').toUpperCase()) { return; }
    this.aGravarCor = e.id;
    this.microCicloService.setCorEquipa(e.id, cor).subscribe({
      next: (r) => {
        this.aGravarCor = 0;
        const nova = r?.cor ?? cor;
        this.coresGuardadas[e.id] = nova;
        delete this.corEditada[e.id];
        const entrada = this.semana?.coresEquipas?.find(c => c.idEquipa === e.id);
        if (entrada) { entrada.cor = nova; }
        this.semana?.treinos.filter(t => t.idEquipa === e.id).forEach(t => t.corEquipa = nova);
        this.montarDias();
        this.toastr.success(nova ? `Cor da equipa ${e.escalao} gravada para esta época.` : `A equipa ${e.escalao} volta à cor automática.`);
      },
      error: (err) => {
        this.aGravarCor = 0;
        this.toastr.error(mensagemErroGravar(err, `Não foi possível gravar a cor da equipa ${e.escalao}.`));
      }
    });
  }

  // Grupos de eventos (Q69): nome, cor e ativo. Um grupo nunca se apaga, só se desativa.
  novoGrupo: GrupoEventoData = { idGrupo: 0, nome: '', cor: null, ativo: true };
  aGravarGrupo = false;

  get grupos(): GrupoEventoData[] { return this.semana?.grupos ?? []; }

  corGrupo(g: GrupoEventoData): string { return corDaEquipa(g.idGrupo, g.cor); }

  gravarGrupo(g: GrupoEventoData): void {
    const nome = (g.nome ?? '').trim();
    if (!nome) { this.toastr.warning('Escreva o nome do grupo.'); return; }
    if (g.cor && !/^#[0-9a-fA-F]{6}$/.test(g.cor)) { this.toastr.warning('Escreva a cor no formato #RRGGBB.'); return; }
    this.aGravarGrupo = true;
    this.microCicloService.gravarGrupoEvento({ ...g, nome }).subscribe({
      next: (gravado) => {
        this.aGravarGrupo = false;
        if (this.semana) {
          if (!this.semana.grupos) { this.semana.grupos = []; }
          const i = this.semana.grupos.findIndex(x => x.idGrupo === gravado.idGrupo);
          if (i >= 0) { this.semana.grupos[i] = gravado; } else { this.semana.grupos.push(gravado); }
        }
        if (!g.idGrupo) { this.novoGrupo = { idGrupo: 0, nome: '', cor: null, ativo: true }; }
        this.aplicarCores();
        this.montarDias();
        this.toastr.success(`Grupo ${gravado.nome} gravado.`);
      },
      error: (err) => {
        this.aGravarGrupo = false;
        this.toastr.error(err?.status === 409 ? `Já existe um grupo chamado ${nome}.` : mensagemErroGravar(err, 'Não foi possível gravar o grupo.'));
      }
    });
  }

  // --- Exportar PDF (v5, R130–R134): semana completa, só aprovados e realizados, mais os jogos -----------
  aGerarPdf = false;

  /** Quem vê a semana exporta (Q58). Num rascunho só o ADMIN, e o PDF só leva os jogos e o aviso. */
  get podeExportar(): boolean {
    return !!this.semana && (!!this.mc || (this.semana.jogos?.length ?? 0) > 0) && (this.mc?.estado !== 'RASCUNHO' || this.isAdmin);
  }

  async exportarPdf(): Promise<void> {
    if (this.aGerarPdf || !this.semana) { return; }
    this.aGerarPdf = true;
    try {
      const legenda = new Map<string, { nome: string; cor: string }>();
      // Q73: sempre a semana completa do clube, sem os filtros do ecrã
      const aprovados = (this.semana.treinos ?? []).filter(t => t.estado === 'APROVADO' || t.estado === 'REALIZADO');
      const jogos = this.semana.jogos ?? [];
      const dias: DiaPdf[] = [0, 1, 2, 3, 4, 5, 6].map(i => {
        const date = somaDias(this.segunda, i);
        const data = paraYyyymmdd(date);
        const itens = [
          ...aprovados.filter(t => t.data === data).map(t => ({ ordem: chaveTreino(t), treino: t, jogo: undefined as JogoSemanaData | undefined })),
          ...jogos.filter(j => j.data === data).map(j => ({ ordem: chaveJogo(j), treino: undefined as TreinoData | undefined, jogo: j }))
        ].sort((a, b) => comparaItens(a.ordem, b.ordem)).map(it => {
          if (it.treino) {
            const t = it.treino;
            const evento = ehEvento(t);
            const cor = corDaEquipa(evento ? (t.idGrupo ?? 0) : t.idEquipa, t.corEquipa);
            const nome = evento ? (t.nomeGrupo ?? 'Evento') : t.nomeEquipa;
            legenda.set((evento ? 'g' : 'e') + (evento ? t.idGrupo : t.idEquipa), { nome, cor });
            // Só o que se imprime: nada de estados, motivos de ausência, nomes de ausentes ou motivos de rejeição (R100)
            const treinoPdf: TreinoPdf = {
              tipo: 'treino', idEquipa: t.idEquipa, cor, horas: intervalo(t.horaInicio, t.horaFim),
              equipa: nome + (t.subGrupo ? ` (${t.subGrupo})` : ''),
              tipoTexto: evento ? 'Evento do clube' : t.tipo === 'ESCALAO' ? null : textoTipo(t), local: t.local
            };
            return treinoPdf;
          }
          const j = it.jogo!;
          const cor = corDaEquipa(j.idEquipa, this.corGuardada(j.idEquipa) ?? j.corEquipa);
          legenda.set('e' + j.idEquipa, { nome: j.nomeEquipa, cor });
          const jogoPdf: JogoPdf = {
            tipo: 'jogo', idEquipa: j.idEquipa, cor, hora: j.hora, casaFora: textoCasaFora(j.casaFora),
            adversario: j.nomeAdversario || 'Adversário', simbolo: simboloClube(j.idAdversario), equipa: equipaJogo(j)
          };
          return jogoPdf;
        });
        return { titulo: `${nomeDia(date)[0].toUpperCase()}${nomeDia(date).slice(1)}, ${formataDiaMes(date)}`, itens };
      });
      const domingo = somaDias(this.segunda, 6);
      const dd = (x: Date) => `${String(x.getDate()).padStart(2, '0')}/${String(x.getMonth() + 1).padStart(2, '0')}`;
      await this.pdfService.exportar({
        titulo: `Micro Ciclo – semana de ${dd(this.segunda)} a ${dd(domingo)}/${domingo.getFullYear()}`,
        semAprovados: aprovados.length === 0,
        dias,
        legenda: [...legenda.values()].sort((a, b) => comparaItens(
          { ini: 0, escalao: a.nome, grupo: null, tipo: 0, sub: '', fim: 0 }, { ini: 0, escalao: b.nome, grupo: null, tipo: 0, sub: '', fim: 0 })),
        geradoPor: this.nomeUtilizador,
        ficheiroData: this.iso(paraYyyymmdd(this.segunda))
      });
    } catch (e) {
      console.error('MicroCiclo | exportarPdf | erro', e);
      this.toastr.error('Não foi possível gerar o PDF. Tente de novo.');
    } finally {
      this.aGerarPdf = false;
    }
  }
}
