import { Component, ElementRef, HostListener, NgZone, OnDestroy, OnInit, TemplateRef, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { NgbDropdownModule, NgbModal, NgbModalRef } from '@ng-bootstrap/ng-bootstrap';
import { ToastrService } from 'ngx-toastr';
import { Subscription } from 'rxjs';
import { MicroCicloService } from '../../services/micro-ciclo.service';
import { EquipaService } from '../../services/equipa.service';
import { LoginServiceService } from '../../services/login-service.service';
import { ConfirmacaoService } from '../../services/confirmacao.service';
import {
  EstadoTreino, ForaDoPlanoData, GrupoEventoData, ICONE_ESTADO, JogoSemanaData, SUGESTOES_CORES, SemanaMicroCicloData, TEXTO_ESTADO,
  TEXTO_ESTADO_MC, TipoTreino, TreinoData, ChaveOrdem, SemanaAtletasData, ProgressoData, PedidoPublicar, avisoComoAdministrador, chaveFora, chaveJogo, chaveTreino,
  comparaItens, corDaEquipa, ehEvento, equipaJogo, parecidaCom, simboloClube, textoCasaFora, textoTipo, contrasteDe, tomEscuro,
  FisicoData, ehLigado, intervaloFisico, textoFisico, v6
} from './microCicloData';
import {
  abrevDia, deYyyymmdd, formataDiaMes, formataSemana, hoje, inicioPassou, intervalo, minutos, nomeDia, paraYyyymmdd, segundaDe, somaDias
} from './micro-ciclo-datas';
import { TreinoCartaoComponent } from './treino-cartao/treino-cartao.component';
import { JogoCartaoComponent } from './jogo-cartao/jogo-cartao.component';
import { CopiarTreinoComponent } from './copiar-treino/copiar-treino.component';
import { MicroCicloAtletaComponent } from './micro-ciclo-atleta/micro-ciclo-atleta.component';
import { ModoPdf, OpcoesPdf } from '../../services/micro-ciclo-pdf.service';
import { ExportarMicroCicloComponent, FormatoExportar } from './exportar-micro-ciclo/exportar-micro-ciclo.component';
import { modeloPdf } from './micro-ciclo-pdf-modelo';
import { CalendarioSemanaComponent, MudancaTreino, NovoIntervalo } from './calendario-semana/calendario-semana.component';
import { EquipaOpcao, TreinoEditorComponent } from './treino-editor/treino-editor.component';
import { ResultadoDetalhe, TreinoDetalheComponent } from './treino-detalhe/treino-detalhe.component';
import { MeusAtletasComponent } from './meus-atletas/meus-atletas.component';
import { BalneariosSemanaComponent } from './balnearios-semana/balnearios-semana.component';
import { mensagemErroGravar, mensagemErroLista } from '../administracao/convite-link';

type Vista = 'grelha' | 'calendario' | 'atletas'; // v6.3: sem "Os meus treinos"; v7: "Os meus atletas" (TREINADOR e ADMIN)

/** Vista escolhida, lembrada enquanto a aplicação estiver aberta. */
let vistaDaSessao: Vista | null = null;
/** Classe no body enquanto o calendário está maximizado: esconde o cabeçalho e o rodapé da aplicação. */
const CLASSE_MAX = 'sm-cal-maximizado';
/** P20: o interruptor "Mostrar balneários" fica neste browser (ligado por omissão). */
const CHAVE_BALNEARIOS = 'sm.microCiclo.mostrarBalnearios';
/** Só o ADMIN: "Ocultar cancelados" fica neste browser (desligado por omissão). */
const CHAVE_CANCELADOS = 'sm.microCiclo.ocultarCancelados';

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

// Página do Micro Ciclo. Staff: grelha semanal (≥ 768px) ou vista por dia
// (< 768px) e calendário (≥ 992px; só o ADMIN o edita). ATLETA (v5, W13): só o componente micro-ciclo-atleta.
// A semana e o treino aberto ficam no URL (?semana=yyyymmdd&treino=id&vista=…&estado=…).
@Component({
  selector: 'app-micro-ciclo',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, TreinoCartaoComponent, CalendarioSemanaComponent, JogoCartaoComponent,
    MicroCicloAtletaComponent, MeusAtletasComponent, ExportarMicroCicloComponent, BalneariosSemanaComponent, NgbDropdownModule],
  templateUrl: './micro-ciclo.component.html',
  styleUrls: ['./micro-ciclo.component.scss']
})
export class MicroCicloComponent implements OnInit, OnDestroy {
  @ViewChild('tplCancelar') tplCancelar!: TemplateRef<any>;
  @ViewChild('btnMax') btnMax?: ElementRef<HTMLButtonElement>;
  @ViewChild('btnSairMax') btnSairMax?: ElementRef<HTMLButtonElement>;
  @ViewChild(CalendarioSemanaComponent) calendario?: CalendarioSemanaComponent;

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
  readonly iconeEstado = ICONE_ESTADO;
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
  private readonly onMqLargo = (e: MediaQueryListEvent) => this.zone.run(() => {
    this.largo = e.matches;
    if (!e.matches) { this.sairMaximizado(false); } // abaixo de 992px não há calendário
  });

  constructor(private route: ActivatedRoute, private router: Router, private modalService: NgbModal,
    private microCicloService: MicroCicloService, private equipaService: EquipaService,
    loginService: LoginServiceService, private zone: NgZone,
    private confirmacao: ConfirmacaoService, private toastr: ToastrService) {
    const login = loginService.getLoginData();
    const perfil = (login?.perfil || 'UTILIZADOR').toUpperCase();
    this.isAdmin = perfil === 'ADMIN';
    this.isTreinador = perfil === 'TREINADOR';
    this.isAtleta = perfil === 'ATLETA';
    this.minhasEquipas = (login?.escalaoEpoca ?? []).map(e => Number(e.id_escalao_epoca));
    this.destaqueMinhas = new Set(this.minhasEquipas);
    if (this.isTreinador && this.minhasEquipas.length > 0) { this.filtroEquipa = 'minhas'; } // R22; o ADMIN começa em "Todas" (Q45)
    this.vista = vistaDaSessao ?? 'grelha';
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
      // ?vista=grelha&equipa=minhas&estado=PENDENTE (lembrete do dashboard, R145); o antigo ?vista=meus vale "As minhas equipas"
      const v = params.get('vista');
      if (v === 'grelha' || v === 'calendario' || v === 'atletas') { this.vista = v; }
      if (v === 'atletas' && this.isAdmin && this.filtroEquipa === 'todas' && this.minhasEquipas.length > 0) { this.filtroEquipa = 'minhas'; }
      if ((v === 'meus' || params.get('equipa') === 'minhas') && this.minhasEquipas.length > 0) { this.filtroEquipa = 'minhas'; }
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
    document.body.classList.remove(CLASSE_MAX);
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
        if (this.vistaEfetiva === 'atletas') { this.carregarAtletas(); }
      },
      error: (err) => {
        console.error('MicroCiclo | carregar | erro', err);
        this.loading = false;
        this.sairMaximizado(false); // sem semana não há calendário (e o erro tem de se ver)
        this.semana = null;
        this.dias = [];
        this.erroCarregar = mensagemErroLista(err, 'Não tem acesso ao Micro Ciclo deste clube.',
          'Não foi possível carregar o Micro Ciclo.');
      }
    });
  }

  aplicarSemana(s: SemanaMicroCicloData): void {
    this.semana = s;
    this.aplicarCores();
    this.montarDias();
  }

  // --- Balneários (P20, R25) ---------------------------------------------------------------------------
  mostrarBalnearios = lerMostrarBalnearios();

  /** Algum treino ou jogo da semana traz balneários (backend novo e clube com balneários). */
  get haBalnearios(): boolean {
    const s = this.semana;
    return !!s && ((s.treinos ?? []).some(t => t.balnearios != null) || (s.jogos ?? []).some(j => j.balnearios != null));
  }

  mudarMostrarBalnearios(v: boolean): void {
    this.mostrarBalnearios = v;
    try { localStorage.setItem(CHAVE_BALNEARIOS, v ? '1' : '0'); } catch { /* modo privado: fica só nesta sessão */ }
  }

  ocultarCancelados = lerOcultarCancelados();

  mudarOcultarCancelados(v: boolean): void {
    this.ocultarCancelados = v;
    try { localStorage.setItem(CHAVE_CANCELADOS, v ? '1' : '0'); } catch { /* modo privado: fica só nesta sessão */ }
    this.montarDias();
  }

  montarDias(): void {
    const h = paraYyyymmdd(hoje());
    const treinos = this.todosTreinos.filter(t => this.passaFiltro(t));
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
    this.contadores = this.calcContadores();
    this.rejeitados = this.calcRejeitados();
    this.lotes = this.calcLotes();
    this.ligaveis = this.calcLigaveis();
    this.legenda = this.calcLegenda();
  }

  contadores: { estado: EstadoTreino; n: number; texto: string }[] = [];
  rejeitados: TreinoData[] = [];
  lotes: Lote[] = [];
  /** v6 (R186, X12): físicos avulsos que o ADMIN pode ligar ao treino de pista da equipa. */
  ligaveis: { fisico: TreinoData; principal: TreinoData; texto: string }[] = [];

  private passaEquipa(idEquipa: number): boolean {
    if (this.filtroEquipa === 'todas') { return true; }
    if (this.filtroEquipa === 'minhas') { return this.minhasEquipas.includes(idEquipa); }
    return Number(this.filtroEquipa) === idEquipa;
  }

  private passaFiltro(t: TreinoData): boolean {
    // v6 (R169): "Físico" mostra os avulsos e os principais com físico
    const tipo = this.filtroTipo === 'FISICO' ? t.tipo === 'FISICO' || (t.fisicos?.length ?? 0) > 0 : t.tipo === this.filtroTipo;
    // escolher o filtro "Cancelado" mostra-os na mesma
    if (this.isAdmin && this.ocultarCancelados && t.estado === 'CANCELADO' && this.filtroEstado !== 'CANCELADO') { return false; }
    return this.passaEquipa(t.idEquipa) && (!this.filtroEstado || t.estado === this.filtroEstado)
      && (!this.filtroTipo || tipo);
  }

  /** v6.2: legenda das cores, com as equipas e grupos que aparecem no que está visível (ordem natural dos escalões). */
  legenda: { chave: string; nome: string; cor: string; texto: string; bordo: string }[] = [];
  private calcLegenda(): { chave: string; nome: string; cor: string; texto: string; bordo: string }[] {
    const mapa = new Map<string, { nome: string; cor: string }>();
    for (const it of this.dias.flatMap(d => d.itens)) {
      if (it.treino) {
        const t = it.treino;
        const ev = ehEvento(t);
        mapa.set((ev ? 'g' : 'e') + (ev ? t.idGrupo : t.idEquipa),
          { nome: ev ? (t.nomeGrupo ?? 'Evento') : t.nomeEquipa, cor: corDaEquipa(ev ? (t.idGrupo ?? 0) : t.idEquipa, t.corEquipa) });
      } else if (it.jogo) {
        const j = it.jogo;
        if (!mapa.has('e' + j.idEquipa)) { mapa.set('e' + j.idEquipa, { nome: j.nomeEquipa, cor: corDaEquipa(j.idEquipa, this.corGuardada(j.idEquipa) ?? j.corEquipa) }); }
      }
    }
    return [...mapa.entries()]
      .map(([chave, v]) => ({ chave, ...v, texto: contrasteDe(v.cor), bordo: tomEscuro(v.cor) }))
      .sort((a, b) => comparaItens({ ini: 0, escalao: a.nome, grupo: null, tipo: 0, sub: '', fim: 0 },
        { ini: 0, escalao: b.nome, grupo: null, tipo: 0, sub: '', fim: 0 }));
  }

  private calcLigaveis():{ fisico: TreinoData; principal: TreinoData; texto: string }[] {
    if (!this.isAdmin) { return []; }
    const porId = new Map((this.semana?.treinos ?? []).map(t => [t.id, t] as [number, TreinoData]));
    return (this.semana?.fisicosLigaveis ?? []).flatMap(l => {
      const fisico = porId.get(l.idFisico);
      const principal = porId.get(l.idPrincipal);
      if (!fisico || !principal) { return []; }
      const dia = abrevDia(deYyyymmdd(fisico.data));
      return [{ fisico, principal, texto: `${fisico.nomeEquipa}, ${dia} ${intervaloFisico(fisico)}, com o treino de pista das ${principal.horaInicio}` }];
    });
  }

  /** v6 (R186, CA127/CA128): liga um físico avulso ao principal; com ausências, confirma o descarte antes. */
  async ligarFisico(l: { fisico: TreinoData; principal: TreinoData }): Promise<void> {
    if (this.aGravar) { return; }
    const f = l.fisico;
    const n = f.numAusencias ?? 0;
    const texto = `${f.nomeEquipa}: o físico ${intervaloFisico(f)} passa a fazer parte do treino das ${l.principal.horaInicio}.`;
    const detalhes = n > 0
      ? [`${n === 1 ? '1 ausência deste físico é descartada' : n + ' ausências deste físico são descartadas'}; vale o "Não vou" do treino principal.`]
      : ['A convocatória passa a ser a do treino principal.'];
    if (!(await this.confirmacao.confirmar({ titulo: 'Ligar o treino físico?', texto, detalhes, botaoConfirmar: 'Ligar físico' }))) { return; }
    this.aGravar = true;
    this.microCicloService.gravarTreino({ ...f, idTreinoPrincipal: l.principal.id, descartarAusencias: n > 0 ? true : null }).subscribe({
      next: (gravado) => {
        this.aGravar = false;
        this.toastr.success(`Físico ligado ao treino ${f.nomeEquipa} das ${l.principal.horaInicio}.`);
        this.avisos = gravado?.avisos ?? [];
        this.carregar();
      },
      error: (err) => {
        this.aGravar = false;
        this.toastr.error(mensagemErroGravar(err, 'Não foi possível ligar o treino físico.'));
        this.carregar();
      }
    });
  }

  get vistaEfetiva(): Vista {
    if (this.vista === 'atletas' && this.podeVerAtletas) { return 'atletas'; }
    if (this.vista === 'calendario' && this.largo) { return 'calendario'; }
    return 'grelha';
  }

  mudarVista(v: Vista): void {
    if (v !== 'calendario') { this.sairMaximizado(false); }
    this.vista = v;
    vistaDaSessao = v;
    if (v === 'atletas') {
      // Q104: o ADMIN começa nas suas equipas, se as tiver
      if (this.isAdmin && this.filtroEquipa === 'todas' && this.minhasEquipas.length > 0) { this.filtroEquipa = 'minhas'; this.montarDias(); }
      // v8: o TREINADOR só pode ver as suas equipas nesta vista (as outras dariam 403)
      if (this.isTreinador && !['todas', 'minhas'].includes(this.filtroEquipa) && !this.minhasEquipas.includes(Number(this.filtroEquipa))) {
        this.filtroEquipa = 'minhas'; this.montarDias();
      }
      this.carregarAtletas();
    }
  }

  // --- Calendário maximizado: só o calendário e uma barra fina, numa camada fixa por cima da aplicação ---------------
  // Só em memória (não vai para o URL nem para a sessão); sai ao mudar de vista, de página ou com Esc.
  maximizado = false;

  maximizar(): void {
    this.maximizado = true;
    document.body.classList.add(CLASSE_MAX);
    this.reescalarCalendario();
    setTimeout(() => this.btnSairMax?.nativeElement.focus());
  }

  sairMaximizado(devolverFoco = true): void {
    if (!this.maximizado) { return; }
    this.maximizado = false;
    document.body.classList.remove(CLASSE_MAX);
    this.reescalarCalendario();
    if (devolverFoco) { setTimeout(() => this.btnMax?.nativeElement.focus()); }
  }

  /** O calendário mede a altura disponível no resize da janela; a camada muda-a sem haver resize. */
  private reescalarCalendario(): void { setTimeout(() => window.dispatchEvent(new Event('resize'))); }

  @HostListener('document:keydown.escape')
  escMaximizado(): void {
    // Com um modal aberto, o Esc é do modal; a arrastar no calendário, cancela primeiro o arrastar
    if (!this.maximizado || this.modalService.hasOpenModals() || document.body.classList.contains('modal-open')
      || this.calendario?.interacao) { return; }
    this.sairMaximizado();
  }

  // --- v7: "Os meus atletas" (R205–R215; X8) ---------------------------------------------------------
  /** Só o TREINADOR e o ADMIN (R205). */
  get podeVerAtletas(): boolean { return this.isAdmin || this.isTreinador; }
  /** v8: no filtro Equipa da vista "Os meus atletas", o TREINADOR só vê as suas equipas. */
  get equipasFiltro(): EquipaOpcao[] {
    // treinador-ve-rascunho (R2): em Rascunho o treinador só recebe as suas equipas
    const soMinhas = (this.isTreinador && this.vistaEfetiva === 'atletas') || (!this.isAdmin && this.mc?.estado === 'RASCUNHO');
    return soMinhas ? this.equipas.filter(e => this.minhasEquipas.includes(e.id)) : this.equipas;
  }
  semanaAtletas: SemanaAtletasData | null = null;
  aCarregarAtletas = false;
  erroAtletas = '';
  private pedidoAtletas = '';

  /** As equipas do pedido: "As minhas" → [] (as do utilizador, no servidor); uma equipa → [id]; "Todas" do ADMIN → nenhum pedido. */
  get equipasAtletas(): number[] | null {
    if (this.filtroEquipa === 'minhas') { return []; }
    if (this.filtroEquipa === 'todas') { return this.isAdmin ? null : []; }
    return [Number(this.filtroEquipa)];
  }

  carregarAtletas(): void {
    const equipas = this.equipasAtletas;
    this.erroAtletas = '';
    if (equipas === null) { this.semanaAtletas = null; this.pedidoAtletas = ''; return; }
    const data = paraYyyymmdd(this.segunda);
    const chave = `${data}|${equipas.join(',')}`;
    this.pedidoAtletas = chave;
    this.aCarregarAtletas = true;
    this.microCicloService.getMeusAtletas(data, equipas).subscribe({
      next: (r) => {
        if (this.pedidoAtletas !== chave) { return; } // resposta de um pedido anterior
        this.aCarregarAtletas = false;
        this.semanaAtletas = r;
      },
      error: (err) => {
        if (this.pedidoAtletas !== chave) { return; }
        console.error('MicroCiclo | getMeusAtletas | erro', err);
        this.aCarregarAtletas = false;
        this.semanaAtletas = null;
        // 404: o servidor ainda não tem esta vista (backend anterior à v7)
        this.erroAtletas = err?.status === 404 ? 'A vista "Os meus atletas" ainda não está disponível neste servidor.'
          : mensagemErroLista(err, 'Não tem acesso aos atletas destas equipas.', 'Não foi possível carregar os atletas.');
      }
    });
  }

  /** O filtro de equipa também escolhe as equipas da vista "Os meus atletas". */
  mudouEquipa(): void {
    this.montarDias();
    if (this.vistaEfetiva === 'atletas') { this.carregarAtletas(); }
  }

  abrirTreinoId(idTreino: number): void {
    this.router.navigate([], { relativeTo: this.route, queryParams: { treino: idTreino }, queryParamsHandling: 'merge' });
  }

  // --- Cabeçalho -----------------------------------------------------------------
  get tituloSemana(): string { return formataSemana(this.segunda); }
  get estaSemana(): boolean { return paraYyyymmdd(this.segunda) === paraYyyymmdd(segundaDe(hoje())); }
  get mc() { return this.semana?.microCiclo ?? null; }
  /** v6 (R175): as sessões da semana; o físico ligado é parte do principal e não conta à parte. */
  get todosTreinos(): TreinoData[] { return (this.semana?.treinos ?? []).filter(t => !ehLigado(t)); }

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

  // --- v9 (R244–R261): Rascunho → Em aprovação → Publicado ------------------------------------------------
  get progresso(): ProgressoData | null { return this.semana?.progresso ?? null; }
  /** "Pronto a publicar": todas as sessões aprovadas (o servidor calcula; sem progresso, não há pronto). */
  get pronto(): boolean { return !!this.progresso?.pronto; }
  /** Os pendentes que ainda se podem aprovar (os "não aprovados a tempo" são cancelados pelo servidor ao publicar). */
  get pendentesPublicar(): TreinoData[] { return this.todosTreinos.filter(t => t.estado === 'PENDENTE' && !t.naoAprovadoATempo); }
  get naoATempoPublicar(): TreinoData[] { return this.todosTreinos.filter(t => t.estado === 'PENDENTE' && t.naoAprovadoATempo); }
  get rejeitadosPublicar(): number { return this.progresso?.rejeitados ?? this.todosTreinos.filter(t => t.estado === 'REJEITADO').length; }

  /** O filtro rápido do progresso ("4 pendentes" → filtro Estado = Pendente; outra vez → todos). */
  filtrarEstado(e: EstadoTreino): void {
    this.filtroEstado = this.filtroEstado === e ? '' : e;
    if (this.vista === 'atletas') { this.mudarVista('grelha'); }
    this.montarDias();
  }

  async submeter(): Promise<void> {
    const rascunhos = this.todosTreinos.filter(t => t.estado === 'RASCUNHO');
    const jaAprovados = rascunhos.filter(t => ehEvento(t) && t.aprovarAoPublicar).length;
    const n = rascunhos.length - jaAprovados;
    const equipas = new Set(rascunhos.filter(t => !ehEvento(t)).map(t => t.idEquipa)).size;
    const detalhes = [`${n} ${n === 1 ? 'treino vai' : 'treinos vão'} para aprovação dos treinadores`
      + (equipas ? ` de ${equipas} ${equipas === 1 ? 'equipa' : 'equipas'}.` : '.'),
      'Os atletas só veem a semana depois de a publicar.'];
    if (jaAprovados > 0) { detalhes.push(`${jaAprovados} ${jaAprovados === 1 ? 'evento fica' : 'eventos ficam'} logo aprovado${jaAprovados === 1 ? '' : 's'}.`); }
    const sem = this.equipasSemTreinador;
    if (sem.length > 0) {
      detalhes.push(`${sem.length === 1 ? '1 equipa não tem' : sem.length + ' equipas não têm'} treinador (${sem.join(', ')}): pode aprovar esses treinos como administrador.`);
    }
    if (!(await this.confirmacao.confirmar({
      titulo: 'Submeter para aprovação?', texto: `Semana de ${this.tituloSemana}.`, detalhes, botaoConfirmar: 'Submeter para aprovação'
    }))) { return; }
    this.aGravar = true;
    this.microCicloService.submeterMicroCiclo(this.mc!.id).subscribe({
      next: (s) => {
        this.aGravar = false;
        this.aplicarSemana(s);
        this.toastr.success('Micro ciclo submetido: os treinadores já podem aprovar os treinos.');
      },
      error: (err) => {
        // 404: servidor anterior à v9 (sem o passo "submeter"); publica como antes, o que deixa os treinos Pendentes
        if (err?.status === 404) {
          this.executar(this.microCicloService.publicarMicroCiclo(this.mc!.id),
            'Micro ciclo publicado (este servidor ainda não tem o passo de aprovação).', 'Não foi possível publicar o micro ciclo.');
          return;
        }
        this.aGravar = false;
        this.toastr.error(mensagemErroGravar(err, 'Não foi possível submeter o micro ciclo.'));
        this.carregar();
      }
    });
  }

  /** Publicar (só com tudo aprovado). */
  async publicar(): Promise<void> {
    if (!this.pronto) { return; }
    if (!(await this.confirmacao.confirmar({
      titulo: 'Publicar o micro ciclo?', texto: `Semana de ${this.tituloSemana}.`,
      detalhes: ['Os atletas convocados são notificados e passam a ver a semana.'], botaoConfirmar: 'Publicar micro ciclo'
    }))) { return; }
    this.publicarCom(undefined, 'Micro ciclo publicado: os atletas foram notificados.');
  }

  /** "Aprovar os N pendentes e publicar" (Z2): tudo numa transação; um treino mudado entretanto não publica nada. */
  async aprovarEPublicar(): Promise<void> {
    const itens = this.pendentesPublicar;
    if (!itens.length || this.rejeitadosPublicar > 0) { return; }
    const porEquipa = new Map<string, number>();
    itens.forEach(t => { const nome = this.nomeItem(t); porEquipa.set(nome, (porEquipa.get(nome) ?? 0) + 1); });
    const detalhes = [...porEquipa.entries()].map(([nome, n]) => `${nome}: ${n}`);
    detalhes.push('Vai aprová-los como administrador, com a convocatória que têm agora.');
    const cancela = this.naoATempoPublicar;
    if (cancela.length) {
      detalhes.push('Serão cancelados (não aprovados a tempo): '
        + cancela.map(t => `${this.nomeItem(t)} ${nomeDia(deYyyymmdd(t.data))} ${t.horaInicio}`).join('; ') + '.');
    }
    detalhes.push('Depois, a semana é publicada e os atletas são notificados.');
    if (!(await this.confirmacao.confirmar({
      titulo: `Aprovar ${itens.length === 1 ? 'o pendente' : 'os ' + itens.length + ' pendentes'} e publicar?`,
      texto: `Semana de ${this.tituloSemana}.`, detalhes, botaoConfirmar: 'Aprovar e publicar'
    }))) { return; }
    this.publicarCom({ aprovarPendentes: true, itens: itens.map(t => ({ id: t.id, versao: t.versao })) },
      `${itens.length === 1 ? '1 treino aprovado' : itens.length + ' treinos aprovados'} e micro ciclo publicado.`);
  }

  private publicarCom(pedido: PedidoPublicar | undefined, ok: string): void {
    this.aGravar = true;
    this.microCicloService.publicarMicroCiclo(this.mc!.id, pedido).subscribe({
      next: (s) => { this.aGravar = false; this.aplicarSemana(s); this.toastr.success(ok); },
      error: (err) => {
        this.aGravar = false;
        // 409: um treino mudou entretanto, há rejeitados ou pendentes; nada foi publicado. Mostra a semana como está.
        this.toastr.error(mensagemErroGravar(err, 'Não foi possível publicar o micro ciclo.') + (err?.status === 409 ? ' Nada foi publicado.' : ''));
        this.carregar();
      }
    });
  }

  /** Cores das equipas e Grupos de eventos: o conteúdo de sempre, aberto a partir de "Mais ações". */
  abrirPainel(tpl: TemplateRef<any>, titulo: string): void {
    this.modalService.open(tpl, { ariaLabelledBy: titulo, size: 'lg', scrollable: true, modalDialogClass: 'modal-fullscreen-sm-down' });
  }

  abrirCancelar(): void {
    this.motivoCancelar = '';
    this.modalService.open(this.tplCancelar, { ariaLabelledBy: 'mc-cancelar-titulo', modalDialogClass: 'modal-fullscreen-sm-down' }).result.then(
      () => this.executar(this.microCicloService.cancelarMicroCiclo(this.mc!.id, this.motivoCancelar.trim()),
        'Micro ciclo cancelado.', 'Não foi possível cancelar o micro ciclo.'),
      () => { });
  }

  /** treinador-ve-rascunho (R13): quantos treinos têm ajustes de treinadores (só o ADMIN recebe ajustadoPor). */
  private get detalhesAjustesRascunho(): string[] | undefined {
    const n = this.todosTreinos.filter(t => t.ajustadoPor?.length).length;
    return n > 0 ? [`${n === 1 ? '1 treino tem' : n + ' treinos têm'} ajustes de treinadores, que se perdem.`] : undefined;
  }

  async eliminar(): Promise<void> {
    if (!(await this.confirmacao.confirmar({
      titulo: 'Apagar o rascunho?', texto: `O micro ciclo de ${this.tituloSemana} e todos os seus treinos são apagados.`,
      detalhes: this.detalhesAjustesRascunho,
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
    // v9: também em Em aprovação (é aí que os treinadores aprovam)
    if (!['PUBLICADO', 'EM_APROVACAO'].includes(this.mc?.estado ?? '') || this.semana?.somenteLeitura || !(this.isAdmin || this.isTreinador)) { return []; }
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
      grupos: this.semana?.grupos ?? [], isAdmin: this.isAdmin,
      // v6: as sessões da semana (campo "Treino principal" e sugestão) e se o backend aceita físicos ligados
      treinos: this.todosTreinos, backendV6: v6(this.semana),
      // Balneários: o catálogo só vem ao ADMIN (null = sem o campo no editor)
      balnearios: this.semana?.balnearios ?? null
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
      detalhes: ['Volta a Em aprovação: depois de aprovado, é preciso publicá-lo de novo.',
        `Voltam a pedir aprovação ${r.voltam} ${r.voltam === 1 ? 'treino' : 'treinos'}.`,
        `${r.ficam === 1 ? 'Fica cancelado 1' : 'Ficam cancelados ' + r.ficam} (cancelados um a um ou que já passaram).`],
      botaoConfirmar: 'Reativar micro ciclo'
    }))) { return; }
    this.executar(this.microCicloService.reativarMicroCiclo(this.mc.id), 'Micro ciclo reativado: voltou a Em aprovação.',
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
    // v6 (R167, X9): mover desloca todos os físicos; a pega de cima só os "antes"; a de baixo os "durante" e "depois"
    const fisicos = this.fisicosDeslocados(t, ev);
    if (typeof fisicos === 'string') { this.toastr.warning(fisicos); return; }
    const mudancasFis = (fisicos ?? []).map((f, i) => ({ f, o: t.fisicos![i] })).filter(x => x.f.horaInicio !== x.o.horaInicio)
      .map(x => `O físico ${intervaloFisico(x.o)} passa para ${intervaloFisico(x.f)}.`);
    if ((consequencia || mudancasFis.length) && !(await this.confirmacao.confirmar({
      titulo: 'Mudar o treino?', texto: `${this.nomeItem(t)} passa para ${quando}.`,
      detalhes: [...mudancasFis, ...(consequencia ? [consequencia] : [])], botaoConfirmar: 'Mudar treino'
    }))) {
      return;
    }
    this.aGravar = true;
    const pedido: TreinoData = { ...t, data: ev.data, horaInicio: ev.horaInicio, horaFim: ev.horaFim };
    if (fisicos) { pedido.fisicos = fisicos; } else { delete pedido.fisicos; } // sem físicos: não mexer (contrato X4)
    // Mostra já o bloco no sítio novo; a resposta (ou o erro) recarrega a semana
    const local = this.semana?.treinos.find(x => x.id === t.id);
    if (local) { Object.assign(local, { data: ev.data, horaInicio: ev.horaInicio, horaFim: ev.horaFim }, fisicos ? { fisicos } : {}); this.montarDias(); }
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

  /**
   * v6 (X9): as horas novas dos físicos ligados depois de mover ou redimensionar o principal; null = não há físicos
   * (ou o backend não é v6) e o pedido não leva `fisicos`; texto = recusa.
   */
  private fisicosDeslocados(t: TreinoData, ev: MudancaTreino): FisicoData[] | null | string {
    if (!v6(this.semana) || !t.fisicos?.length) { return null; }
    const iniAntes = minutos(t.horaInicio);
    const fimAntes = t.horaFim ? minutos(t.horaFim) : iniAntes + 60;
    const iniDepois = minutos(ev.horaInicio);
    const fimDepois = ev.horaFim ? minutos(ev.horaFim) : iniDepois + 60;
    const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
    const novos: FisicoData[] = [];
    for (const f of t.fisicos) {
      const antes = f.posicao === 'ANTES';
      const delta = !ev.borda ? iniDepois - iniAntes : ev.borda === 'ini' ? (antes ? iniDepois - iniAntes : 0) : (antes ? 0 : fimDepois - fimAntes);
      const ini = minutos(f.horaInicio) + delta;
      const fim = f.horaFim ? minutos(f.horaFim) + delta : null;
      if (ini < 0 || (fim ?? ini) > 23 * 60 + 59) { return `O físico ${intervaloFisico(f)} sairia do dia. Mude-o no editor do treino.`; }
      const novo: FisicoData = { ...f, horaInicio: hhmm(ini), horaFim: fim === null ? null : hhmm(fim) };
      if (inicioPassou(ev.data, novo.horaInicio)) { return `O físico das ${novo.horaInicio} ficaria numa hora que já passou.`; }
      novos.push(novo);
    }
    return novos;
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

  /** Quem vê a semana exporta (Q58). Num rascunho só o ADMIN, e o PDF só leva os jogos e o aviso. */
  get podeExportar(): boolean {
    return !!this.semana && (!!this.mc || (this.semana.jogos?.length ?? 0) > 0);
  }

  /**
   * v6.1: o que está visível e como. Abaixo de 768px, a "Lista da semana" e o "Por dia" saem em
   * lista (o "Por dia" só com o dia escolhido); a grelha larga em grelha; o calendário em calendário.
   */
  private vistaPdf(): { modo: ModoPdf; origem: { dia: Dia; itens: ItemDia[] }[] } {
    const v = this.vistaEfetiva;
    const todos = this.dias.map(d => ({ dia: d, itens: d.itens }));
    if (v === 'calendario') { return { modo: 'calendario', origem: todos }; }
    if (!this.estreito) { return { modo: 'grelha', origem: todos }; }
    return { modo: 'lista', origem: this.vistaSemana ? todos : todos.slice(this.diaEscolhido, this.diaEscolhido + 1) };
  }

  /**
   * v9 (Z6, Q148): PDF ou PNG com o mesmo conteúdo; fora de Publicado leva a marca "RASCUNHO" no cabeçalho.
   * O botão, o "A gerar…", os erros e o partilhar/descarregar estão em app-exportar-micro-ciclo; aqui só o modelo.
   */
  opcoesExportar = (formato: FormatoExportar, _ambito: string | null = null, incluirBalnearios = false): OpcoesPdf => {
    // v6.1: o PDF segue a vista e os filtros do ecrã (sem os escrever); leva todos os treinos menos rejeitados e cancelados
    const { modo, origem } = this.vistaPdf();
    // v6.3: o modelo é uma função pura (micro-ciclo-pdf-modelo.ts); os físicos vêm da sessão, com os ligados de reserva
    const m = modeloPdf(origem.map(o => ({ date: o.dia.date, itens: o.itens })), this.semana?.treinos ?? [],
      j => corDaEquipa(j.idEquipa, this.corGuardada(j.idEquipa) ?? j.corEquipa), incluirBalnearios);
    const domingo = somaDias(this.segunda, 6);
    const dd = (x: Date) => `${String(x.getDate()).padStart(2, '0')}/${String(x.getMonth() + 1).padStart(2, '0')}`;
    return {
      titulo: `Micro Ciclo – semana de ${dd(this.segunda)} a ${dd(domingo)}/${domingo.getFullYear()}`,
      modo,
      semAprovados: m.numTreinos === 0,
      dias: m.dias,
      legenda: m.legenda,
      ficheiroData: this.iso(paraYyyymmdd(this.segunda)),
      formato, dividirPorDia: true,
      // fora de Publicado o PDF leva também os treinos por aprovar, por isso marca-se como rascunho
      marca: this.mc && this.mc.estado !== 'PUBLICADO' ? 'RASCUNHO' : undefined
    };
  };
}

function lerOcultarCancelados(): boolean {
  try { return localStorage.getItem(CHAVE_CANCELADOS) === '1'; } catch { return false; }
}

/** P20: sem valor guardado (ou sem acesso ao localStorage), ligado. */
function lerMostrarBalnearios(): boolean {
  try { return localStorage.getItem(CHAVE_BALNEARIOS) !== '0'; } catch { return true; }
}
