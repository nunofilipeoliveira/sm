import { Component, ElementRef, NgZone, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { forkJoin, Subscription } from 'rxjs';
import { Chart, registerables } from 'chart.js';
import { EquipaService } from '../../services/equipa.service';
import { PresencaService } from '../../services/presenca.service';
import { JogoService } from '../../services/jogo.service';
import { MicroCicloService } from '../../services/micro-ciclo.service';
import { FuncionalidadeService, MICRO_CICLO } from '../../services/funcionalidade.service';
import { PerformanceConfigService } from '../../services/performance-config.service';
import {
  EDITAR_JOGOS, GERIR_PRESENCAS, PermissaoService, VER_FICHAS, VER_JOGOS, VER_PERFORMANCE
} from '../../services/permissao.service';
import { EquipaData } from '../equipa/equipaData';
import { JogoData } from '../lista-jogos/jogoData';
import { TEXTO_TIPO, TipoTreino } from '../micro-ciclo/microCicloData';
import { LembretePendentesComponent } from '../micro-ciclo/lembrete-pendentes/lembrete-pendentes.component';
import { AlertaAtleta, DashboardTreinosData, PeriodoDashboard, ProximoTreino } from './dashboardData';

Chart.register(...registerables);

type EstadoBloco = 'carregar' | 'ok' | 'erro';
type Bloco = 'treinos' | 'eventos' | 'jogos';

const CHAVE_PERIODO = 'dashboard_periodo';
const PERIODOS: { id: PeriodoDashboard; texto: string }[] = [
  { id: 'SEMANAS4', texto: 'Últimas 4 semanas' },
  { id: 'MESES3', texto: 'Últimos 3 meses' },
  { id: 'EPOCA', texto: 'Época' }
];
const MAX_ALERTAS = 10;

/** Um jogo ou um treino da lista "Próximos 7 dias". */
interface Evento {
  dia: string;              // yyyy-mm-dd
  hora: string;
  jogo: boolean;
  titulo: string;
  detalhe: string;
  pendente: boolean;
  link: any[];
  query: Record<string, any> | null;
}

/** Um jogo da forma recente. */
interface JogoForma {
  id: number;
  dia: string;
  adversario: string;
  marcador: string;
  letra: 'V' | 'E' | 'D';
  texto: string;
}

/**
 * Dashboard da equipa ativa (dashboard-treinos, desenho §6.4).
 * Cada bloco carrega e falha sozinho; um bloco sem a permissão não faz pedidos (quem recusa é o backend).
 * Treinos (E1, P4), próximos treinos (E2, Micro Ciclo) e jogos (getAllJogosByEquipa, P5).
 */
@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, RouterLink, LembretePendentesComponent],
  templateUrl: './dashboard.component.html',
  styleUrls: ['../administracao/admin-seccao.css', './dashboard.component.scss']
})
export class DashboardComponent implements OnInit, OnDestroy {

  readonly periodos = PERIODOS;

  equipaData: EquipaData | undefined;
  estadoEquipa: EstadoBloco = 'carregar';
  permissoesCarregadas = false;

  // --- Treinos (E1) ---
  periodo: PeriodoDashboard = 'SEMANAS4';
  estadoTreinos: EstadoBloco = 'carregar';
  resumo: DashboardTreinosData | null = null;
  alertas: { a: AlertaAtleta; razoes: string[] }[] = [];
  /** Rótulos da tendência (longos para a tabela, curtos para o gráfico), calculados uma vez por resposta. */
  rotulos: string[] = [];
  private rotulosCurtos: string[] = [];
  reparticao: { texto: string; valor: number; classe: string }[] = [];
  verTodosAlertas = false;
  private treinosSub?: Subscription;

  // --- Próximos treinos (E2) ---
  estadoEventos: EstadoBloco = 'carregar';
  private proximosTreinos: ProximoTreino[] = [];

  // --- Jogos (P5) ---
  estadoJogos: EstadoBloco = 'carregar';
  private jogos: JogoData[] = [];
  selectedTeamFilter: 'all' | 'A' | 'B' = 'all';
  showTeamFilter = false;
  totalGamesPlayed = 0;
  wins = 0;
  draws = 0;
  losses = 0;
  golosMarcados = 0;
  golosSofridos = 0;
  competicoes: { name: string; games: number; goalsScored: number; goalsSuffered: number }[] = [];
  forma: JogoForma[] = [];

  eventos: { dia: string; rotulo: string; itens: Evento[] }[] = [];

  private chart: Chart<'line', (number | null)[], string> | undefined;
  private canvas: HTMLCanvasElement | undefined;

  /** O canvas só existe com dados: o gráfico é (re)criado quando aparece e destruído quando sai. */
  @ViewChild('grafico') set grafico(ref: ElementRef<HTMLCanvasElement> | undefined) {
    if (ref?.nativeElement === this.canvas) { return; }
    this.canvas = ref?.nativeElement;
    this.desenharGrafico();
  }

  constructor(
    private equipaService: EquipaService,
    private presencaService: PresencaService,
    private jogoService: JogoService,
    private microCicloService: MicroCicloService,
    private permissaoService: PermissaoService,
    private funcionalidadeService: FuncionalidadeService,
    private perfConfigService: PerformanceConfigService,
    private zone: NgZone
  ) {
    const guardado = sessionStorage.getItem(CHAVE_PERIODO);
    if (PERIODOS.some(p => p.id === guardado)) { this.periodo = guardado as PeriodoDashboard; }
  }

  // --- Permissões (só decidem o que se mostra) ---
  get podePresencas(): boolean { return this.permissaoService.tem(GERIR_PRESENCAS); }
  get podeJogos(): boolean { return this.permissaoService.tem(VER_JOGOS); }
  get podeFichas(): boolean { return this.permissaoService.tem(VER_FICHAS); }
  get podeEditarJogos(): boolean { return this.permissaoService.tem(EDITAR_JOGOS); }
  get podePerformance(): boolean { return this.permissaoService.tem(VER_PERFORMANCE) && this.perfConfigService.performanceAtiva; }
  get microCiclo(): boolean { return this.funcionalidadeService.ativa(MICRO_CICLO); }
  get erroPermissoes(): boolean { return this.permissaoService.erro; }
  /** Sem P4 nem P5 não há blocos (R37). */
  get semBlocos(): boolean { return !this.podePresencas && !this.podeJogos; }
  /** Próximos eventos: jogos com P5; treinos com o Micro Ciclo (e P4 ou P5). */
  get mostrarEventos(): boolean { return this.podeJogos || (this.microCiclo && this.podePresencas); }
  get temAcoes(): boolean {
    return this.podePresencas || this.microCiclo || this.podeEditarJogos || this.podeJogos || this.podePerformance;
  }

  ngOnInit(): void {
    forkJoin([this.permissaoService.garantir(), this.funcionalidadeService.garantir()]).subscribe(() => {
      this.permissoesCarregadas = true;
      this.carregarEquipa();
    });
  }

  ngOnDestroy(): void {
    this.treinosSub?.unsubscribe();
    this.chart?.destroy();
  }

  carregarEquipa(): void {
    const equipa = this.equipaService.getEquipa();
    if (equipa && equipa.id) {
      this.equipaData = equipa;
      this.estadoEquipa = 'ok';
      this.carregarBlocos();
      return;
    }
    this.estadoEquipa = 'carregar';
    this.equipaService.getEquipabyIDLight(localStorage.getItem('idequipa_escalao')).subscribe({
      next: (data: EquipaData) => {
        if (!data || !data.id) { this.estadoEquipa = 'erro'; return; }
        this.equipaData = data;
        this.equipaService.setEquipa(data);
        this.estadoEquipa = 'ok';
        this.carregarBlocos();
      },
      error: () => { this.estadoEquipa = 'erro'; }
    });
  }

  private carregarBlocos(): void {
    this.carregarAniversarios();
    if (this.semBlocos) { return; }
    if (this.podePresencas) { this.carregarTreinos(); }
    if (this.podeJogos) { this.carregarJogos(); }
    if (this.microCiclo) { this.carregarEventos(); } else { this.estadoEventos = 'ok'; }
  }

  /** "Tentar de novo": repete só o pedido do bloco. */
  repetir(bloco: Bloco): void {
    if (bloco === 'treinos') { this.carregarTreinos(); }
    if (bloco === 'eventos') { this.carregarEventos(); }
    if (bloco === 'jogos') { this.carregarJogos(); }
  }

  // --- Período e treinos (E1) ---
  setPeriodo(p: PeriodoDashboard): void {
    if (p === this.periodo && this.estadoTreinos !== 'erro') { return; }
    this.periodo = p;
    sessionStorage.setItem(CHAVE_PERIODO, p);
    this.carregarTreinos();
  }

  private carregarTreinos(): void {
    if (!this.equipaData) { return; }
    this.treinosSub?.unsubscribe();
    this.estadoTreinos = 'carregar';
    this.verTodosAlertas = false;
    this.treinosSub = this.presencaService.getResumoDashboard(this.equipaData.id, this.periodo).subscribe({
      next: r => {
        this.resumo = r;
        this.rotulos = (r?.tendencia ?? []).map(p => this.rotuloPonto(p.inicio, p.fim));
        this.rotulosCurtos = (r?.tendencia ?? []).map(p => this.rotuloPonto(p.inicio, p.fim, true));
        this.reparticao = r ? [
          { texto: 'Presente', valor: r.presentes, classe: 'rep--p' },
          { texto: 'Avisou', valor: r.avisou, classe: 'rep--fa' },
          { texto: 'Não avisou', valor: r.naoAvisou, classe: 'rep--fna' },
          { texto: 'Lesão', valor: r.lesao, classe: 'rep--l' }
        ] : [];
        this.alertas = (r?.alertas ?? []).map(a => ({ a, razoes: this.razoes(a) }));
        this.estadoTreinos = r ? 'ok' : 'erro';
      },
      error: () => {
        this.resumo = null; this.alertas = []; this.rotulos = []; this.rotulosCurtos = []; this.reparticao = [];
        this.estadoTreinos = 'erro';
      }
    });
  }

  // --- Aniversários nos próximos 7 dias (dados da equipa já carregada) ---
  /** Jogadores e staff da equipa que fazem anos hoje ou nos 6 dias seguintes, por ordem de data. */
  aniversarios: { id: number; nome: string; staff: boolean; quando: string; idade: number; hoje: boolean }[] = [];

  /** A equipa "light" traz jogadores e staff com a data de nascimento (a completa não traz o staff). */
  private carregarAniversarios(): void {
    if (!this.equipaData?.id) { return; }
    this.equipaService.getEquipabyIDLight(String(this.equipaData.id)).subscribe({
      next: (e: EquipaData) => { this.aniversarios = e ? calculaAniversarios(e, new Date()) : []; },
      error: () => { this.aniversarios = []; } // bloco opcional: sem aniversários em erro
    });
  }

  get alertasVisiveis(): { a: AlertaAtleta; razoes: string[] }[] {
    return this.verTodosAlertas ? this.alertas : this.alertas.slice(0, MAX_ALERTAS);
  }

  get alertasEscondidos(): boolean { return !this.verTodosAlertas && this.alertas.length > MAX_ALERTAS; }

  /** Razões concretas de um alerta, pela ordem das regras (R17). */
  private razoes(a: AlertaAtleta): string[] {
    const r: string[] = [];
    if (a.faltasSeguidas > 0) { r.push(`${a.faltasSeguidas} faltas seguidas`); }
    if (a.faltasSemAviso > 0) { r.push(`${a.faltasSemAviso} faltas sem aviso no período`); }
    if (a.assiduidade !== null && a.assiduidade !== undefined) {
      r.push(`Assiduidade ${this.fmt1(a.assiduidade)}% (${a.registosPeriodo} registos)`);
    }
    if (a.lesaoDesde) { r.push(`Em lesão desde ${this.ddmm(a.lesaoDesde)}`); }
    if (a.indisponivelAte) {
      r.push(`Indisponível até ${this.ddmm(a.indisponivelAte)}` + (a.categoria ? ` (${a.categoria})` : ''));
    }
    return r;
  }

  /** Total dos registos (P + Avisou + Não avisou + Lesão) para a repartição. */
  get totalRegistos(): number {
    const r = this.resumo;
    return r ? r.presentes + r.avisou + r.naoAvisou + r.lesao : 0;
  }

  pct(valor: number): number | null {
    const t = this.totalRegistos;
    return t > 0 ? valor / t * 100 : null;
  }

  /** Rótulo de um ponto da tendência: semana (dd/mm a dd/mm) ou mês. Só chamado quando a resposta chega. */
  private rotuloPonto(inicio: number, fim: number, curto = false): string {
    if (this.resumo?.granularidade === 'MES') {
      const d = this.paraDate(inicio);
      return d.toLocaleDateString('pt-PT', { month: curto ? 'short' : 'long', year: 'numeric' });
    }
    return curto ? this.ddmm(inicio) : `${this.ddmm(inicio)} a ${this.ddmm(fim)}`;
  }

  get resumoGrafico(): string {
    const r = this.resumo;
    if (!r) { return ''; }
    const unidade = r.granularidade === 'MES' ? 'mês' : 'semana';
    const valores = r.tendencia.map(p => p.assiduidade).filter((v): v is number => v !== null && v !== undefined);
    if (valores.length === 0) { return `Assiduidade por ${unidade}: sem registos.`; }
    return `Assiduidade por ${unidade}, entre ${this.fmt1(Math.min(...valores))}% e ${this.fmt1(Math.max(...valores))}%. `
      + 'Os valores estão na tabela "Ver valores".';
  }

  private desenharGrafico(): void {
    this.chart?.destroy();
    this.chart = undefined;
    const r = this.resumo;
    if (!this.canvas || !r) { return; }
    const css = getComputedStyle(document.documentElement);
    const cor = css.getPropertyValue('--sm-primary').trim();
    const linha = css.getPropertyValue('--sm-line').trim();
    const tinta = css.getPropertyValue('--sm-ink-2').trim();
    const semMovimento = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const canvas = this.canvas;
    // Fora da zona: animações e eventos de rato do Chart.js não disparam change detection (nenhum callback altera o estado).
    this.chart = this.zone.runOutsideAngular(() => new Chart<'line', (number | null)[], string>(canvas, {
      type: 'line',
      data: {
        labels: this.rotulosCurtos,
        datasets: [{
          label: 'Assiduidade (%)',
          data: r.tendencia.map(p => p.assiduidade ?? null),
          spanGaps: false,
          borderColor: cor,
          backgroundColor: cor,
          pointRadius: 3,
          tension: 0.25
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: semMovimento ? false : undefined,
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: c => `${this.fmt1(c.parsed.y)}%` } }
        },
        scales: {
          y: { min: 0, max: 100, ticks: { color: tinta, callback: v => `${v}%` }, grid: { color: linha } },
          x: { ticks: { color: tinta, maxRotation: 0, autoSkip: true }, grid: { display: false } }
        }
      }
    }));
  }

  // --- Jogos (P5) ---
  private carregarJogos(): void {
    if (!this.equipaData) { return; }
    this.estadoJogos = 'carregar';
    this.jogoService.getAllJogosByEquipa(this.equipaData.id).subscribe({
      next: (jogos: JogoData[]) => {
        this.jogos = jogos ?? [];
        this.calculateGameIndicators();
        this.montarEventos();
        this.estadoJogos = 'ok';
      },
      error: () => { this.jogos = []; this.estadoJogos = 'erro'; }
    });
  }

  /** Filtro A/B em memória, sem novo pedido (R5). */
  setTeamFilter(filtro: 'all' | 'A' | 'B'): void {
    this.selectedTeamFilter = filtro;
    this.calculateGameIndicators();
  }

  /** O cálculo do dashboard anterior (jogo válido: CONCLUIDO com os dois resultados), mais a forma recente. */
  private calculateGameIndicators(): void {
    const validos = this.jogos.filter(j => j.estado == 'CONCLUIDO'
      && j.golos_equipa !== null && j.golos_equipa !== undefined
      && j.golos_equipa_adv !== null && j.golos_equipa_adv !== undefined);
    const ehB = (j: JogoData) => j.tipoEquipa === 'B' || j.tipoEquipa === 'b';

    this.showTeamFilter = validos.some(ehB);
    if (!this.showTeamFilter) { this.selectedTeamFilter = 'all'; }
    const lista = this.selectedTeamFilter === 'A' ? validos.filter(j => !ehB(j))
      : this.selectedTeamFilter === 'B' ? validos.filter(ehB) : validos;

    this.totalGamesPlayed = lista.length;
    this.wins = lista.filter(j => j.golos_equipa > j.golos_equipa_adv).length;
    this.draws = lista.filter(j => j.golos_equipa === j.golos_equipa_adv).length;
    this.losses = lista.filter(j => j.golos_equipa < j.golos_equipa_adv).length;
    this.golosMarcados = lista.reduce((s, j) => s + (j.golos_equipa || 0), 0);
    this.golosSofridos = lista.reduce((s, j) => s + (j.golos_equipa_adv || 0), 0);

    const porComp: Record<string, { games: number; goalsScored: number; goalsSuffered: number }> = {};
    lista.forEach(j => {
      const c = j.competicao_nome || 'Sem Competição';
      const v = porComp[c] ?? (porComp[c] = { games: 0, goalsScored: 0, goalsSuffered: 0 });
      v.games++;
      v.goalsScored += j.golos_equipa || 0;
      v.goalsSuffered += j.golos_equipa_adv || 0;
    });
    this.competicoes = Object.keys(porComp).map(name => ({ name, ...porComp[name] }));

    this.forma = [...lista]
      .sort((a, b) => (this.diaJogo(b) + (b.hora ?? '')).localeCompare(this.diaJogo(a) + (a.hora ?? '')))
      .slice(0, 5)
      .map(j => {
        const letra = j.golos_equipa > j.golos_equipa_adv ? 'V' : j.golos_equipa < j.golos_equipa_adv ? 'D' : 'E';
        return {
          id: j.id, dia: this.diaJogo(j), adversario: j.equipa_adv_nome || 'Adversário',
          marcador: `${j.golos_equipa}-${j.golos_equipa_adv}`, letra,
          texto: letra === 'V' ? 'Vitória' : letra === 'D' ? 'Derrota' : 'Empate'
        };
      });
  }

  get mediaGolos(): number | null { return this.totalGamesPlayed > 0 ? this.golosMarcados / this.totalGamesPlayed : null; }
  get diferencaGolos(): number { return this.golosMarcados - this.golosSofridos; }

  // --- Próximos eventos (jogos + E2) ---
  private carregarEventos(): void {
    if (!this.equipaData) { return; }
    this.estadoEventos = 'carregar';
    this.microCicloService.getProximosTreinos(this.equipaData.id).subscribe({
      next: lista => { this.proximosTreinos = lista ?? []; this.montarEventos(); this.estadoEventos = 'ok'; },
      error: () => { this.proximosTreinos = []; this.montarEventos(); this.estadoEventos = 'erro'; }
    });
  }

  /** Estado do bloco "Próximos 7 dias": junta as duas fontes que o perfil pode ver. */
  get estadoProximos(): EstadoBloco {
    const fontes: EstadoBloco[] = [];
    if (this.podeJogos) { fontes.push(this.estadoJogos); }
    if (this.microCiclo) { fontes.push(this.estadoEventos); }
    if (fontes.includes('erro')) { return 'erro'; }
    return fontes.includes('carregar') ? 'carregar' : 'ok';
  }

  repetirProximos(): void {
    if (this.podeJogos && this.estadoJogos === 'erro') { this.carregarJogos(); }
    if (this.microCiclo && this.estadoEventos === 'erro') { this.carregarEventos(); }
  }

  /** Jogos não concluídos e treinos de hoje a hoje + 7 (data do browser para os jogos), por dia e hora. */
  private montarEventos(): void {
    const hoje = this.isoLocal(new Date());
    const limite = new Date();
    limite.setDate(limite.getDate() + 7);
    const fim = this.isoLocal(limite);
    const amanha = new Date();
    amanha.setDate(amanha.getDate() + 1);
    const diaAmanha = this.isoLocal(amanha);

    const lista: Evento[] = [];
    this.jogos.filter(j => j.estado !== 'CONCLUIDO').forEach(j => {
      const dia = this.diaJogo(j);
      if (!dia || dia < hoje || dia > fim) { return; }
      lista.push({
        dia, hora: j.hora ?? '', jogo: true,
        titulo: `Jogo com ${j.equipa_adv_nome || 'adversário a definir'}`,
        detalhe: [j.tipo_local, j.competicao_nome].filter(x => !!x).join(', '),
        pendente: false, link: ['/jogo', j.id], query: null
      });
    });
    this.proximosTreinos.forEach(t => {
      const titulo = t.tipo === 'ESCALAO' ? 'Treino'
        : t.tipo === 'OUTRO' && t.tipoDescricao ? t.tipoDescricao
        : `Treino ${(TEXTO_TIPO[t.tipo as TipoTreino] ?? t.tipo).toLowerCase()}`;
      lista.push({
        dia: this.isoDeInt(t.data), hora: t.horaInicio ?? '', jogo: false,
        titulo,
        detalhe: [t.horaFim ? `até ${t.horaFim}` : '', t.local].filter(x => !!x).join(', '),
        pendente: t.estado === 'PENDENTE',
        link: ['/microciclo'], query: { semana: this.segundaDe(t.data), treino: t.id }
      });
    });
    lista.sort((a, b) => (a.dia + a.hora).localeCompare(b.dia + b.hora));

    const grupos: { dia: string; rotulo: string; itens: Evento[] }[] = [];
    lista.forEach(e => {
      let g = grupos.find(x => x.dia === e.dia);
      if (!g) {
        const rotulo = e.dia === hoje ? 'Hoje' : e.dia === diaAmanha ? 'Amanhã'
          : new Date(e.dia + 'T12:00:00').toLocaleDateString('pt-PT', { weekday: 'long', day: '2-digit', month: '2-digit' });
        g = { dia: e.dia, rotulo, itens: [] };
        grupos.push(g);
      }
      g.itens.push(e);
    });
    this.eventos = grupos;
  }

  // --- Formatação ---
  /** Número com uma casa decimal em pt-PT ("11,7"); "—" sem valor (D9). */
  fmt1(v: number | null | undefined): string {
    if (v === null || v === undefined || isNaN(v)) { return '—'; }
    return v.toLocaleString('pt-PT', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  }

  /** Variação com sinal ("+5,0"); "—" sem comparação. */
  variacao(v: number | null | undefined): string {
    if (v === null || v === undefined || isNaN(v)) { return '—'; }
    return (v > 0 ? '+' : '') + this.fmt1(v);
  }

  /** Texto da variação para leitores de ecrã. */
  variacaoLida(v: number | null | undefined, unidade: string): string {
    if (v === null || v === undefined || isNaN(v)) { return 'sem comparação com o período anterior'; }
    if (v === 0) { return 'igual ao período anterior'; }
    return `${v > 0 ? 'subiu' : 'desceu'} ${this.fmt1(Math.abs(v))} ${unidade} face ao período anterior`;
  }

  /** yyyymmdd → dd/mm. */
  ddmm(v: number): string {
    const s = String(v);
    return s.length === 8 ? `${s.substring(6, 8)}/${s.substring(4, 6)}` : '';
  }

  /** yyyymmdd → dd/mm, com o ano se não for o ano corrente. */
  ddmmAno(v: number): string {
    const ano = Math.floor(v / 10000);
    return ano === new Date().getFullYear() ? this.ddmm(v) : `${this.ddmm(v)}/${ano}`;
  }

  /** yyyy-mm-dd → dd/mm. */
  ddmmIso(s: string): string {
    return s ? `${s.substring(8, 10)}/${s.substring(5, 7)}` : '';
  }

  // shortcut: o formato de jogo.data no JSON não foi verificado; aceita "yyyy-mm-dd..." ou algo que o Date entenda
  private diaJogo(j: JogoData): string {
    const s = String(j.data ?? '');
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) { return s.substring(0, 10); }
    const d = new Date(j.data);
    return isNaN(d.getTime()) ? '' : this.isoLocal(d);
  }

  private isoLocal(d: Date): string {
    const p = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }

  private isoDeInt(v: number): string {
    const s = String(v);
    return `${s.substring(0, 4)}-${s.substring(4, 6)}-${s.substring(6, 8)}`;
  }

  private paraDate(v: number): Date {
    return new Date(Math.floor(v / 10000), Math.floor(v / 100) % 100 - 1, v % 100, 12);
  }

  /** 2.ª feira (yyyymmdd) da semana do dia, para abrir o treino no Micro Ciclo. */
  private segundaDe(v: number): number {
    const d = this.paraDate(v);
    d.setDate(d.getDate() - (d.getDay() + 6) % 7);
    return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
  }
}

/**
 * Próximo aniversário (hoje incluído) de uma data AAAAMMDD; null se a data não for válida.
 * Quem nasceu a 29/02 faz anos a 28/02 nos anos que não são bissextos.
 */
export function aniversarioDe(dataNascimento: number, hoje: Date): Date | null {
  const n = Number(dataNascimento) || 0;
  const ano = Math.floor(n / 10000), mes = Math.floor(n / 100) % 100, dia = n % 100;
  if (ano < 1900 || mes < 1 || mes > 12 || dia < 1 || dia > 31) { return null; }
  const em = (a: number) => {
    const ultimo = new Date(a, mes, 0).getDate();
    return new Date(a, mes - 1, Math.min(dia, ultimo));
  };
  const d = em(hoje.getFullYear());
  return d < hoje ? em(hoje.getFullYear() + 1) : d;
}

/** Jogadores e staff que fazem anos hoje ou nos 6 dias seguintes, por ordem de data. */
export function calculaAniversarios(e: EquipaData, agora: Date): { id: number; nome: string; staff: boolean; quando: string; idade: number; hoje: boolean }[] {
  const hoje = new Date(agora);
  hoje.setHours(0, 0, 0, 0);
  const pessoas = [
    ...(e.jogadores ?? []).map(j => ({ id: j.id, nome: j.nome, data: j.data_nascimento, staff: false })),
    ...(e.staff ?? []).map(s => ({ id: s.id, nome: s.nome, data: s.data_nascimento, staff: true }))
  ];
  const lista: { id: number; nome: string; staff: boolean; quando: string; idade: number; hoje: boolean; dias: number }[] = [];
  const vistos = new Set<string>();
  for (const p of pessoas) {
    const d = aniversarioDe(p.data, hoje);
    if (!d || vistos.has(`${p.staff}-${p.id}`)) { continue; }
    const dias = Math.round((d.getTime() - hoje.getTime()) / 86400000);
    if (dias > 6) { continue; }
    vistos.add(`${p.staff}-${p.id}`);
    const quando = dias === 0 ? 'Hoje' : dias === 1 ? 'Amanhã'
      : d.toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'numeric' });
    lista.push({ id: p.id, nome: p.nome, staff: p.staff, quando, idade: d.getFullYear() - Math.floor(p.data / 10000), hoje: dias === 0, dias });
  }
  return lista.sort((a, b) => a.dias - b.dias || a.nome.localeCompare(b.nome, 'pt'));
}
