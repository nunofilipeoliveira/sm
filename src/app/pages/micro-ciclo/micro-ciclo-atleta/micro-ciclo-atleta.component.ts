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
import { IndisponibilidadesComponent } from '../indisponibilidades/indisponibilidades.component';
import {
  AcaoItem, DiaSemanaAtleta, ItemSemanaAtleta, aReconfirmar, agoraDoAtleta, porConfirmarDe, porResponder, semanaDoAtleta
} from '../semana-atleta/semana-atleta-modelo';
import { OpcoesPdf } from '../../../services/micro-ciclo-pdf.service';
import { AmbitoExportar, ExportarMicroCicloComponent, FormatoExportar } from '../exportar-micro-ciclo/exportar-micro-ciclo.component';
import { modeloPdfAtleta } from '../micro-ciclo-pdf-modelo';

/** D1: o título da página. */
const TITULO = 'A minha semana';
/** T8: dados mais antigos do que isto voltam a ler-se ao voltar à app. */
const VALIDADE_MS = 5 * 60_000;
/** O servidor aceita até 30 itens em confirmarTodos. */
const MAXIMO_CONFIRMAR = 30;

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
  VOU: 'Confirmado', ANULAR: 'Confirmação retirada', NAO_VOU: 'Não vais', CONTINUO: 'Continuas a não ir', AFINAL_VOU: 'Afinal vais'
};

// "A minha semana" do atleta, vista simples (micro-ciclo-atleta-simples): a semana atual ou a seguinte, uma linha de
// ação com "Vou a todos" da semana mostrada, os 7 dias numa só lista e, no fim, o clube, as indisponibilidades e
// "Exportar". A página é dona dos dados das duas semanas e das ações; a agenda e os itens só apresentam (T1).
// Só usa as rotas do atleta (getMicroCicloAtleta, getTreinosAtleta, getJogosAtleta, responderTreino, indicarAusencia, confirmarTodos).
@Component({
  selector: 'app-micro-ciclo-atleta',
  standalone: true,
  imports: [CommonModule, FormsModule, SemanaAtletaComponent, IndisponibilidadesComponent, ExportarMicroCicloComponent],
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
  filtro: Filtro = 'meus';
  primeiraCarga = true;
  aAtualizar = false;
  erro = '';
  erroClube = false;
  nota = '';
  aGravar: { id: number; acao: AcaoItem } | null = null;
  erros: Record<number, string> = {};
  anuncio = '';
  alerta = '';
  /** D7 (§7.6): os dias indisponíveis, preenchido pelo componente das indisponibilidades. */
  indisponiveis: ReadonlySet<number> = new Set();

  // Derivados (montar)
  dias: DiaSemanaAtleta[] = [];
  /** Q2: só os treinos da semana mostrada. */
  porConfirmar: PorConfirmarAtletaData = { total: 0, semana: 0, itens: [] };
  reconfirmar: TreinoAtletaData[] = [];
  resumo = { treinos: 0, jogos: 0, porConfirmar: 0 };
  /** CA13: o que falta responder em cada semana, para a marca do seletor. */
  private pendentes: [number, number] = [0, 0];
  /** Há treinos do atleta na semana e todos têm uma resposta válida. */
  respondeuTudo = false;

  // Exportação (R24): o âmbito escolhe-se no painel de app-exportar-micro-ciclo
  readonly ambitosExportar: AmbitoExportar[] = [{ id: 'minha', texto: 'A minha semana' }, { id: 'clube', texto: 'Semana do clube' }];
  /** Balneários (R26, P15): algum item seu da semana tem balneário; a opção vem ligada e só vale em "A minha semana". */
  get temBalnearios(): boolean {
    return this.dias.some(d => d.itens.some(i => i.doAtleta
      && ((i.meu?.balnearios?.length ?? 0) > 0 || ((i.detalheJogo ?? i.jogo)?.balnearios?.length ?? 0) > 0)));
  }

  // "Vou a todos"
  aConfirmar = false;

  // Formulário "Não vou" (NgbModal, T5)
  @ViewChild('formNaoVou') private formNaoVou!: TemplateRef<unknown>;
  nv: FormNaoVou | null = null;
  private nvRef?: NgbModalRef;
  readonly categorias = CATEGORIAS_AUSENCIA;
  readonly max = MOTIVO_AUSENCIA_MAX;

  private segundaAtual = segundaDe(hoje());
  private nLeitura = 0;
  private aPedirClube: [boolean, boolean] = [false, false];
  /** Q4: sem `dia` no URL, a página escolhe a semana na primeira montagem com os dados das duas. */
  private semanaAuto = false;
  /** O que a página escreveu no URL por último (para não reaplicar o próprio estado). */
  private ultimoUrl = '';
  /** Há URL a escrever depois da próxima montagem (entrada por URL ou escolha automática da semana). */
  private escreverAposMontar = false;

  private sub?: Subscription;
  private relogio?: ReturnType<typeof setInterval>;
  private readonly onVisivel = () => {
    if (document.visibilityState !== 'visible') { return; }
    this.zone.run(() => {
      if (this.verificarSemana()) { return; }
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
    document.addEventListener('visibilitychange', this.onVisivel);
    // T8 / caso 18: a meia-noite de domingo com a app aberta muda a semana atual
    this.relogio = setInterval(() => this.verificarSemana(), 60_000);
    this.sub = this.route.queryParamMap.subscribe(p => this.aplicarUrl(p));
    this.ler(false);
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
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

  /** Ao abrir e em "Tentar de novo". */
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
   * T5: sem `dia` no URL pede-se também o clube da seguinte, para escolher a semana sem saltar no ecrã.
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
    const comClube = [0, 1].map(i => i === this.idx || !!this.semanas[i]?.clube || (i === 1 && this.semanaAuto));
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
        this.escolherSemana();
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

  /**
   * Q4: abre a semana atual; abre a seguinte se a atual já não tiver nada do atleta a decorrer ou por começar e a
   * seguinte estiver publicada. Só na primeira leitura sem `dia` no URL.
   */
  private escolherSemana(): void {
    if (!this.semanaAuto) { return; }
    this.semanaAuto = false;
    const s0 = this.semanas[0];
    const s1 = this.semanas[1];
    if (!s0 || !s1?.clube || s1.clube.publicado === false) { return; }
    const dias0 = semanaDoAtleta(s0.clube, s0.treinos ?? [], s0.segunda, s0.jogos);
    if (agoraDoAtleta([dias0], new Date()) === null) {
      this.idx = 1;
      this.escreverAposMontar = true;
    }
  }

  /** O clube da semana i, a pedido (ao mudar de semana). */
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
    const s = this.semanas[this.idx];
    this.dias = s ? semanaDoAtleta(s.clube, s.treinos ?? [], s.segunda, s.jogos) : [];
    const treinos = s?.treinos ?? [];
    this.porConfirmar = porConfirmarDe(treinos);
    this.reconfirmar = aReconfirmar(treinos);
    this.pendentes = [0, 1].map(i => porConfirmarDe(this.semanas[i]?.treinos ?? []).total) as [number, number];
    const meus = this.dias.flatMap(d => d.itens).filter(i => i.doAtleta);
    this.resumo = {
      treinos: meus.filter(i => i.tipo === 'treino' && !i.cancelado).length,
      jogos: meus.filter(i => i.tipo === 'jogo').length,
      porConfirmar: meus.filter(i => porResponder(i)).length
    };
    const ativos = treinos.filter(t => t.estado !== 'CANCELADO' && !t.emRevisao);
    this.respondeuTudo = ativos.length > 0 && ativos.every(t => !!t.resposta && !t.caducada);
    if (this.escreverAposMontar && s) {
      this.escreverAposMontar = false;
      this.escreverUrl();
    }
  }

  get mostrarSemana(): boolean { return !!this.semanas[this.idx]; }
  get erroParcial(): boolean { return !!this.semanas[this.idx] && this.semanas[this.idx]!.treinos === null; }
  get semMeus(): boolean { return this.publicado && !this.dias.some(d => d.itens.some(i => i.doAtleta)); }

  /** "24–30 nov" ou "30 nov – 6 dez", para o seletor de semana. */
  datasSemana(i: number): string {
    const seg = this.segundaDoIdx(i);
    const dom = somaDias(seg, 6);
    return seg.getMonth() === dom.getMonth() ? `${seg.getDate()}–${formataDiaMes(dom)}` : `${formataDiaMes(seg)} – ${formataDiaMes(dom)}`;
  }

  /** CA13: " · 2 por responder", ou " · por publicar" na seguinte quando ainda não foi publicada. */
  marcaSemana(i: 0 | 1): string {
    if (i === 1 && this.semanas[1]?.clube?.publicado === false) { return ' · por publicar'; }
    const n = this.pendentes[i];
    return n ? ` · ${n} por responder` : '';
  }

  /** F9: "3 treinos e 1 jogo, 2 por responder" (só os do atleta). */
  get resumoTexto(): string {
    const r = this.resumo;
    const t = r.treinos === 1 ? '1 treino' : `${r.treinos} treinos`;
    const j = r.jogos === 1 ? '1 jogo' : `${r.jogos} jogos`;
    return `${t} e ${j}` + (r.porConfirmar ? `, ${r.porConfirmar} por responder` : '');
  }

  // --- URL (T6): só `dia` (a segunda-feira da semana mostrada); `apres`, `filtro` e `vista` antigos apagam-se ------
  private aplicarUrl(p: ParamMap): void {
    const diaTxt = p.get('dia') ?? '';
    const antigos = p.has('apres') || p.has('filtro') || p.has('vista');
    if (diaTxt === this.ultimoUrl && !antigos) { return; }
    this.nota = '';
    this.semanaAuto = false;
    if (/^\d{8}$/.test(diaTxt)) {
      const s = paraYyyymmdd(segundaDe(deYyyymmdd(Number(diaTxt))));
      const i = [0, 1].find(k => paraYyyymmdd(this.segundaDoIdx(k)) === s);
      if (i === undefined) {
        this.idx = 0;
        this.nota = 'Esta notificação é de uma semana que já não podes ver aqui.';
      } else {
        this.idx = i as 0 | 1;
      }
    } else if (!this.semanas[0]) {
      this.semanaAuto = true; // primeira abertura sem `dia`: escolhe-se em escolherSemana
    }
    this.escreverAposMontar = true;
    if (this.semanas[this.idx]) {
      this.garantirClube(this.idx);
      this.montar();
    }
  }

  private escreverUrl(): void {
    const dia = paraYyyymmdd(this.segunda);
    this.ultimoUrl = String(dia);
    this.router.navigate([], {
      relativeTo: this.route, queryParams: { dia, filtro: null, apres: null, vista: null },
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
    this.escreverUrl();
  }

  mudarFiltro(f: Filtro): void { this.filtro = f; }

  /** Q9: a ligação do fim alterna o clube e leva o atleta ao topo da semana. */
  verClube(): void {
    this.mudarFiltro(this.filtro === 'clube' ? 'meus' : 'clube');
    setTimeout(() => document.getElementById('mca-semana')?.scrollIntoView({ block: 'start' }));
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

  /** Substitui o treino que mudou (nada é destruído: a semana, o filtro e o scroll mantêm-se). D6: sem toast. */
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

  // --- "Vou a todos" da semana mostrada (Q1, Q2, T2–T4) ---------------------------------------------------------------
  async confirmarTodosAviso(): Promise<void> {
    const i = this.idx;
    // shortcut: o servidor aceita até 30; o resto fica no botão para o toque seguinte, mudar se houver semanas com mais de 30 treinos
    const itens = this.porConfirmar.itens.slice(0, MAXIMO_CONFIRMAR);
    if (!itens.length || this.aConfirmar) { return; }
    // T3: com um só treino não há modal
    if (itens.length > 1 && !(await this.confirmacao.confirmar({
      titulo: `Confirmar que vais aos ${itens.length} treinos?`,
      texto: 'Ficam confirmados com as horas que vês agora.',
      detalhes: itens.map(x => `${nomeDia(deYyyymmdd(x.data))} ${x.horaInicio}, ${x.nomeEquipa}`),
      botaoConfirmar: 'Confirmar que vou'
    }))) { return; }
    this.aConfirmar = true;
    this.microCicloService.confirmarTodos(this.idJogador, itens.map(x => ({ id: x.id, sessao: x.sessao }))).subscribe({
      next: (r) => {
        this.aConfirmar = false;
        const ok = r?.confirmados?.length ?? 0;
        const falhas = r?.falhas ?? [];
        // T4: cada falha pelo seu motivo
        const mudou = falhas.filter(f => /mudou/i.test(f.motivo ?? ''));
        const fechados = falhas.length - mudou.length;
        const partes = [ok === 1 ? '1 treino confirmado' : `${ok} treinos confirmados`];
        if (mudou.length) {
          partes.push(`${mudou.length === 1 ? '1 mudou' : mudou.length + ' mudaram'} entretanto: vê as horas novas e confirma de novo`);
        }
        if (fechados) {
          partes.push(fechados === 1 ? '1 já não está aberto a resposta' : `${fechados} já não estão abertos a resposta`);
        }
        const texto = partes.join('; ') + '.';
        if (falhas.length) { this.toastr.warning(texto); } else { this.toastr.success(texto); }
        this.avisar('anuncio', texto);
        for (const f of mudou) { this.erros[f.id] = 'O treino mudou entretanto. Vê as horas novas e confirma de novo.'; }
        if (r?.treinos) { this.substituir(r.treinos); }
        // com clube: o item mostra as horas do clube, que também mudaram
        if (!r?.treinos || falhas.length) { this.recarregarSemana(i); }
      },
      error: (err) => {
        this.aConfirmar = false;
        const msg = mensagemErroGravar(err, 'Não foi possível confirmar os treinos. Tenta de novo.');
        this.toastr.error(msg);
        this.avisar('alerta', msg);
        this.recarregarSemana(i);
      }
    });
  }

  /** "Ver": o treino na semana mostrada, com o filtro "Os meus" e o foco no item. */
  verPendente(id: number | undefined): void {
    if (!id) { return; }
    const i = this.semanaDe(id) as 0 | 1;
    if (!this.semanas[i]?.treinos?.some(x => x.id === id)) { return; }
    this.filtro = 'meus';
    if (this.idx !== i) {
      this.idx = i;
      this.garantirClube(i);
      this.montar();
      this.escreverUrl();
    }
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
