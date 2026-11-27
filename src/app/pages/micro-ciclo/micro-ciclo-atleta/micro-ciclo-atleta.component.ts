import { Component, NgZone, OnDestroy, OnInit, TemplateRef, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, ParamMap, Router } from '@angular/router';
import { Observable, Subscription, forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { NgbModal, NgbModalRef } from '@ng-bootstrap/ng-bootstrap';
import { MicroCicloService } from '../../../services/micro-ciclo.service';
import { LoginServiceService } from '../../../services/login-service.service';
import {
  CATEGORIAS_AUSENCIA, CategoriaAusencia, JogoSemanaData, MOTIVO_AUSENCIA_MAX, PorConfirmarAtletaData, SemanaClubeAtletaData,
  TreinoAtletaData
} from '../microCicloData';
import { deYyyymmdd, formataDiaMes, formataSemana, hoje, nomeDia, paraYyyymmdd, segundaDe, somaDias } from '../micro-ciclo-datas';
import { mensagemErroGravar, mensagemErroLista } from '../../administracao/convite-link';
import { ToastrService } from 'ngx-toastr';
import { ConfirmacaoService } from '../../../services/confirmacao.service';
import { SemanaAtletaComponent } from '../semana-atleta/semana-atleta.component';
import { ItemAtletaComponent } from '../item-atleta/item-atleta.component';
import { IndisponibilidadesComponent } from '../indisponibilidades/indisponibilidades.component';
import {
  AcaoItem, AgoraAtleta, DiaSemanaAtleta, ItemSemanaAtleta, aReconfirmar, agoraDoAtleta, contagemRelativa, porConfirmarDe,
  porResponder, semanaDoAtleta
} from '../semana-atleta/semana-atleta-modelo';
import { OpcoesPdf } from '../../../services/micro-ciclo-pdf.service';
import { AmbitoExportar, ExportarMicroCicloComponent, FormatoExportar } from '../exportar-micro-ciclo/exportar-micro-ciclo.component';
import { modeloPdfAtleta } from '../micro-ciclo-pdf-modelo';

/** D1: o título da página. */
const TITULO = 'A minha semana';
/** D3: a grelha de 7 colunas só a partir daqui. */
const GRELHA_MIN = '(min-width: 1200px)';
/** T8: dados mais antigos do que isto voltam a ler-se ao voltar à app. */
const VALIDADE_MS = 5 * 60_000;
const CHAVE_APRES = 'mca-apres';

type Apres = 'dia' | 'semana';
type Filtro = 'meus' | 'clube';

interface DadosSemana {
  segunda: Date;
  /** null = ainda não pedido (a outra semana) ou falhou a leitura dessa semana. */
  clube: SemanaClubeAtletaData | null;
  /** null = erro na leitura (erro parcial, P7). */
  treinos: TreinoAtletaData[] | null;
  jogos: JogoSemanaData[];
  lidoEm: number;
}

interface FormNaoVou { t: TreinoAtletaData; categoria: CategoriaAusencia | null; motivo: string; erro: string; }

const ANUNCIO: Record<AcaoItem, string> = {
  VOU: 'Confirmado', ANULAR: 'Confirmação anulada', NAO_VOU: 'Não vais', CONTINUO: 'Continuas a não ir', AFINAL_VOU: 'Afinal vais'
};

// "A minha semana" do atleta (redesenho do Micro Ciclo do atleta, 02-desenho §7.4). Um só ecrã: Agora, Pendentes,
// a semana (filtro "Os meus / Clube" e apresentação "Dia / Semana", grelha a ≥ 1200px) e Exportar.
// A página é dona dos dados das duas semanas e das ações; a agenda e os itens só apresentam (T1).
// Só usa as rotas do atleta (getMicroCicloAtleta, getTreinosAtleta, getJogosAtleta, responderTreino, indicarAusencia, confirmarTodos).
@Component({
  selector: 'app-micro-ciclo-atleta',
  standalone: true,
  imports: [CommonModule, FormsModule, SemanaAtletaComponent, ItemAtletaComponent, IndisponibilidadesComponent, ExportarMicroCicloComponent],
  templateUrl: './micro-ciclo-atleta.component.html',
  styleUrls: ['./micro-ciclo-atleta.component.scss']
})
export class MicroCicloAtletaComponent implements OnInit, OnDestroy {
  readonly TITULO = TITULO;
  readonly idJogador: number;
  private readonly nomeAtleta: string;

  // Estado
  semanas: [DadosSemana | null, DadosSemana | null] = [null, null]; // 0 = atual, 1 = seguinte (D4)
  idx: 0 | 1 = 0;
  diaIdx = 0;
  filtro: Filtro = 'meus';
  private filtroEscolhido = false;
  apres: Apres = 'dia';
  grelha = false;
  primeiraCarga = true;
  aAtualizar = false;
  erro = '';
  erroClube = false;
  nota = '';
  aGravar: { id: number; acao: AcaoItem } | null = null;
  erros: Record<number, string> = {};
  anuncio = '';
  alerta = '';
  /** D7 (§7.6): os dias indisponíveis, preenchido pelo componente das indisponibilidades (noutra tarefa). */
  indisponiveis: ReadonlySet<number> = new Set();

  // Derivados (montar)
  dias: DiaSemanaAtleta[] = [];
  agora: AgoraAtleta | null = null;
  porConfirmar: PorConfirmarAtletaData = { total: 0, semana: 0, itens: [] };
  reconfirmar: TreinoAtletaData[] = [];
  resumo = { treinos: 0, jogos: 0, porConfirmar: 0 };
  private agoraTs = new Date();

  // Exportação (R24): o âmbito escolhe-se no painel de app-exportar-micro-ciclo
  readonly ambitosExportar: AmbitoExportar[] = [{ id: 'minha', texto: 'A minha semana' }, { id: 'clube', texto: 'Semana do clube' }];
  /** Balneários (R26, P15): algum item seu da semana tem balneário; a opção vem ligada e só vale em "A minha semana". */
  get temBalnearios(): boolean {
    return this.dias.some(d => d.itens.some(i => i.doAtleta
      && ((i.meu?.balnearios?.length ?? 0) > 0 || ((i.detalheJogo ?? i.jogo)?.balnearios?.length ?? 0) > 0)));
  }

  // "Confirmar todos"
  aConfirmar = false;

  // Formulário "Não vou" e detalhe da grelha (NgbModal, T5)
  @ViewChild('formNaoVou') private formNaoVou!: TemplateRef<unknown>;
  @ViewChild('detalhe') private detalhe!: TemplateRef<unknown>;
  nv: FormNaoVou | null = null;
  private nvRef?: NgbModalRef;
  detalheChave: string | null = null;
  readonly categorias = CATEGORIAS_AUSENCIA;
  readonly max = MOTIVO_AUSENCIA_MAX;

  private segundaAtual = segundaDe(hoje());
  private nLeitura = 0;
  private aPedirClube: [boolean, boolean] = [false, false];
  private clubeAuto = false;
  /** O que a página escreveu no URL por último (para não reaplicar o próprio estado). */
  private ultimoUrl = '';
  private entrada: { data: number | null; exato: boolean; scroll: boolean } | null = null;

  private sub?: Subscription;
  private mqGrelha?: MediaQueryList;
  private relogio?: ReturnType<typeof setInterval>;
  private readonly onMq = (e: MediaQueryListEvent) => this.zone.run(() => { this.grelha = e.matches; });
  private readonly onVisivel = () => {
    if (document.visibilityState !== 'visible') { return; }
    this.zone.run(() => {
      if (this.verificarSemana()) { return; }
      this.agoraTs = new Date();
      this.montar();
      const lido = Math.min(...this.semanas.map(s => s?.lidoEm ?? 0));
      if (Date.now() - lido >= VALIDADE_MS) { this.atualizar(); }
    });
  };

  constructor(private route: ActivatedRoute, private router: Router, private microCicloService: MicroCicloService,
    loginService: LoginServiceService, private zone: NgZone, private confirmacao: ConfirmacaoService, private toastr: ToastrService,
    private modal: NgbModal) {
    const login = loginService.getLoginData();
    this.idJogador = Number(login?.idJogador ?? 0);
    this.nomeAtleta = login?.nome || '';
  }

  ngOnInit(): void {
    this.mqGrelha = window.matchMedia(GRELHA_MIN);
    this.grelha = this.mqGrelha.matches;
    this.mqGrelha.addEventListener('change', this.onMq);
    document.addEventListener('visibilitychange', this.onVisivel);
    // T8: recalcula o "Agora" a cada minuto, sem pedidos
    this.relogio = setInterval(() => {
      if (this.verificarSemana()) { return; }
      this.agoraTs = new Date();
      this.montar();
    }, 60_000);
    this.sub = this.route.queryParamMap.subscribe(p => this.aplicarUrl(p));
    this.ler(false);
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
    this.mqGrelha?.removeEventListener('change', this.onMq);
    document.removeEventListener('visibilitychange', this.onVisivel);
    if (this.relogio) { clearInterval(this.relogio); }
    this.nvRef?.dismiss();
  }

  // --- Leituras -----------------------------------------------------------------------------------------------
  private segundaDoIdx(i: number): Date { return somaDias(this.segundaAtual, 7 * i); }
  get segunda(): Date { return this.segundaDoIdx(this.idx); }
  get clube(): SemanaClubeAtletaData | null { return this.semanas[this.idx]?.clube ?? null; }
  get publicado(): boolean { return !!this.clube && this.clube.publicado !== false; }
  get tituloSemana(): string { return formataSemana(this.segunda); }

  private treinosDe(data: number): Observable<TreinoAtletaData[] | null> {
    return this.microCicloService.getTreinosAtleta(this.idJogador, data).pipe(catchError(() => of(null)));
  }
  private jogosDe(data: number): Observable<JogoSemanaData[]> {
    return this.microCicloService.getJogosAtleta(this.idJogador, data).pipe(catchError(() => of([] as JogoSemanaData[])));
  }

  /** Ao abrir e em "Tentar de novo": os 5 pedidos de §1.3. */
  carregar(): void {
    this.primeiraCarga = true;
    this.ler(false);
  }

  /** Silencioso: volta a ler o que está carregado e mantém o conteúdo. */
  atualizar(): void {
    if (this.aAtualizar || this.primeiraCarga) { return; }
    this.ler(true);
  }

  /**
   * O clube da semana mostrada (sem catchError: o erro é total), os treinos e os jogos das duas semanas.
   * Q1 (fallback): para carregar a outra semana só depois, dividir este forkJoin em dois.
   */
  private ler(silencioso: boolean): void {
    if (!(this.idJogador > 0)) {
      this.primeiraCarga = false;
      this.erro = 'Não foi possível identificar o teu perfil de atleta.';
      return;
    }
    this.segundaAtual = segundaDe(hoje());
    const seg = [this.segundaDoIdx(0), this.segundaDoIdx(1)];
    const datas = seg.map(paraYyyymmdd);
    const comClube = [0, 1].map(i => i === this.idx || !!this.semanas[i]?.clube);
    const clube = (i: number): Observable<SemanaClubeAtletaData | null> => {
      if (!comClube[i]) { return of(null); }
      const o = this.microCicloService.getMicroCicloAtleta(this.idJogador, datas[i]);
      return i === this.idx ? o : o.pipe(catchError(() => of(null)));
    };
    const n = ++this.nLeitura;
    if (silencioso) { this.aAtualizar = true; } else { this.erro = ''; }
    forkJoin({
      c0: clube(0), c1: clube(1),
      t0: this.treinosDe(datas[0]), t1: this.treinosDe(datas[1]),
      j0: this.jogosDe(datas[0]), j1: this.jogosDe(datas[1])
    }).subscribe({
      next: (r) => {
        if (n !== this.nLeitura) { return; } // resposta de uma leitura anterior
        const agora = Date.now();
        this.semanas = [
          { segunda: seg[0], clube: r.c0, treinos: r.t0, jogos: r.j0 ?? [], lidoEm: agora },
          { segunda: seg[1], clube: r.c1, treinos: r.t1, jogos: r.j1 ?? [], lidoEm: agora }
        ];
        this.primeiraCarga = false;
        this.aAtualizar = false;
        this.erro = '';
        this.erroClube = false;
        this.clubeAuto = false;
        this.agoraTs = new Date();
        this.montar();
      },
      error: (err) => {
        if (n !== this.nLeitura) { return; }
        console.error('MicroCicloAtleta | ler | erro', err);
        this.aAtualizar = false;
        if (silencioso && this.semanas[this.idx]) { return; } // mantém o conteúdo
        this.primeiraCarga = false;
        this.semanas = [null, null];
        this.montar();
        this.erro = navigator.onLine === false ? 'Sem ligação. Liga-te à internet e tenta de novo.'
          : mensagemErroLista(err, 'Não foi possível ver a semana do clube.', 'Não foi possível carregar a semana.');
      }
    });
  }

  /** O clube da semana i, a pedido (ao mudar de semana, ou para saber se a seguinte está publicada, R8). */
  garantirClube(i: 0 | 1): void {
    const s = this.semanas[i];
    if (!s || s.clube || this.aPedirClube[i]) { return; }
    this.aPedirClube[i] = true;
    if (i === this.idx) { this.erroClube = false; }
    const t = s.segunda.getTime();
    this.microCicloService.getMicroCicloAtleta(this.idJogador, paraYyyymmdd(s.segunda)).subscribe({
      next: (c) => {
        this.aPedirClube[i] = false;
        const atual = this.semanas[i];
        if (!atual || atual.segunda.getTime() !== t) { return; }
        this.semanas[i] = { ...atual, clube: c };
        this.montar();
      },
      error: (err) => {
        console.error('MicroCicloAtleta | garantirClube | erro', err);
        this.aPedirClube[i] = false;
        if (i === this.idx) { this.erroClube = true; }
      }
    });
  }

  /** O clube (se carregado) e os treinos da semana i: no 409, quando a resposta vem null e no erro parcial. */
  recarregarSemana(i: number, comClube = true): void {
    const s = this.semanas[i];
    if (!s) { return; }
    const data = paraYyyymmdd(s.segunda);
    const t = s.segunda.getTime();
    this.aAtualizar = true;
    forkJoin({
      c: comClube && s.clube
        ? this.microCicloService.getMicroCicloAtleta(this.idJogador, data).pipe(catchError(() => of(s.clube)))
        : of(s.clube),
      t: this.treinosDe(data)
    }).subscribe((r) => {
      this.aAtualizar = false;
      const atual = this.semanas[i];
      if (!atual || atual.segunda.getTime() !== t) { return; }
      this.semanas[i] = { ...atual, clube: r.c, treinos: r.t ?? atual.treinos, lidoEm: Date.now() };
      this.montar();
    });
  }

  /** Caso 12: a semana atual mudou (meia-noite de domingo com a app aberta). */
  private verificarSemana(): boolean {
    if (paraYyyymmdd(segundaDe(hoje())) === paraYyyymmdd(this.segundaAtual)) { return false; }
    this.idx = 0;
    this.semanas = [null, null];
    this.carregar();
    return true;
  }

  // --- Valores derivados (sem pedidos) --------------------------------------------------------------------------
  private montar(): void {
    const semanasDias = [0, 1].map(i => {
      const s = this.semanas[i];
      return s ? semanaDoAtleta(s.clube, s.treinos ?? [], s.segunda, s.jogos) : [];
    });
    this.dias = semanasDias[this.idx];
    this.agora = agoraDoAtleta(semanasDias, this.agoraTs);
    const treinos = this.semanas.flatMap(s => s?.treinos ?? []);
    this.porConfirmar = porConfirmarDe(treinos);
    this.reconfirmar = aReconfirmar(treinos);
    const meus = this.dias.flatMap(d => d.itens).filter(i => i.doAtleta);
    this.resumo = {
      treinos: meus.filter(i => i.tipo === 'treino' && !i.cancelado).length,
      jogos: meus.filter(i => i.tipo === 'jogo').length,
      porConfirmar: meus.filter(i => porResponder(i)).length
    };
    // MC-Q144: "Os meus" por omissão quando o atleta tem itens na semana (até o escolher)
    if (!this.filtroEscolhido && this.semanas[this.idx]) { this.filtro = meus.length ? 'meus' : 'clube'; }
    // R8: sem "Agora" na semana atual, é preciso saber se a seguinte está publicada
    if (!this.agora && this.semanas[1] && !this.semanas[1].clube && !this.clubeAuto) {
      this.clubeAuto = true;
      this.garantirClube(1);
    }
    this.resolverEntrada();
  }

  /** O dia por omissão (R21): hoje na semana atual, senão o primeiro com itens do atleta, senão segunda-feira. */
  private diaPorOmissao(): number {
    const h = paraYyyymmdd(hoje());
    const iHoje = this.dias.findIndex(d => d.data === h);
    const iMeu = this.dias.findIndex(d => d.itens.some(i => i.doAtleta));
    return iHoje >= 0 ? iHoje : Math.max(0, iMeu);
  }

  private resolverEntrada(): void {
    const e = this.entrada;
    if (!e || !this.semanas[this.idx]) { return; }
    this.entrada = null;
    this.diaIdx = e.exato && e.data ? (deYyyymmdd(e.data).getDay() + 6) % 7 : this.diaPorOmissao();
    // Só na semana seguinte: na atual, o topo (o "Agora" e a lista a partir de hoje) já é o que interessa, e os dias
    // que já passaram estão recolhidos na lista
    if (e.scroll && e.data && this.idx === 1 && (this.apres === 'semana' || this.grelha)) {
      const id = 'mca-dia-' + e.data;
      setTimeout(() => document.getElementById(id)?.scrollIntoView({ block: 'start' }));
    }
    this.escreverUrl();
  }

  get mostrarSemana(): boolean { return !!this.semanas[this.idx]; }
  get erroParcial(): boolean { return !!this.semanas[this.idx] && this.semanas[this.idx]!.treinos === null; }
  get semMeus(): boolean { return this.publicado && !this.dias.some(d => d.itens.some(i => i.doAtleta)); }
  get apresAgenda(): 'dia' | 'semana' | 'grelha' { return this.grelha ? 'grelha' : this.apres; }
  get podeAnterior(): boolean { return !(this.idx === 0 && this.diaIdx === 0); }
  get podeSeguinte(): boolean { return !(this.idx === 1 && this.diaIdx === 6); }
  get seguinteNaoPublicada(): boolean { return this.semanas[1]?.clube?.publicado === false; }

  // --- "Agora" ----------------------------------------------------------------------------------------------------
  get agoraEtiqueta(): string {
    const a = this.agora;
    if (!a) { return ''; }
    if (a.modo === 'A_DECORRER') { return 'A decorrer'; }
    if (a.modo === 'HOJE') { return 'Hoje'; }
    const d = deYyyymmdd(a.item.data);
    if (a.item.data === paraYyyymmdd(somaDias(hoje(), 1))) { return 'Amanhã'; }
    const nome = nomeDia(d);
    return `${nome.charAt(0).toUpperCase()}${nome.slice(1)}, ${formataDiaMes(d)}`;
  }
  get agoraContagem(): string | null { return this.agora ? contagemRelativa(this.agora, this.agoraTs) : null; }
  /** O título do "Agora": "Hoje, daqui a 2 h", "A decorrer", "Amanhã", "Quinta, 27 nov". */
  get agoraTitulo(): string {
    const c = this.agoraContagem;
    return this.agoraEtiqueta + (c ? `, ${c}` : '');
  }

  /** "24–30 nov" ou "30 nov – 6 dez", para o seletor de semana. */
  datasSemana(i: number): string {
    const seg = this.segundaDoIdx(i);
    const dom = somaDias(seg, 6);
    return seg.getMonth() === dom.getMonth() ? `${seg.getDate()}–${formataDiaMes(dom)}` : `${formataDiaMes(seg)} – ${formataDiaMes(dom)}`;
  }

  /** F9: "3 treinos e 1 jogo, 2 por responder" (só os do atleta). */
  get resumoTexto(): string {
    const r = this.resumo;
    const t = r.treinos === 1 ? '1 treino' : `${r.treinos} treinos`;
    const j = r.jogos === 1 ? '1 jogo' : `${r.jogos} jogos`;
    return `${t} e ${j}` + (r.porConfirmar ? `, ${r.porConfirmar} por responder` : '');
  }
  get agoraClube(): SemanaClubeAtletaData | null {
    const a = this.agora;
    if (!a) { return null; }
    const s = this.semanas.find(x => !!x && paraYyyymmdd(x.segunda) === paraYyyymmdd(segundaDe(deYyyymmdd(a.item.data))));
    return s?.clube ?? null;
  }
  gravarDe(i: ItemSemanaAtleta): AcaoItem | null { return i.meu && this.aGravar?.id === i.meu.id ? this.aGravar.acao : null; }
  erroDe(i: ItemSemanaAtleta): string | null { return i.meu ? (this.erros[i.meu.id] ?? null) : null; }

  // --- URL (T4) -------------------------------------------------------------------------------------------------
  private chaveUrl(dia: unknown, filtro: unknown, apres: unknown, vista: unknown): string {
    return [dia, filtro, apres, vista].map(v => v ?? '').join('|');
  }

  private aplicarUrl(p: ParamMap): void {
    if (this.chaveUrl(p.get('dia'), p.get('filtro'), p.get('apres'), p.get('vista')) === this.ultimoUrl) { return; }
    const vista = p.get('vista');
    const filtro = p.get('filtro');
    if (vista !== null) {
      // Entrada pelas notificações ou por um link antigo: ?vista=meus → "Os meus" + "Semana"; o resto, por omissão
      if (vista === 'meus') { this.filtro = 'meus'; this.filtroEscolhido = true; this.apres = 'semana'; }
      else { this.filtroEscolhido = false; this.apres = this.apresInicial(null); }
    } else {
      if (filtro === 'meus' || filtro === 'clube') { this.filtro = filtro; this.filtroEscolhido = true; }
      this.apres = this.apresInicial(p.get('apres'));
    }
    this.nota = '';
    const diaTxt = p.get('dia') ?? '';
    let data: number | null = null;
    if (/^\d{8}$/.test(diaTxt)) {
      const d = Number(diaTxt);
      const s = paraYyyymmdd(segundaDe(deYyyymmdd(d)));
      const i = [0, 1].find(k => paraYyyymmdd(this.segundaDoIdx(k)) === s);
      if (i === undefined) {
        this.idx = 0;
        this.nota = 'Esta notificação é de uma semana que já não podes ver aqui.';
      } else {
        this.idx = i as 0 | 1;
        data = d;
      }
    }
    // Com vista é uma entrada (R21: hoje ou o primeiro dia com itens); sem vista, o dia exato escolhido pelo atleta
    this.entrada = { data, exato: vista === null && data !== null, scroll: vista !== null && data !== null };
    if (this.semanas[this.idx]) {
      this.garantirClube(this.idx);
      this.montar();
    }
  }

  /** D3: URL, depois a escolha desta sessão, depois o tamanho do ecrã. */
  private apresInicial(url: string | null): Apres {
    if (url === 'dia' || url === 'semana') { return url; }
    let guardada: string | null = null;
    try { guardada = sessionStorage.getItem(CHAVE_APRES); } catch { guardada = null; }
    if (guardada === 'dia' || guardada === 'semana') { return guardada; }
    // Reformulação v2 (altera D3): a lista é a apresentação inicial em todos os ecrãs; hoje e o que vem a seguir
    // leem-se de uma vez, sem tocar na barra de dias. "Por dia" continua a um toque.
    return 'semana';
  }

  private escreverUrl(): void {
    const dia = this.dias[this.diaIdx]?.data ?? null;
    const filtro = this.filtroEscolhido ? this.filtro : null;
    this.ultimoUrl = this.chaveUrl(dia, filtro, this.apres, null);
    try { sessionStorage.setItem(CHAVE_APRES, this.apres); } catch { /* sem sessionStorage: fica só no URL */ }
    this.router.navigate([], {
      relativeTo: this.route, queryParams: { dia, filtro, apres: this.apres, vista: null },
      queryParamsHandling: 'merge', replaceUrl: true
    });
  }

  // --- Navegação ------------------------------------------------------------------------------------------------
  mudarSemana(i: 0 | 1): void {
    if (this.idx === i) { return; }
    this.idx = i;
    this.nota = '';
    this.garantirClube(i);
    this.montar();
    this.diaIdx = this.diaPorOmissao();
    this.escreverUrl();
  }

  /** Vindo da agenda: 7 com a semana atual passa à seguinte; -1 com a seguinte volta à atual; sem dar a volta (P9). */
  mudarDia(n: number): void {
    if (n > 6) {
      if (this.idx === 1) { return; }
      this.idx = 1;
      this.diaIdx = 0;
      this.garantirClube(1);
    } else if (n < 0) {
      if (this.idx === 0) { return; }
      this.idx = 0;
      this.diaIdx = 6;
    } else {
      this.diaIdx = n;
    }
    this.montar();
    this.escreverUrl();
  }

  mudarFiltro(f: Filtro): void {
    this.filtro = f;
    this.filtroEscolhido = true;
    this.escreverUrl();
  }

  mudarApres(a: Apres): void {
    this.apres = a;
    this.escreverUrl();
  }

  // --- Ações (T1) --------------------------------------------------------------------------------------------------
  acao(e: { acao: AcaoItem; item: ItemSemanaAtleta; origem: HTMLElement }): void {
    const t = e.item.meu;
    if (!t || this.aGravar) { return; }
    switch (e.acao) {
      case 'NAO_VOU': this.abrirNaoVou(t, e.origem); break;
      case 'VOU':
      case 'ANULAR':
        this.gravar(t, e.acao, this.microCicloService.responderTreino(t.id, e.acao, e.acao === 'VOU' ? (t.sessao ?? null) : null));
        break;
      case 'AFINAL_VOU': this.gravar(t, e.acao, this.microCicloService.indicarAusencia(t.id, 'ANULAR', t.versao)); break;
      case 'CONTINUO': this.gravar(t, e.acao, this.microCicloService.indicarAusencia(t.id, 'CONFIRMAR', t.versao)); break;
    }
  }

  private semanaDe(id: number): number {
    const i = this.semanas.findIndex(s => !!s?.treinos?.some(t => t.id === id));
    return i >= 0 ? i : this.idx;
  }

  private gravar(t: TreinoAtletaData, acao: AcaoItem, pedido: Observable<TreinoAtletaData>, fim?: (erro: string | null) => void): void {
    this.aGravar = { id: t.id, acao };
    delete this.erros[t.id]; // só o erro deste item (caso 10)
    pedido.subscribe({
      next: (novo) => {
        this.aGravar = null;
        this.aposResposta(novo, t, acao);
        fim?.(null);
      },
      error: (err) => {
        console.error('MicroCicloAtleta | gravar | erro', err);
        this.aGravar = null;
        const msg = err?.status === 409 && /mudou/i.test(err?.error?.message ?? '')
          ? 'O treino mudou entretanto. Vê as horas novas e confirma de novo.'
          : mensagemErroGravar(err, err?.status === 409 ? 'Já não é possível responder a este treino.' : 'Não foi possível gravar. Tenta de novo.');
        this.erros[t.id] = msg;
        this.avisar('alerta', msg);
        // 409: mostra o treino como está agora; o erro fica, porque está na página (P4)
        if (err?.status === 409) { this.recarregarSemana(this.semanaDe(t.id)); }
        fim?.(msg);
      }
    });
  }

  /** Substitui o treino que mudou (nada é destruído: o dia, o filtro e o scroll mantêm-se). D6: sem toast. */
  private aposResposta(novo: TreinoAtletaData | null, t: TreinoAtletaData, acao: AcaoItem): void {
    const i = this.semanaDe(t.id);
    if (novo) {
      this.substituir([novo]);
    } else {
      this.recarregarSemana(i); // deixou de estar visível
    }
    this.avisar('anuncio', `${ANUNCIO[acao]}: ${t.nomeEquipa}, ${nomeDia(deYyyymmdd(t.data))} ${t.horaInicio}`);
  }

  private substituir(novos: TreinoAtletaData[]): void {
    for (const novo of novos) {
      for (const s of this.semanas) {
        const k = s?.treinos?.findIndex(x => x.id === novo.id) ?? -1;
        if (s?.treinos && k >= 0) { s.treinos = s.treinos.map((x, j) => j === k ? novo : x); }
      }
    }
    this.montar();
  }

  /** Uma só região viva para cada tipo (T6): esvazia e volta a escrever, para repetir o mesmo texto. */
  private avisar(regiao: 'anuncio' | 'alerta', texto: string): void {
    this[regiao] = '';
    setTimeout(() => { this[regiao] = texto; }, 50);
  }

  // --- "Não vou" (R14): um só formulário para todos os pontos de entrada -------------------------------------------
  private abrirNaoVou(t: TreinoAtletaData, origem: HTMLElement): void {
    this.nv = { t, categoria: null, motivo: '', erro: '' };
    const ref = this.modal.open(this.formNaoVou, { modalDialogClass: 'modal-fullscreen-sm-down', ariaLabelledBy: 'mca-nv-titulo' });
    this.nvRef = ref;
    setTimeout(() => (document.querySelector('.mca-nv input[type="radio"]') as HTMLElement | null)?.focus());
    const fim = () => { this.nv = null; this.nvRef = undefined; setTimeout(() => origem?.focus?.()); };
    ref.result.then(fim, fim);
  }

  get nvTitulo(): string {
    const t = this.nv?.t;
    return t ? `Não vais a ${t.nomeEquipa}, ${nomeDia(deYyyymmdd(t.data))} ${t.horaInicio}?` : '';
  }

  get nvValido(): boolean {
    const f = this.nv;
    return !!f && !!f.categoria && f.motivo.length <= this.max && (f.categoria !== 'OUTRO' || f.motivo.trim().length > 0);
  }

  confirmarNaoVou(): void {
    const f = this.nv;
    if (!f || !this.nvValido || this.aGravar) { return; }
    f.erro = '';
    this.gravar(f.t, 'NAO_VOU', this.microCicloService.indicarAusencia(f.t.id, 'INDICAR', f.t.versao, f.categoria, f.motivo.trim() || null),
      (erro) => { if (erro) { f.erro = erro; } else { this.nvRef?.close(); } });
  }

  // --- Detalhe da grelha (≥ 1200px) ----------------------------------------------------------------------------------
  abrirItem(item: ItemSemanaAtleta): void {
    this.detalheChave = item.chave;
    const origem = document.activeElement as HTMLElement | null;
    const ref = this.modal.open(this.detalhe, { ariaLabelledBy: 'mca-det-titulo' });
    const fim = () => { this.detalheChave = null; setTimeout(() => origem?.focus?.()); };
    ref.result.then(fim, fim);
  }

  /** O item do detalhe, sempre o atual (os itens são recriados a cada montar). */
  get itemDetalhe(): ItemSemanaAtleta | null {
    if (!this.detalheChave) { return null; }
    return this.dias.flatMap(d => d.itens).find(i => i.chave === this.detalheChave) ?? null;
  }
  diaDe(i: ItemSemanaAtleta): string {
    const d = deYyyymmdd(i.data);
    return `${nomeDia(d)}, ${d.getDate()}/${d.getMonth() + 1}`;
  }

  // --- Pendentes (R11) ---------------------------------------------------------------------------------------------
  async confirmarTodosAviso(): Promise<void> {
    const itens = this.porConfirmar.itens;
    if (!itens.length || this.aConfirmar) { return; }
    if (!(await this.confirmacao.confirmar({
      titulo: itens.length === 1 ? 'Confirmar que vais a 1 treino?' : `Confirmar que vais aos ${itens.length} treinos?`,
      texto: 'Ficam confirmados com as horas que vês agora.',
      detalhes: itens.map(i => `${nomeDia(deYyyymmdd(i.data))} ${i.horaInicio}, ${i.nomeEquipa}`),
      botaoConfirmar: 'Confirmar que vou'
    }))) { return; }
    this.aConfirmar = true;
    this.microCicloService.confirmarTodos(this.idJogador, itens.map(i => ({ id: i.id, sessao: i.sessao }))).subscribe({
      next: (r) => {
        this.aConfirmar = false;
        const ok = r?.confirmados?.length ?? 0;
        const mudaram = (r?.falhas ?? []).length;
        const texto = `${ok === 1 ? '1 treino confirmado' : ok + ' treinos confirmados'}`
          + (mudaram ? `; ${mudaram === 1 ? '1 mudou' : mudaram + ' mudaram'} entretanto: vê as horas novas e confirma de novo.` : '.');
        if (mudaram) { this.toastr.warning(texto); } else { this.toastr.success(texto); }
        if (r?.treinos) { this.substituir(r.treinos); }
        if (!r?.treinos || mudaram) { this.recarregarSemana(0, false); this.recarregarSemana(1, false); }
      },
      error: (err) => {
        this.aConfirmar = false;
        this.toastr.error(mensagemErroGravar(err, 'Não foi possível confirmar os treinos. Tenta de novo.'));
        this.recarregarSemana(0, false);
        this.recarregarSemana(1, false);
      }
    });
  }

  /** "Ver": a semana e o dia do treino, com o filtro "Os meus" e o foco no item. */
  verPendente(id: number | undefined): void {
    if (!id) { return; }
    const i = this.semanaDe(id) as 0 | 1;
    const t = this.semanas[i]?.treinos?.find(x => x.id === id);
    if (!t) { return; }
    this.filtro = 'meus';
    this.filtroEscolhido = true;
    this.idx = i;
    this.diaIdx = (deYyyymmdd(t.data).getDay() + 6) % 7;
    this.garantirClube(i);
    this.montar();
    this.escreverUrl();
    setTimeout(() => document.getElementById('mca-item-t' + id)?.focus());
  }

  // --- Exportação (Z7–Z9): "A minha semana" ou a "Semana do clube", em PDF ou PNG ---------------------------
  // O botão, o "A gerar…", os erros e o partilhar/descarregar estão em app-exportar-micro-ciclo; aqui só o modelo.
  opcoesExportar = (formato: FormatoExportar, ambitoEscolhido: string | null, incluirBalnearios = false): OpcoesPdf => {
    const ambito: 'minha' | 'clube' = ambitoEscolhido === 'clube' ? 'clube' : 'minha';
    const segunda = this.segunda;
    const m = modeloPdfAtleta(this.dias, ambito, this.clube, incluirBalnearios);
    const domingo = somaDias(segunda, 6);
    const dd = (x: Date) => `${String(x.getDate()).padStart(2, '0')}/${String(x.getMonth() + 1).padStart(2, '0')}`;
    const quando = `${dd(segunda)} a ${dd(domingo)}/${domingo.getFullYear()}`;
    const minha = ambito === 'minha';
    return {
      titulo: `${minha ? 'A minha semana' : 'Semana do clube'} – ${quando}`,
      modo: 'lista', semAprovados: m.numTreinos === 0, dias: m.dias, legenda: m.legenda,
      ficheiroData: `${segunda.getFullYear()}-${String(segunda.getMonth() + 1).padStart(2, '0')}-${String(segunda.getDate()).padStart(2, '0')}`,
      nomeFicheiro: `${minha ? 'a-minha-semana' : 'semana-do-clube'}_${paraYyyymmdd(segunda)}`,
      formato, subtitulo: minha && this.nomeAtleta ? this.nomeAtleta : undefined,
      dividirPorDia: !minha // Z8: "A minha semana" é sempre uma imagem
    };
  };
}
