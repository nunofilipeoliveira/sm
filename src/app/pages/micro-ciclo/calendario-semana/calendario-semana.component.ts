import {
  AfterViewInit, Component, ElementRef, EventEmitter, HostListener, Input, OnChanges, Output, QueryList, SimpleChanges,
  ViewChild, ViewChildren
} from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  DURACAO_JOGO_MIN, ForaDoPlanoData, ICONE_ESTADO, JogoSemanaData, SIMBOLO_CLUBE_OMISSAO, TEXTO_ESTADO, TreinoData,
  ChaveOrdem, chaveFora, chaveJogo, chaveTreino, comparaItens, corDaEquipa, ehEvento, equipaJogo, simboloClube,
  textoCasaFora, textoTipo, contrasteDe, tomEscuro, ehLigado, FisicoData, intervaloFisico, fisicosAntes, fisicosDepois, contagemFisico, ninguemFaz, rotuloContagem,
  textoBalnearios, textoBalneariosJogo
} from '../microCicloData';
import { inicioPassou, intervalo, minutos } from '../micro-ciclo-datas';

/** O que o calendário precisa de cada dia (o Dia do micro-ciclo.component cumpre esta forma). */
export interface DiaCalendario {
  data: number;
  date: Date;
  nome: string;
  abrev: string;
  diaMes: string;
  hoje: boolean;
  passado: boolean;
  treinos: TreinoData[];
  fora: ForaDoPlanoData[];
  jogos?: JogoSemanaData[];
}

/** v6 (X9): borda = a pega usada no redimensionar (sem borda = mover). */
export interface MudancaTreino { treino: TreinoData; data: number; horaInicio: string; horaFim: string | null; borda?: 'ini' | 'fim'; }
export interface NovoIntervalo { data: number; horaInicio: string; horaFim: string; }

interface Bloco {
  chave: string;
  treino?: TreinoData;
  fora?: ForaDoPlanoData;
  jogo?: JogoSemanaData;
  ini: number;      // minutos desde as 00:00
  fim: number;
  semFim: boolean;
  faixa: number;    // coluna dentro do grupo sobreposto
  faixas: number;
  ordem: ChaveOrdem;
}

type Interacao =
  | { tipo: 'criar'; dia: number; ancora: number; ini: number; fim: number; movido: boolean }
  | { tipo: 'mover'; bloco: Bloco; dia: number; ini: number; fim: number; desvio: number; x0: number; y0: number; movido: boolean }
  | { tipo: 'redimensionar'; borda: 'ini' | 'fim'; bloco: Bloco; dia: number; ini: number; fim: number; movido: boolean };

const LIMITE_INI = 6 * 60;   // a janela pode ir das 06:00…
const LIMITE_FIM = 24 * 60;  // …às 24:00
const VAZIA = [17 * 60, 22 * 60];
const MARGEM = 30;           // folga à volta dos treinos e jogos
const JANELA_MIN = 3 * 60;
const PASSO = 15;            // minutos
const PX_MIN_MINIMO = 1.1;   // v6.2: 60 min ≥ 66px (hora, equipa e estado sem cortar); abaixo disto há scroll (W8)
const PX_MIN_MAXIMO = 2.5;
/** v6.2: níveis de zoom (altura por hora) e a largura mínima de cada dia em cada nível (com scroll horizontal). */
export const NIVEIS_ZOOM = [1, 1.5, 2, 3];
const COLUNA_MIN_PX = [0, 0, 170, 220];
const CHAVE_ZOOM = 'sm.microCiclo.zoomCalendario';
const LINHA_PX = 15;         // altura de uma linha de texto no bloco (.75rem × 1,25)
const FIS_PX = 16;           // altura de uma linha do físico (tira)
const FAIXA_MIN_PX = 92;     // v6.3: "18:00–19:30" a 12px negrito, mais o espaço interior e a faixa da equipa
const SEM_FIM_MIN = 60;      // treino extra sem hora de fim: altura fixa (como D23)
const LIMIAR_PX = 4;         // movimento mínimo para contar como arrastar (abaixo disso é um clique)
const ZONA_ALARGAR_PX = 8;

// Calendário da semana (≥ 992px, ADMIN), v4: janela compacta só com o intervalo dos treinos e jogos da semana,
// sem coluna de horas (linhas de hora com a etiqueta dentro da primeira coluna). Criar arrastando numa coluna, mover
// um bloco (mantém a duração), pega de cima muda o início e a de baixo o fim, como numa reunião. Pointer events simples.
// Teclado: cada bloco é um botão (Enter abre o detalhe, onde "Editar" muda dia e horas), cada dia tem "Adicionar" e
// cada treino tem "Copiar para outros dias"; nada depende só do rato.
@Component({
  selector: 'app-calendario-semana',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './calendario-semana.component.html',
  styleUrls: ['./calendario-semana.component.scss']
})
export class CalendarioSemanaComponent implements OnChanges, AfterViewInit {
  @Input({ required: true }) dias: DiaCalendario[] = [];
  /** ADMIN numa semana editável. */
  @Input() podeEditar = false;
  /** v5 (W14): staff que não é ADMIN e atleta: sem arrastar, sem pegas, sem menu. */
  @Input() somenteLeitura = false;
  /** v5: equipas em destaque (as do treinador); os outros itens ficam esbatidos. null = sem destaque. */
  @Input() destaque: Set<number> | null = null;
  /** v5 (atleta): ids dos itens em destaque ('t' + id ou 'j' + id) e a etiqueta que levam. */
  @Input() destaqueIds: Map<string, string> | null = null;
  /** Cor guardada por equipa (coresEquipas), para os jogos. */
  @Input() corDe: (idEquipa: number) => string | null = () => null;
  /** Interruptor "Mostrar balneários" da página (R25; também no modo maximizado, que é esta instância). */
  @Input() mostrarBalnearios = true;
  @Output() abrir = new EventEmitter<TreinoData>();
  @Output() abrirFora = new EventEmitter<ForaDoPlanoData>();
  @Output() abrirJogo = new EventEmitter<JogoSemanaData>();
  @Output() criar = new EventEmitter<NovoIntervalo>();
  @Output() mudar = new EventEmitter<MudancaTreino>();
  @Output() copiar = new EventEmitter<TreinoData>();
  @Output() recusado = new EventEmitter<string>();
  /** "Adicionar" no cabeçalho do dia (teclado e toque). */
  @Output() adicionar = new EventEmitter<DiaCalendario>();

  @ViewChild('corpo') corpo?: ElementRef<HTMLElement>;
  @ViewChildren('coluna') colunas?: QueryList<ElementRef<HTMLElement>>;

  readonly textoEstado = TEXTO_ESTADO;
  readonly iconeEstado = ICONE_ESTADO;

  blocos: Bloco[][] = [];
  semHora: JogoSemanaData[][] = [];
  interacao: Interacao | null = null;
  /** Pré-visualização (atualizada nos eventos, não num getter, para não criar objetos novos a cada verificação). */
  fantasma: { dia: number; ini: number; fim: number; invalido: boolean } | null = null;

  janelaIni = VAZIA[0];
  janelaFim = VAZIA[1];
  pxMin = 1;
  alturaCorpo = 0;
  horas: number[] = [];
  diaInteiro = false;
  private alargarIni = 0;
  private alargarFim = 0;
  private ultimoAlargar = 0;
  private suprimirClique = false;
  private semanaMostrada = 0;

  ngOnChanges(ch: SimpleChanges): void {
    if (ch['dias']) {
      const semana = this.dias[0]?.data ?? 0;
      if (semana !== this.semanaMostrada) {
        this.semanaMostrada = semana;
        this.diaInteiro = false;
        this.alargarIni = this.alargarFim = 0;
      }
      this.blocos = this.dias.map(d => this.dispor(d));
      this.maxFaixas = Math.max(1, ...this.blocos.flat().map(b => b.faixas));
      this.semHora = this.dias.map(d => (d.jogos ?? []).filter(j => isNaN(minutos(j.hora))));
      this.calcularJanela();
      setTimeout(() => this.calcularEscala());
    }
  }

  ngAfterViewInit(): void { setTimeout(() => this.calcularEscala()); }

  @HostListener('window:resize')
  aoRedimensionarJanela(): void { this.calcularEscala(); }

  // --- Janela compacta (W8) ------------------------------------------------------------------------
  private calcularJanela(): void {
    if (this.diaInteiro) {
      this.janelaIni = LIMITE_INI;
      this.janelaFim = LIMITE_FIM;
    } else {
      const todos = this.blocos.flat();
      let ini = VAZIA[0];
      let fim = VAZIA[1];
      if (todos.length) {
        ini = Math.floor((Math.min(...todos.map(b => b.ini)) - MARGEM) / 60) * 60;
        fim = Math.ceil((Math.max(...todos.map(b => b.fim)) + MARGEM) / 60) * 60;
      }
      ini -= this.alargarIni;
      fim += this.alargarFim;
      if (fim - ini < JANELA_MIN) { fim = ini + JANELA_MIN; }
      if (fim > LIMITE_FIM) { ini -= fim - LIMITE_FIM; fim = LIMITE_FIM; }
      this.janelaIni = Math.max(LIMITE_INI, ini);
      this.janelaFim = Math.min(LIMITE_FIM, fim);
    }
    this.horas = [];
    for (let m = Math.ceil(this.janelaIni / 60) * 60; m < this.janelaFim; m += 60) { this.horas.push(m); }
  }

  /** Escala = altura disponível ÷ minutos da janela, com um mínimo (abaixo dele, o corpo faz scroll). */
  private calcularEscala(): void {
    const el = this.corpo?.nativeElement;
    const minutosJanela = this.janelaFim - this.janelaIni;
    const topo = el ? el.getBoundingClientRect().top : 200;
    const disponivel = Math.max(320, window.innerHeight - topo - 24);
    const cabecalho = el?.querySelector('.cal-cab')?.getBoundingClientRect().height ?? 48;
    const base = Math.min(PX_MIN_MAXIMO, Math.max(PX_MIN_MINIMO, (disponivel - cabecalho) / minutosJanela));
    this.pxMin = base * NIVEIS_ZOOM[this.zoom];
    const col = this.colunas?.first?.nativeElement.getBoundingClientRect().width;
    if (col) { this.larguraCol = col; }
    this.alturaCorpo = disponivel;
  }

  get alturaGrelha(): number { return (this.janelaFim - this.janelaIni) * this.pxMin; }

  // --- Zoom (v6.2): mais altura por hora e, nos níveis altos, dias mais largos com scroll horizontal ----------
  /** Índice em NIVEIS_ZOOM, lembrado neste browser. A conversão píxel↔minuto usa sempre pxMin, que já o inclui. */
  zoom = MicroCicloZoom.ler();
  get percentagemZoom(): number { return Math.round(NIVEIS_ZOOM[this.zoom] * 100); }
  get podeAumentar(): boolean { return this.zoom < NIVEIS_ZOOM.length - 1; }
  get podeReduzir(): boolean { return this.zoom > 0; }
  /** v6.3: cada faixa tem largura para "18:00–19:30" inteiro; com muitas sobreposições, os dias alargam (scroll). */
  get colunaMin(): string { return Math.max(COLUNA_MIN_PX[this.zoom], this.maxFaixas * FAIXA_MIN_PX) + 'px'; }
  private maxFaixas = 1;

  mudarZoom(passo: number): void {
    const novo = passo === 0 ? 0 : Math.min(NIVEIS_ZOOM.length - 1, Math.max(0, this.zoom + passo));
    if (novo === this.zoom) { return; }
    this.zoom = novo;
    MicroCicloZoom.gravar(novo);
    this.calcularEscala();
    setTimeout(() => this.calcularEscala()); // a largura dos dias muda depois do novo layout
  }

  // --- Texto que não cabe (v6.2): versão compacta e, se nem assim couber, abre por inteiro com o foco -------------
  private larguraCol = 160;

  /** Altura (px) de que o bloco precisa para mostrar tudo, numa estimativa pela largura da faixa. */
  private precisa(b: Bloco, compacto: boolean): number {
    const t = b.treino;
    // jogo e "fora do plano": 3 linhas (o jogo tem 90 min, cabe sempre), mais a do balneário
    if (!t) { return LINHA_PX * (3 + (b.jogo && this.balneariosJogo(b.jogo) ? 1 : 0)) + 14; }
    const largura = Math.max(40, this.larguraCol / b.faixas - 16);
    const linhasDe = (txt: string) => Math.max(1, Math.ceil((txt.length * 6.6) / largura));
    const nome = this.nomeTreino(t) + (t.subGrupo ? ` (${t.subGrupo})` : '');
    const fis = (t.fisicos ?? []).reduce((s, f) => s + linhasDe(this.textoFis(f)) * FIS_PX + 2, 0);
    if (compacto) { return (linhasDe(this.intervaloDe(t) + ' ' + nome) * LINHA_PX) + fis + 8; }
    const linhas = 1 + linhasDe(nome) + (t.tipo !== 'ESCALAO' && !ehEvento(t) ? 1 : 0) + (t.estado ? 1 : 0)
      + (this.etiquetaDestaque(b) ? 1 : 0) + (t.respostas ? 1 : 0) + (this.balneariosTreino(t) ? 1 : 0);
    return linhas * LINHA_PX + fis + 8;
  }

  /** 'normal' cabe tudo; 'compacto' junta hora e equipa e o estado fica só no ícone; 'corta' nem assim cabe. */
  forma(b: Bloco): 'normal' | 'compacto' | 'corta' {
    const h = this.altura(b.ini, b.fim);
    if (this.precisa(b, false) <= h) { return 'normal'; }
    return this.precisa(b, true) <= h ? 'compacto' : 'corta';
  }

  /** Texto completo para o tooltip do rato (o leitor de ecrã usa o aria-label, com o mesmo conteúdo). */
  dica(b: Bloco, d: DiaCalendario): string | null { return this.forma(b) === 'normal' ? null : this.rotulo(b, d); }

  mostrarDiaInteiro(): void {
    this.diaInteiro = !this.diaInteiro;
    this.calcularJanela();
    this.calcularEscala();
  }

  // --- Disposição: blocos sobrepostos ficam lado a lado -----------------------------------------
  private dispor(d: DiaCalendario): Bloco[] {
    const blocos: Bloco[] = [
      // v6 (R166): o físico ligado não é bloco nem conta para as faixas nem para a janela
      ...d.treinos.filter(t => !ehLigado(t)).map(t => {
        const ini = minutos(t.horaInicio);
        const fimReal = t.horaFim ? minutos(t.horaFim) : NaN;
        return { chave: 't' + t.id, treino: t, ini, fim: isNaN(fimReal) ? ini + SEM_FIM_MIN : fimReal, semFim: !t.horaFim, faixa: 0, faixas: 1, ordem: chaveTreino(t) };
      }),
      ...d.fora.map(f => {
        const ini = minutos(f.hora);
        return { chave: 'p' + f.idPresenca, fora: f, ini, fim: ini + SEM_FIM_MIN, semFim: true, faixa: 0, faixas: 1, ordem: chaveFora(f) };
      }),
      ...(d.jogos ?? []).map(j => {
        const ini = minutos(j.hora);
        return { chave: 'j' + j.id, jogo: j, ini, fim: ini + DURACAO_JOGO_MIN, semFim: false, faixa: 0, faixas: 1, ordem: chaveJogo(j) };
      })
    // v5 (R107): com o mesmo início, as faixas seguem a ordem de R105 (os da mesma equipa ficam contíguos)
    ].filter(b => !isNaN(b.ini)).sort((a, b) => comparaItens(a.ordem, b.ordem));

    // Grupos de blocos que se tocam; dentro de cada grupo, a primeira faixa livre
    let grupo: Bloco[] = [];
    let fimGrupo = -1;
    const fecha = () => { const n = Math.max(1, ...grupo.map(b => b.faixa + 1)); grupo.forEach(b => b.faixas = n); };
    for (const b of blocos) {
      if (b.ini >= fimGrupo && grupo.length) { fecha(); grupo = []; }
      const ocupadas = grupo.filter(o => o.fim > b.ini).map(o => o.faixa);
      let f = 0;
      while (ocupadas.includes(f)) { f++; }
      b.faixa = f;
      grupo.push(b);
      fimGrupo = Math.max(fimGrupo, b.fim);
    }
    if (grupo.length) { fecha(); }
    return blocos;
  }

  topo(min: number): number { return (Math.max(min, this.janelaIni) - this.janelaIni) * this.pxMin; }
  altura(ini: number, fim: number): number {
    return Math.max(PASSO, Math.min(fim, this.janelaFim) - Math.max(ini, this.janelaIni)) * this.pxMin;
  }
  hhmm(min: number): string { return `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`; }
  etiquetaHora(min: number): string { return `${Math.floor(min / 60)}h`; }

  // v5 (R117): fundo no tom claro da cor, bordo no tom escuro, texto --sm-ink
  private corBase(t: TreinoData): string { return corDaEquipa(ehEvento(t) ? (t.idGrupo ?? 0) : t.idEquipa, t.corEquipa); }
  cor(t: TreinoData): string { return this.corBase(t); }
  corTexto(t: TreinoData): string { return contrasteDe(this.corBase(t)); }
  corBordo(t: TreinoData): string { return tomEscuro(this.corBase(t)); }
  private corBaseJogo(j: JogoSemanaData): string { return corDaEquipa(j.idEquipa, this.corDe(j.idEquipa) ?? j.corEquipa); }
  corJogo(j: JogoSemanaData): string { return this.corBaseJogo(j); }
  corTextoJogo(j: JogoSemanaData): string { return contrasteDe(this.corBaseJogo(j)); }
  corBordoJogo(j: JogoSemanaData): string { return tomEscuro(this.corBaseJogo(j)); }
  nomeTreino(t: TreinoData): string { return ehEvento(t) ? (t.nomeGrupo ?? '') : t.nomeEquipa; }
  evento(t: TreinoData): boolean { return ehEvento(t); }

  /** Destaque: por equipa (treinador) ou por item (atleta). */
  etiquetaDestaque(b: Bloco): string | null { return this.destaqueIds?.get(b.chave) ?? null; }
  emDestaque(b: Bloco): boolean {
    if (this.destaqueIds) { return this.destaqueIds.has(b.chave); }
    if (!this.destaque) { return true; }
    const id = b.treino?.idEquipa ?? b.jogo?.idEquipa ?? b.fora?.idEquipa ?? 0;
    return this.destaque.has(id);
  }
  get comDestaque(): boolean { return !!this.destaque || !!this.destaqueIds; }
  simbolo(j: JogoSemanaData): string { return simboloClube(j.idAdversario); }
  semSimbolo(ev: Event): void {
    const img = ev.target as HTMLImageElement;
    if (!img.src.endsWith(SIMBOLO_CLUBE_OMISSAO)) { img.src = SIMBOLO_CLUBE_OMISSAO; }
  }
  textoCasaFora(j: JogoSemanaData): string { return textoCasaFora(j.casaFora); }
  balneariosTreino(t: TreinoData): string | null {
    return this.mostrarBalnearios ? textoBalnearios(t.balnearios?.map(x => x.nome)) : null;
  }
  balneariosJogo(j: JogoSemanaData): string | null { return this.mostrarBalnearios ? textoBalneariosJogo(j, true) : null; }
  // v2 (R59): só os nomes, na caixa; os longos ficam no rótulo, na dica e em `precisa`
  balneariosTreinoCurto(t: TreinoData): string | null {
    return this.mostrarBalnearios ? textoBalnearios(t.balnearios?.map(x => x.nome), true) : null;
  }
  balneariosJogoCurto(j: JogoSemanaData): string | null { return this.mostrarBalnearios ? textoBalneariosJogo(j, true, true) : null; }
  equipaJogo(j: JogoSemanaData): string { return equipaJogo(j); }

  editavel(b: Bloco, dia: DiaCalendario): boolean {
    const t = b.treino;
    return !!t && this.podeEditar && !this.somenteLeitura && !dia.passado && !['CANCELADO', 'REALIZADO'].includes(t.estado)
      && !inicioPassou(t.data, t.inicioSessao ?? t.horaInicio);
  }

  rotulo(b: Bloco, d: DiaCalendario): string {
    if (b.fora) { return `Fora do plano, ${b.fora.nomeEquipa}, ${d.nome} ${b.fora.hora}, ver presença`; }
    if (b.jogo) {
      const j = b.jogo;
      const bal = this.balneariosJogo(j);
      return `Jogo ${equipaJogo(j)}, ${d.nome} ${j.hora}, ${textoCasaFora(j.casaFora)}, contra ${j.nomeAdversario || 'Adversário'}`
        + (bal ? `, ${bal}` : '');
    }
    const t = b.treino!;
    const partes = [
      (ehEvento(t) ? '' + (t.nomeGrupo ?? '') : t.nomeEquipa) + (t.subGrupo ? ' ' + t.subGrupo : ''), `${d.nome} ${intervalo(t.horaInicio, t.horaFim)}`,
      t.tipo !== 'ESCALAO' && !ehEvento(t) ? textoTipo(t) : '', this.balneariosTreino(t) ?? '', this.somenteLeitura && !t.estado ? '' : TEXTO_ESTADO[t.estado],
      t.numConvocados != null && !ehEvento(t) ? `${t.numConvocados} convocados` : '', this.etiquetaDestaque(b) ?? '',
      t.respostas ? rotuloContagem(t.respostas) : t.numAusencias > 0 ? `${t.numAusencias} avisaram que não vêm` : '',
      ...(t.fisicos ?? []).map(f => `físico ${intervaloFisico(f)}`
        + (ninguemFaz(f) ? ', ninguém faz o físico' : this.contagemFis(f, t) ? `, ${this.contagemFis(f, t)} fazem o físico` : ''))
    ];
    return partes.filter(p => p).join(', ');
  }

  // v6 (R166): etiquetas do físico ligado, no topo (antes) ou na base (durante/depois)
  fisAntes(t: TreinoData): FisicoData[] { return fisicosAntes(t); }
  fisDepois(t: TreinoData): FisicoData[] { return fisicosDepois(t); }
  textoFis(f: FisicoData): string { return '+ Físico ' + intervaloFisico(f); }
  horaFis(f: FisicoData): string { return intervaloFisico(f); }
  // v7 (R193): "8 de 14" e o aviso com 0 participantes (sem dados v7 não aparecem)
  contagemFis(f: FisicoData, t: TreinoData): string | null { return ninguemFaz(f) ? null : contagemFisico(f, t.numConvocados); }
  ninguem(f: FisicoData): boolean { return ninguemFaz(f); }
  /** Físico sem principal: bloco com aspeto "fora da pista" (Q85). */
  foraPista(t: TreinoData): boolean { return t.tipo === 'FISICO' && !ehLigado(t) && !ehEvento(t); }

  textoTipo(t: TreinoData): string { return textoTipo(t); }
  intervaloDe(t: TreinoData): string { return intervalo(t.horaInicio, t.horaFim); }

  /** Minuto "agora" para a linha no dia de hoje (ou null fora da janela). */
  get agora(): number | null {
    const d = new Date();
    const m = d.getHours() * 60 + d.getMinutes();
    return m >= this.janelaIni && m <= this.janelaFim ? m : null;
  }

  // --- Interação ---------------------------------------------------------------------------------
  private posicaoY(clientY: number, dia: number): { y: number; altura: number } {
    const col = this.colunas?.get(dia)?.nativeElement;
    if (!col) { return { y: 0, altura: 1 }; }
    const r = col.getBoundingClientRect();
    return { y: clientY - r.top, altura: r.height };
  }

  private minutoEm(clientY: number, dia: number): number {
    const { y } = this.posicaoY(clientY, dia);
    return Math.min(this.janelaFim, Math.max(this.janelaIni, this.janelaIni + y / this.pxMin));
  }

  /** Ao arrastar perto do limite, a janela alarga 30 min (até 06:00–24:00). */
  private talvezAlargar(clientY: number, dia: number): void {
    if (this.diaInteiro || Date.now() - this.ultimoAlargar < 250) { return; }
    const { y, altura } = this.posicaoY(clientY, dia);
    if (y > altura - ZONA_ALARGAR_PX && this.janelaFim < LIMITE_FIM) { this.alargarFim += 30; }
    else if (y < ZONA_ALARGAR_PX && this.janelaIni > LIMITE_INI) { this.alargarIni += 30; }
    else { return; }
    this.ultimoAlargar = Date.now();
    this.calcularJanela();
  }

  private diaEm(clientX: number, atual: number): number {
    const cols = this.colunas?.toArray() ?? [];
    const i = cols.findIndex(c => { const r = c.nativeElement.getBoundingClientRect(); return clientX >= r.left && clientX < r.right; });
    return i >= 0 ? i : atual;
  }

  private encaixa(m: number): number { return Math.round(m / PASSO) * PASSO; }

  private soRato(ev: PointerEvent): boolean { return ev.button === 0 && ev.pointerType !== 'touch'; }

  /** Arrastar numa zona vazia da coluna desenha um intervalo novo. */
  iniciarCriar(ev: PointerEvent, dia: number): void {
    if (!this.podeEditar || this.somenteLeitura || this.dias[dia].passado || !this.soRato(ev) || ev.target !== ev.currentTarget) { return; }
    const m = Math.floor(this.minutoEm(ev.clientY, dia) / PASSO) * PASSO;
    this.interacao = { tipo: 'criar', dia, ancora: m, ini: m, fim: m + 60, movido: false };
    ev.preventDefault();
  }

  iniciarMover(ev: PointerEvent, b: Bloco, dia: number): void {
    if (!this.editavel(b, this.dias[dia]) || !this.soRato(ev)) { return; }
    const desvio = this.minutoEm(ev.clientY, dia) - b.ini;
    this.interacao = { tipo: 'mover', bloco: b, dia, ini: b.ini, fim: b.fim, desvio, x0: ev.clientX, y0: ev.clientY, movido: false };
  }

  iniciarRedimensionar(ev: PointerEvent, b: Bloco, dia: number, borda: 'ini' | 'fim'): void {
    if (!this.editavel(b, this.dias[dia]) || !this.soRato(ev)) { return; }
    ev.stopPropagation();
    ev.preventDefault();
    this.interacao = { tipo: 'redimensionar', borda, bloco: b, dia, ini: b.ini, fim: b.fim, movido: false };
  }

  @HostListener('document:pointermove', ['$event'])
  aoMover(ev: PointerEvent): void {
    const it = this.interacao;
    if (!it) { return; }
    if (it.tipo === 'criar') {
      this.talvezAlargar(ev.clientY, it.dia);
      const m = this.encaixa(this.minutoEm(ev.clientY, it.dia));
      if (m !== it.ancora) { it.movido = true; }
      it.ini = Math.min(it.ancora, m);
      it.fim = Math.max(it.ancora + (m > it.ancora ? 0 : PASSO), m);
    } else if (it.tipo === 'mover') {
      if (!it.movido && Math.hypot(ev.clientX - it.x0, ev.clientY - it.y0) < LIMIAR_PX) { return; }
      it.movido = true;
      it.dia = this.diaEm(ev.clientX, it.dia);
      this.talvezAlargar(ev.clientY, it.dia);
      const dur = it.bloco.fim - it.bloco.ini;
      const ini = Math.min(this.janelaFim - dur, Math.max(this.janelaIni, this.encaixa(this.minutoEm(ev.clientY, it.dia) - it.desvio)));
      it.ini = ini;
      it.fim = ini + dur;
    } else {
      it.movido = true;
      this.talvezAlargar(ev.clientY, it.dia);
      const m = this.encaixa(this.minutoEm(ev.clientY, it.dia));
      if (it.borda === 'fim') { it.fim = Math.max(it.ini + PASSO, m); } else { it.ini = Math.min(it.fim - PASSO, m); }
    }
    this.atualizarFantasma();
  }

  @HostListener('document:pointerup')
  aoLargar(): void {
    const it = this.interacao;
    if (!it) { return; }
    this.interacao = null;
    this.fantasma = null;
    const dia = this.dias[it.dia];
    if (it.tipo === 'criar') {
      // Só arrastar cria (um clique solto não abre nada); o "Adicionar" do dia serve o teclado e o toque
      if (!it.movido) { return; }
      if (inicioPassou(dia.data, this.hhmm(it.ini))) {
        this.recusado.emit('Esta hora já passou. Escolha uma hora futura.');
        return;
      }
      this.criar.emit({ data: dia.data, horaInicio: this.hhmm(it.ini), horaFim: this.hhmm(it.fim) });
      return;
    }
    if (!it.movido) { return; } // foi um clique: o (click) do botão abre o detalhe
    this.suprimirClique = true;
    setTimeout(() => this.suprimirClique = false);
    const t = it.bloco.treino!;
    const novaData = dia.data;
    const novoIni = this.hhmm(it.ini);
    // Sem hora de fim: mover, ou a pega de cima, mantêm-no sem fim; a pega de baixo dá-lhe fim
    const manterSemFim = it.bloco.semFim && !(it.tipo === 'redimensionar' && it.borda === 'fim');
    const novoFim = manterSemFim ? null : this.hhmm(it.fim);
    if (novaData === t.data && novoIni === t.horaInicio && novoFim === (t.horaFim ?? null)) { return; }
    if (dia.passado || inicioPassou(novaData, novoIni)) {
      this.recusado.emit('Não é possível pôr um treino num dia ou hora que já passou.');
      return;
    }
    this.mudar.emit({ treino: t, data: novaData, horaInicio: novoIni, horaFim: novoFim, borda: it.tipo === 'redimensionar' ? it.borda : undefined });
  }

  @HostListener('document:keydown.escape')
  cancelar(): void {
    if (this.interacao?.movido) { this.suprimirClique = true; setTimeout(() => this.suprimirClique = false); }
    this.interacao = null;
    this.fantasma = null;
  }

  clicar(b: Bloco): void {
    if (this.suprimirClique) { return; }
    if (b.treino) { this.abrir.emit(b.treino); } else if (b.fora) { this.abrirFora.emit(b.fora); } else if (b.jogo) { this.abrirJogo.emit(b.jogo); }
  }

  /** O bloco que está a ser movido ou redimensionado fica esbatido no sítio original. */
  emInteracao(b: Bloco): boolean {
    const it = this.interacao;
    return !!it && it.tipo !== 'criar' && it.movido && it.bloco.chave === b.chave;
  }

  private atualizarFantasma(): void {
    const it = this.interacao;
    if (!it || !it.movido) { this.fantasma = null; return; }
    const d = this.dias[it.dia];
    this.fantasma = { dia: it.dia, ini: it.ini, fim: it.fim, invalido: d.passado || inicioPassou(d.data, this.hhmm(it.ini)) };
  }
}

/** v6.2: o nível de zoom do calendário fica neste browser (localStorage); sem acesso, volta ao 100%. */
const MicroCicloZoom = {
  ler(): number {
    try {
      const n = Number(localStorage.getItem(CHAVE_ZOOM));
      return Number.isInteger(n) && n >= 0 && n < NIVEIS_ZOOM.length ? n : 0;
    } catch { return 0; }
  },
  gravar(n: number): void {
    try { localStorage.setItem(CHAVE_ZOOM, String(n)); } catch { /* modo privado: fica só nesta sessão */ }
  }
};
