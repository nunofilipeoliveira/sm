import { Component, ElementRef, OnDestroy, OnInit, QueryList, ViewChildren } from '@angular/core';
import { LoginServiceService } from '../../services/login-service.service';
import { Router } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Chart, registerables } from 'chart.js';
import { normalizar } from '../administracao/convite-link';
import { descarregaCsv } from '../administracao/importar/csv-leitor';
import { UtilizadorData } from '../gestaoutilizador/UtilizadorData';

Chart.register(...registerables);

const DIA_MS = 86400000;
const DIAS_SEMANA = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

// "2024-03-24 16:34:26.666" (Timestamp.toString do backend) como hora local. new Date() não lê este formato no Safari.
export function lerData(texto: string | null | undefined): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/.exec(texto ?? '');
  return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] ?? 0)) : null;
}

// Vazio com o backend antigo (sem o método)
function textoMetodo(metodo: string): string {
  return metodo === 'PASSKEY' ? 'Impressão digital' : metodo === 'PALAVRA_PASSE' ? 'Palavra-passe' : '';
}

function inicioDia(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

// Data local para <input type="date"> e chave de dia
function isoDia(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

interface Linha {
  nome: string;
  nomePessoa: string;
  clube: string;
  chave: string;     // nome + clube: o mesmo user pode existir em dois clubes
  data: Date;
  metodo: string;
  pesquisa: string;
}

interface Grafico {
  id: string;
  titulo: string;
  horizontal?: boolean;
  largo?: boolean;
  labels: string[];
  valores: number[];
  resumo: string;
}

type Periodo = 'hoje' | '7' | '30' | 'tudo' | 'personalizado';

@Component({
  selector: 'historico-logins',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './historico-logins.component.html',
  styleUrls: ['../administracao/admin-seccao.css', './historico-logins.component.css']
})
export class HistoricoLoginsComponent implements OnInit, OnDestroy {

  @ViewChildren('grafico') canvases?: QueryList<ElementRef<HTMLCanvasElement>>;

  constructor(private loginws: LoginServiceService, private router: Router) { }

  readonly periodos: { id: Periodo; rotulo: string }[] = [
    { id: 'hoje', rotulo: 'Hoje' }, { id: '7', rotulo: '7 dias' }, { id: '30', rotulo: '30 dias' },
    { id: 'tudo', rotulo: 'Tudo' }, { id: 'personalizado', rotulo: 'Personalizado' }
  ];
  readonly opcoesInativo = [7, 30, 60, 90];
  readonly tamanhoPagina = 25;

  spinner = false;
  erro = '';
  linhas: Linha[] = [];
  clubes: string[] = [];
  utilizadores: { chave: string; rotulo: string }[] = [];
  maisAntigo: Date | null = null;

  // Filtros
  periodo: Periodo = '30';
  dataInicial = '';
  dataFinal = '';
  clube = '';
  utilizador = '';
  pesquisa = '';
  erroDatas = '';

  // Resultado
  filtrados: Linha[] = [];
  inicio = new Date();
  fim = new Date();
  totalUtilizadores = 0;
  mediaDia = '0';
  horaPico = '';
  graficos: Grafico[] = [];
  topUtilizadores: { nome: string; nomePessoa: string; clube: string; total: number; ultimo: Date; chave: string }[] = [];

  // Tabela
  ordem: 'data' | 'nome' | 'clube' = 'data';
  sentido: 'asc' | 'desc' = 'desc';
  pagina = 0;

  // Contas do clube atual sem acesso
  contas: UtilizadorData[] | null = null;
  erroContas = '';
  diasInativo = 30;
  inativos: UtilizadorData[] = [];
  inativosPorPerfil = '';

  private charts: Chart[] = [];

  ngOnInit() {
    if (!this.loginws.isSuperUtilizador()) {
      this.router.navigate(['equipa']);
      return;
    }
    this.carregar();
    this.carregarContas();
  }

  ngOnDestroy() {
    this.charts.forEach(c => c.destroy());
  }

  carregar() {
    this.spinner = true;
    this.erro = '';
    this.loginws.getHistoricoLogins().subscribe({
      next: (data: historicologinsdata[]) => {
        this.linhas = (data || []).map(h => {
          const data = lerData(h.dataHistorico);
          const nome = h.nome ?? '';
          const clube = h.tenant_name ?? '';
          const nomePessoa = h.nomeUtilizador ?? '';
          return data ? { nome, nomePessoa, clube, chave: `${nome}|${clube}`, data, metodo: h.metodo ?? '', pesquisa: normalizar(`${nome} ${nomePessoa} ${clube}`) } : null;
        }).filter((l): l is Linha => l !== null);
        this.maisAntigo = this.linhas.reduce<Date | null>((m, l) => !m || l.data < m ? l.data : m, null);
        this.clubes = [...new Set(this.linhas.map(l => l.clube))].sort((a, b) => a.localeCompare(b, 'pt'));
        this.montarUtilizadores();
        this.spinner = false;
        this.aplicar();
      },
      error: (err) => {
        this.erro = err?.status === 403 ? 'Sem acesso ao histórico de logins.' : 'Não foi possível carregar o histórico de logins.';
        this.spinner = false;
      }
    });
  }

  private carregarContas() {
    this.loginws.getAllUser().subscribe({
      next: (data: UtilizadorData[]) => {
        this.contas = data || [];
        this.calcularInativos();
      },
      error: () => this.erroContas = 'Não foi possível carregar as contas do clube.'
    });
  }

  get muitosClubes(): boolean {
    return this.clubes.length > 1;
  }

  // shortcut: o backend devolve só os 500 logins mais recentes (LIMIT 500); se vier esse número, o histórico está cortado
  get historicoCortado(): boolean {
    return this.linhas.length >= 500;
  }

  get temFiltros(): boolean {
    return this.periodo !== '30' || !!this.clube || !!this.utilizador || !!this.pesquisa.trim();
  }

  private montarUtilizadores() {
    const mapa = new Map<string, string>();
    this.linhas.filter(l => !this.clube || l.clube === this.clube)
      .forEach(l => mapa.set(l.chave, this.muitosClubes && !this.clube ? `${l.nome} (${l.clube})` : l.nome));
    this.utilizadores = [...mapa].map(([chave, rotulo]) => ({ chave, rotulo }))
      .sort((a, b) => a.rotulo.localeCompare(b.rotulo, 'pt'));
    if (this.utilizador && !mapa.has(this.utilizador)) { this.utilizador = ''; }
  }

  escolherPeriodo(p: Periodo) {
    this.periodo = p;
    if (p === 'personalizado' && !this.dataInicial && !this.dataFinal) {
      this.dataInicial = isoDia(new Date(Date.now() - 29 * DIA_MS));
      this.dataFinal = isoDia(new Date());
    }
    this.aplicar();
  }

  mudarClube() {
    this.montarUtilizadores();
    this.aplicar();
  }

  verUtilizador(chave: string) {
    this.utilizador = chave;
    this.aplicar();
  }

  limparFiltros() {
    this.periodo = '30';
    this.clube = '';
    this.utilizador = '';
    this.pesquisa = '';
    this.montarUtilizadores();
    this.aplicar();
  }

  // Intervalo [inicio, fim] do período escolhido, em dias inteiros
  private calcularPeriodo(): boolean {
    const hoje = inicioDia(new Date());
    this.erroDatas = '';
    let inicio = hoje;
    let fim = hoje;
    if (this.periodo === '7' || this.periodo === '30') {
      inicio = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - (+this.periodo - 1));
    } else if (this.periodo === 'tudo') {
      inicio = this.maisAntigo ? inicioDia(this.maisAntigo) : hoje;
    } else if (this.periodo === 'personalizado') {
      const de = lerData(this.dataInicial ? this.dataInicial + ' 00:00' : '');
      const ate = lerData(this.dataFinal ? this.dataFinal + ' 00:00' : '');
      inicio = de ?? (this.maisAntigo ? inicioDia(this.maisAntigo) : hoje);
      fim = ate ?? hoje;
      if (inicio > fim) {
        this.erroDatas = 'A data inicial é posterior à data final.';
        return false;
      }
    }
    this.inicio = inicio;
    this.fim = new Date(fim.getFullYear(), fim.getMonth(), fim.getDate(), 23, 59, 59, 999);
    return true;
  }

  aplicar() {
    this.pagina = 0;
    const valido = this.calcularPeriodo();
    const termo = normalizar(this.pesquisa.trim());
    this.filtrados = !valido ? [] : this.linhas.filter(l =>
      l.data >= this.inicio && l.data <= this.fim
      && (!this.clube || l.clube === this.clube)
      && (!this.utilizador || l.chave === this.utilizador)
      && (!termo || l.pesquisa.includes(termo)));
    this.ordenar();
    this.analisar();
    // Os canvas só existem depois de o Angular desenhar a vista
    setTimeout(() => this.desenhar());
  }

  private analisar() {
    const f = this.filtrados;
    const porUser = new Map<string, { nome: string; nomePessoa: string; clube: string; total: number; ultimo: Date; chave: string }>();
    const porHora = new Array(24).fill(0);
    const porSemana = new Array(7).fill(0);
    const porDia = new Map<string, number>();
    const porClube = new Map<string, number>();

    for (const l of f) {
      const u = porUser.get(l.chave) ?? { nome: l.nome, nomePessoa: l.nomePessoa, clube: l.clube, total: 0, ultimo: l.data, chave: l.chave };
      u.total++;
      if (l.data > u.ultimo) { u.ultimo = l.data; }
      porUser.set(l.chave, u);
      porHora[l.data.getHours()]++;
      porSemana[(l.data.getDay() + 6) % 7]++;
      const dia = isoDia(l.data);
      porDia.set(dia, (porDia.get(dia) ?? 0) + 1);
      porClube.set(l.clube, (porClube.get(l.clube) ?? 0) + 1);
    }

    this.totalUtilizadores = porUser.size;
    this.topUtilizadores = [...porUser.values()]
      .sort((a, b) => b.total - a.total || b.ultimo.getTime() - a.ultimo.getTime()).slice(0, 10);

    // Todos os dias do período, com zero onde não houve acessos
    const diasLabels: string[] = [];
    const diasValores: number[] = [];
    for (let d = new Date(this.inicio); d <= this.fim; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
      diasLabels.push(`${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`);
      diasValores.push(porDia.get(isoDia(d)) ?? 0);
    }
    this.mediaDia = (diasValores.length ? f.length / diasValores.length : 0).toFixed(1).replace('.', ',');

    const horasLabels = porHora.map((_, h) => `${h}h`);
    const pico = porHora.indexOf(Math.max(...porHora));
    this.horaPico = f.length ? `${pico}h-${pico + 1}h` : '';

    const clubesOrd = [...porClube].sort((a, b) => b[1] - a[1]);

    this.graficos = [
      { id: 'dias', titulo: 'Logins por dia', largo: true,
        labels: diasLabels, valores: diasValores, resumo: this.resumoMaximo(diasLabels, diasValores) },
      { id: 'horas', titulo: 'Logins por hora do dia',
        labels: horasLabels, valores: porHora, resumo: this.resumoMaximo(horasLabels, porHora) },
      { id: 'semana', titulo: 'Logins por dia da semana',
        labels: DIAS_SEMANA, valores: porSemana, resumo: this.resumoMaximo(DIAS_SEMANA, porSemana) }
    ];
    if (this.muitosClubes && !this.clube) {
      this.graficos.push({ id: 'clubes', titulo: 'Logins por clube', horizontal: true,
        labels: clubesOrd.map(c => c[0]), valores: clubesOrd.map(c => c[1]),
        resumo: this.resumoMaximo(clubesOrd.map(c => c[0]), clubesOrd.map(c => c[1])) });
    }
  }

  private resumoMaximo(labels: string[], valores: number[]): string {
    const max = Math.max(0, ...valores);
    if (max === 0) { return 'Sem logins.'; }
    return `Mais logins: ${labels[valores.indexOf(max)]}, com ${max}.`;
  }

  private desenhar() {
    this.charts.forEach(c => c.destroy());
    this.charts = [];
    const estilo = getComputedStyle(document.documentElement);
    const cor = estilo.getPropertyValue('--sm-primary').trim() || '#273890';
    const linha = estilo.getPropertyValue('--sm-line').trim() || '#e1e5ec';
    const texto = estilo.getPropertyValue('--sm-ink-2').trim() || '#5a6475';

    this.canvases?.forEach((ref, i) => {
      const g = this.graficos[i];
      if (!g) { return; }
      this.charts.push(new Chart(ref.nativeElement, {
        type: 'bar',
        data: { labels: g.labels, datasets: [{ label: 'Logins', data: g.valores, backgroundColor: cor, borderRadius: 3, maxBarThickness: 36 }] },
        options: {
          indexAxis: g.horizontal ? 'y' : 'x',
          responsive: true,
          maintainAspectRatio: false,
          animation: false,
          plugins: { legend: { display: false } },
          scales: {
            [g.horizontal ? 'x' : 'y']: { beginAtZero: true, ticks: { precision: 0, color: texto }, grid: { color: linha } },
            [g.horizontal ? 'y' : 'x']: { ticks: { color: texto, maxTicksLimit: g.id === 'dias' ? 12 : undefined, autoSkip: true }, grid: { display: false } }
          }
        }
      }));
    });
  }

  // Tabela
  ordenarPor(campo: 'data' | 'nome' | 'clube') {
    if (this.ordem === campo) {
      this.sentido = this.sentido === 'asc' ? 'desc' : 'asc';
    } else {
      this.ordem = campo;
      this.sentido = campo === 'data' ? 'desc' : 'asc';
    }
    this.pagina = 0;
    this.ordenar();
  }

  ariaSort(campo: string): string {
    return this.ordem !== campo ? 'none' : (this.sentido === 'asc' ? 'ascending' : 'descending');
  }

  private ordenar() {
    const s = this.sentido === 'asc' ? 1 : -1;
    const porData = (a: Linha, b: Linha) => a.data.getTime() - b.data.getTime();
    this.filtrados = [...this.filtrados].sort((a, b) => {
      if (this.ordem === 'data') { return s * porData(a, b); }
      const r = (this.ordem === 'nome' ? a.nome : a.clube).localeCompare(this.ordem === 'nome' ? b.nome : b.clube, 'pt');
      return s * r || -porData(a, b);
    });
  }

  get paginaAtual(): Linha[] {
    return this.filtrados.slice(this.pagina * this.tamanhoPagina, (this.pagina + 1) * this.tamanhoPagina);
  }

  get totalPaginas(): number {
    return Math.max(1, Math.ceil(this.filtrados.length / this.tamanhoPagina));
  }

  exportarCsv() {
    const p = (n: number) => String(n).padStart(2, '0');
    descarregaCsv(`historico-logins-${isoDia(new Date())}.csv`, [
      ['Utilizador', 'Nome', 'Clube', 'Data', 'Hora', 'Método'],
      ...this.filtrados.map(l => [l.nome, l.nomePessoa, l.clube, `${p(l.data.getDate())}/${p(l.data.getMonth() + 1)}/${l.data.getFullYear()}`,
        `${p(l.data.getHours())}:${p(l.data.getMinutes())}`, textoMetodo(l.metodo)])
    ]);
  }

  // Contas ativas do clube atual sem login há mais de N dias (ultimoAcesso vem de toda a tabela logins, sem limite)
  escolherDiasInativo(n: number) {
    this.diasInativo = n;
    this.calcularInativos();
  }

  private calcularInativos() {
    const limite = Date.now() - this.diasInativo * DIA_MS;
    this.inativos = (this.contas ?? [])
      .filter(c => c.estado === '1' && (!c.ultimoAcesso || c.ultimoAcesso < limite))
      .sort((a, b) => (a.ultimoAcesso ?? 0) - (b.ultimoAcesso ?? 0) || (a.nome ?? '').localeCompare(b.nome ?? '', 'pt'));
    const porPerfil = new Map<string, number>();
    this.inativos.forEach(c => porPerfil.set(c.perfil || 'Sem perfil', (porPerfil.get(c.perfil || 'Sem perfil') ?? 0) + 1));
    this.inativosPorPerfil = [...porPerfil].sort((a, b) => b[1] - a[1]).map(([p, n]) => `${n} ${p}`).join(', ');
  }

  get contasAtivas(): number {
    return (this.contas ?? []).filter(c => c.estado === '1').length;
  }
}
