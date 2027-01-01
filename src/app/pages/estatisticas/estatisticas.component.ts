import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { EquipaService } from '../../services/equipa.service';
import { JogoService } from '../../services/jogo.service';
import { EstatisticaGR, EstatisticaJogador } from './EstatisticasData';
import { JogoData, JogadorJogo } from '../lista-jogos/jogoData';
import { EquipaData } from '../equipa/equipaData';
import { normalizar } from '../administracao/convite-link';
import { NomeGrPipe } from '../../shared/nome-gr';

@Component({
  selector: 'estatisticas',
  standalone: true,
  imports: [CommonModule, FormsModule, NomeGrPipe],
  templateUrl: './estatisticas.component.html',
  styleUrls: ['../administracao/admin-seccao.css', './estatisticas.component.css']
})
export class EstatisticasComponent implements OnInit {
  estatisticas: EstatisticaJogador[] = [];
  competicoes: string[] = [];
  filtroCompeticao: string = 'todas';
  loading: boolean = true;
  jogos: JogoData[] = [];
  jogosBackup: JogoData[] = [];
  sortField: string = 'nome';
  sortDirection: 'asc' | 'desc' = 'asc';
  filtro: string = 'todos';
  hasEquipaB: boolean = true;
  startDate: string = '';
  endDate: string = '';
  showAdvanced: boolean = false;
  pesquisa: string = '';
  estatisticasGR: EstatisticaGR[] = [];
  sortFieldGR: string = 'jogos'; // R25: por omissão, jogos como GR (desc)
  sortDirectionGR: 'asc' | 'desc' = 'desc';

  // Colunas da tabela Guarda-redes (as de golos sofridos por tipo só na vista detalhada; P e LD já têm coluna própria)
  readonly colunasGR: { campo: keyof EstatisticaGR; rotulo: string; titulo: string; detalhe?: boolean }[] = [
    { campo: 'jogos', rotulo: 'Jogos', titulo: 'Jogos como GR' },
    { campo: 'golos_sofridos', rotulo: 'Sofridos', titulo: 'Golos sofridos' },
    { campo: 'media', rotulo: 'Média', titulo: 'Golos sofridos por jogo' },
    { campo: 'golos_s_normal', rotulo: 'Sof. Normal', titulo: 'Golos sofridos normais', detalhe: true },
    { campo: 'golos_s_pp', rotulo: 'Sof. PP', titulo: 'Golos sofridos em Power Play', detalhe: true },
    { campo: 'golos_s_up', rotulo: 'Sof. UP', titulo: 'Golos sofridos em Under Play', detalhe: true },
    { campo: 'penalty_defesa', rotulo: 'Pen. Def.', titulo: 'Penalties defendidos' },
    { campo: 'golos_s_p', rotulo: 'Pen. Sof.', titulo: 'Penalties sofridos' },
    { campo: 'pctPenalty', rotulo: '% Pen.', titulo: 'Percentagem de penalties defendidos' },
    { campo: 'ld_defesa', rotulo: 'LD Def.', titulo: 'Livres diretos defendidos' },
    { campo: 'golos_s_ld', rotulo: 'LD Sof.', titulo: 'Livres diretos sofridos' },
    { campo: 'pctLD', rotulo: '% LD', titulo: 'Percentagem de livres diretos defendidos' }
  ];

  // Colunas da vista detalhada (mesma ordem de antes)
  readonly colunasAvancadas: { campo: keyof EstatisticaJogador; rotulo: string; titulo: string }[] = [
    { campo: 'golos_normal', rotulo: 'Golo Normal', titulo: 'Golos Normais' },
    { campo: 'golos_p', rotulo: 'Golo Penalty', titulo: 'Golos de Penalty' },
    { campo: 'golos_ld', rotulo: 'Golo LD', titulo: 'Golos de Livre Direto' },
    { campo: 'golos_pp', rotulo: 'Golo PP', titulo: 'Golos de Power Play' },
    { campo: 'golos_up', rotulo: 'Golo UP', titulo: 'Golos de Under Play' },
    { campo: 'assistencias', rotulo: 'Assist.', titulo: 'Assistências' },
    { campo: 'recuperacoes_bola', rotulo: 'Rcp Bola', titulo: 'Recuperações de Bola' },
    { campo: 'perdas_bola', rotulo: 'Perda Bola', titulo: 'Perdas de Bola' },
    { campo: 'remates', rotulo: 'Remates', titulo: 'Remates' },
    { campo: 'faltas', rotulo: 'Faltas', titulo: 'Faltas' },
    { campo: 'penalty_falhado', rotulo: 'Pen. Fal.', titulo: 'Penalties Falhados' },
    { campo: 'ld_falhado', rotulo: 'LD Fal.', titulo: 'Livres Diretos Falhados' }
  ];
  jogosFiltrados: number = 0;

  constructor(private equipaService: EquipaService, private jogoService: JogoService) { }

  ngOnInit(): void {
    this.filtroCompeticao = 'todas';
    this.loadData();
  }

  loadData(): void {
    this.loading = true;
    this.equipaService.ensureEquipaLoaded().subscribe({
      next: (equipa: EquipaData) => {
        if (equipa.id !== undefined) {
          this.jogoService.getAllJogosByEquipa(equipa.id).subscribe({
            next: (jogosLoaded: JogoData[]) => {
              this.jogos = jogosLoaded;
              this.jogosBackup = jogosLoaded;
              this.hasEquipaB = jogosLoaded.some(jogo => jogo.tipoEquipa === 'B');
              if (!this.hasEquipaB) {
                this.filtro = 'todos';
              }
              this.competicoes = [];
              // Collect competitions
              jogosLoaded.forEach(jogo => {
                if (jogo.estado === 'CONCLUIDO' && !this.competicoes.includes(jogo.competicao_nome)) {
                  this.competicoes.push(jogo.competicao_nome);
                }
              });
              // Load players for each completed game
              let completedRequests = 0;
              jogosLoaded.forEach(jogo => {
                if (jogo.estado === 'CONCLUIDO') {
                  this.jogoService.getJogoById(jogo.id).subscribe({
                    next: (jogoCompleto: JogoData) => {
                      jogo.jogadores = jogoCompleto.jogadores;
                      jogo.config = jogoCompleto.config; // modo de registo, para os minutos de GR
                      completedRequests++;
                      if (completedRequests === jogosLoaded.filter(j => j.estado === 'CONCLUIDO').length) {
                        this.applyFilters();
                        this.loading = false;
                      }
                    }
                  });
                }
              });
              if (jogosLoaded.filter(j => j.estado === 'CONCLUIDO').length === 0) {
                this.loading = false;
              }
            },
            error: (error) => {
              console.error('Erro ao carregar jogos:', error);
              this.loading = false;
            }
          });
        } else {
          this.loading = false;
        }
      },
      error: (error) => {
        console.error('Erro ao carregar equipa:', error);
        this.loading = false;
      }
    });
  }

  calculateEstatisticas(jogosParm: JogoData[]): void {
    const statsMap = new Map<number, EstatisticaJogador>();
    const grMap = new Map<number, EstatisticaGR>();

    jogosParm.forEach(jogo => {
      if (jogo.estado === 'CONCLUIDO') {
        jogo.jogadores.forEach((jogador: JogadorJogo) => {
          if (jogador.estado === 'INDISPONÍVEL') { return; } // R30, Q11: um indisponível não jogou
          if (!statsMap.has(jogador.id_jogador)) {
            statsMap.set(jogador.id_jogador, {
              id_jogador: jogador.id_jogador,
              nome: jogador.nome,
              gr: !!jogador.guarda_redes,
              jogos: 0,
              golos: 0,
              cartao_amarelo: 0,
              cartao_azul: 0,
              cartao_vermelho: 0,
              // Estatísticas detalhadas de golos
              golos_p: 0,
              golos_ld: 0,
              golos_pp: 0,
              golos_up: 0,
              golos_normal: 0,
              golos_s_p: 0,
              golos_s_ld: 0,
              golos_s_up: 0,
              golos_s_pp: 0,
              golos_s_normal: 0,
              // Estatísticas de jogo
              assistencias: 0,
              recuperacoes_bola: 0,
              perdas_bola: 0,
              remates: 0,
              faltas: 0,
              // Estatísticas específicas
              penalty_defesa: 0,
              ld_defesa: 0,
              penalty_falhado: 0,
              ld_falhado: 0
            });
          }
          const stat = statsMap.get(jogador.id_jogador)!;
          stat.jogos += 1;

          // Estatísticas básicas
          stat.golos += (jogador.golos_normal || 0) + (jogador.golos_p || 0) + (jogador.golos_ld || 0) + (jogador.golos_up || 0) + (jogador.golos_pp || 0);
          stat.cartao_amarelo += jogador.amarelo || 0;
          stat.cartao_azul += jogador.azul || 0;
          stat.cartao_vermelho += jogador.vermelho || 0;

          // Estatísticas detalhadas de golos
          stat.golos_p += jogador.golos_p || 0;
          stat.golos_ld += jogador.golos_ld || 0;
          stat.golos_pp += jogador.golos_pp || 0;
          stat.golos_up += jogador.golos_up || 0;
          stat.golos_normal += jogador.golos_normal || 0;
          stat.golos_s_p += jogador.golos_s_p || 0;
          stat.golos_s_ld += jogador.golos_s_ld || 0;
          stat.golos_s_up += jogador.golos_s_up || 0;
          stat.golos_s_pp += jogador.golos_s_pp || 0;
          stat.golos_s_normal += jogador.golos_s_normal || 0;

          // Estatísticas de jogo
          stat.assistencias += jogador.assistencias || 0;
          stat.recuperacoes_bola += jogador.recuperacoes_bola || 0;
          stat.perdas_bola += jogador.perdas_bola || 0;
          stat.remates += jogador.remates || 0;
          stat.faltas += jogador.faltas || 0;

          // Estatísticas específicas
          stat.penalty_defesa += jogador.penalty_defesa || 0;
          stat.ld_defesa += jogador.ld_defesa || 0;
          stat.penalty_falhado += jogador.penalty_falhado || 0;
          stat.ld_falhado += jogador.ld_falhado || 0;

          // Tabela Guarda-redes: só os jogos em que foi GR do jogo, convocado (R23)
          if (jogador.estado === 'CONVOCADO' && jogador.gr) {
            this.acumulaGR(grMap, jogo, jogador);
          }
        });
      }
    });

    this.estatisticas = Array.from(statsMap.values());
    if (this.sortField) {
      this.sortEstatisticas();
    } else {
      this.estatisticas.sort((a, b) => a.nome.localeCompare(b.nome));
    }

    const pct = (def: number, sof: number) => def + sof > 0 ? def / (def + sof) * 100 : null;
    this.estatisticasGR = Array.from(grMap.values()).map(g => ({
      ...g,
      media: g.golos_sofridos / g.jogos,
      pctPenalty: pct(g.penalty_defesa, g.golos_s_p),
      pctLD: pct(g.ld_defesa, g.golos_s_ld)
    }));
    this.sortEstatisticasGR();
  }

  private acumulaGR(grMap: Map<number, EstatisticaGR>, jogo: JogoData, jogador: JogadorJogo): void {
    let g = grMap.get(jogador.id_jogador);
    if (!g) {
      g = {
        id_jogador: jogador.id_jogador, nome: jogador.nome, gr: !!jogador.guarda_redes, jogos: 0, golos_sofridos: 0,
        golos_s_normal: 0, golos_s_p: 0, golos_s_ld: 0, golos_s_pp: 0, golos_s_up: 0, penalty_defesa: 0, ld_defesa: 0,
        cartao_amarelo: 0, cartao_azul: 0, cartao_vermelho: 0, segundos: 0, jogosCronometro: 0,
        media: 0, pctPenalty: null, pctLD: null
      };
      grMap.set(jogador.id_jogador, g);
    }
    g.jogos += 1;
    g.golos_s_normal += jogador.golos_s_normal || 0;
    g.golos_s_p += jogador.golos_s_p || 0;
    g.golos_s_ld += jogador.golos_s_ld || 0;
    g.golos_s_pp += jogador.golos_s_pp || 0;
    g.golos_s_up += jogador.golos_s_up || 0;
    g.golos_sofridos += (jogador.golos_s_normal || 0) + (jogador.golos_s_p || 0) + (jogador.golos_s_ld || 0) +
      (jogador.golos_s_pp || 0) + (jogador.golos_s_up || 0);
    g.penalty_defesa += jogador.penalty_defesa || 0;
    g.ld_defesa += jogador.ld_defesa || 0;
    g.cartao_amarelo += jogador.amarelo || 0;
    g.cartao_azul += jogador.azul || 0;
    g.cartao_vermelho += jogador.vermelho || 0;
    if (jogo.config?.modo_registo?.toUpperCase() === 'CRONOMETRO') {
      g.segundos += jogador.tempoJogoSegundos || 0;
      g.jogosCronometro += 1;
    }
  }

  get colunasGRVisiveis() {
    return this.colunasGR.filter(c => !c.detalhe || this.showAdvanced);
  }

  get visiveisGR(): EstatisticaGR[] {
    const termo = normalizar(this.pesquisa.trim());
    return termo ? this.estatisticasGR.filter(e => normalizar(e.nome).includes(termo)) : this.estatisticasGR;
  }

  /** Valor mostrado numa coluna da tabela Guarda-redes. */
  valorGR(g: EstatisticaGR, campo: keyof EstatisticaGR): string | number {
    if (campo === 'media') { return g.media.toFixed(1).replace('.', ','); }
    if (campo === 'pctPenalty' || campo === 'pctLD') { const v = g[campo]; return v === null ? '-' : Math.round(v) + '%'; }
    return g[campo] as number;
  }

  minutosGR(g: EstatisticaGR): string {
    return g.jogosCronometro === 0 ? '-' : Math.round(g.segundos / 60) + ' (em ' + g.jogosCronometro + ' de ' + g.jogos + ' jogos)';
  }

  ariaSortGR(campo: string): string | null {
    if (this.sortFieldGR !== campo) { return 'none'; }
    return this.sortDirectionGR === 'asc' ? 'ascending' : 'descending';
  }

  sortByGR(field: string): void {
    if (this.sortFieldGR === field) {
      this.sortDirectionGR = this.sortDirectionGR === 'asc' ? 'desc' : 'asc';
    } else {
      this.sortFieldGR = field;
      this.sortDirectionGR = field === 'nome' ? 'asc' : 'desc';
    }
    this.sortEstatisticasGR();
  }

  // Minutos ordenam pelos segundos; "-" (null) fica sempre no fim
  private sortEstatisticasGR(): void {
    const campo = (this.sortFieldGR === 'minutos' ? 'segundos' : this.sortFieldGR) as keyof EstatisticaGR;
    const dir = this.sortDirectionGR === 'asc' ? 1 : -1;
    const valor = (g: EstatisticaGR) => campo === 'segundos' && g.jogosCronometro === 0 ? null : g[campo];
    this.estatisticasGR.sort((a, b) => {
      const av = valor(a), bv = valor(b);
      if (av === null || av === undefined) { return bv === null || bv === undefined ? 0 : 1; }
      if (bv === null || bv === undefined) { return -1; }
      if (typeof av === 'string') { return av.localeCompare(String(bv), 'pt') * dir; }
      return ((av as number) - (bv as number)) * dir;
    });
  }


  filtrarEquipas() {
    this.applyFilters();
  }

  setFiltro(filtro: string): void {
    this.filtroCompeticao = filtro;
    this.applyFilters();
  }

  onDateChange(): void {
    this.applyFilters();
  }

  // Pesquisa só no cliente: não mexe nos cálculos, apenas nas linhas mostradas
  get visiveis(): EstatisticaJogador[] {
    const termo = normalizar(this.pesquisa.trim());
    return termo ? this.estatisticas.filter(e => normalizar(e.nome).includes(termo)) : this.estatisticas;
  }

  get temFiltros(): boolean {
    return this.filtro !== 'todos' || this.filtroCompeticao !== 'todas' || !!this.startDate || !!this.endDate;
  }

  limparFiltros(): void {
    this.filtro = 'todos';
    this.filtroCompeticao = 'todas';
    this.startDate = '';
    this.endDate = '';
    this.applyFilters();
  }

  ariaSort(campo: string): string | null {
    if (this.sortField !== campo) { return 'none'; }
    return this.sortDirection === 'asc' ? 'ascending' : 'descending';
  }

  applyFilters(): void {
    let filteredJogos = this.jogosBackup;

    // Apply team filter
    if (this.filtro === 'equipa_a') {
      filteredJogos = filteredJogos.filter(jogo => jogo.tipoEquipa !== 'B');
    } else if (this.filtro === 'equipa_b') {
      filteredJogos = filteredJogos.filter(jogo => jogo.tipoEquipa === 'B');
    }

    // Apply competition filter
    if (this.filtroCompeticao !== 'todas') {
      filteredJogos = filteredJogos.filter(jogo => jogo.competicao_nome === this.filtroCompeticao);
    }

    // Apply date range filter
    if (this.startDate) {
      const start = new Date(this.startDate);
      filteredJogos = filteredJogos.filter(jogo => new Date(jogo.data) >= start);
    }
    if (this.endDate) {
      const end = new Date(this.endDate);
      end.setHours(23, 59, 59, 999); // Include the entire end date
      filteredJogos = filteredJogos.filter(jogo => new Date(jogo.data) <= end);
    }

    this.jogosFiltrados = filteredJogos.filter(jogo => jogo.estado === 'CONCLUIDO').length;
    this.calculateEstatisticas(filteredJogos);
  }

  sortBy(field: string): void {
    if (this.sortField === field) {
      this.sortDirection = this.sortDirection === 'asc' ? 'desc' : 'asc';
    } else {
      this.sortField = field;
      // Nome de A a Z; números do maior para o menor (ex. melhores marcadores primeiro)
      this.sortDirection = field === 'nome' ? 'asc' : 'desc';
    }
    this.sortEstatisticas();
  }

  sortEstatisticas(): void {
    this.estatisticas.sort((a, b) => {
      let aValue: any = a[this.sortField as keyof EstatisticaJogador];
      let bValue: any = b[this.sortField as keyof EstatisticaJogador];
      if (typeof aValue === 'string') {
        const c = aValue.localeCompare(bValue, 'pt');
        return this.sortDirection === 'asc' ? c : -c;
      }
      if (this.sortDirection === 'asc') {
        return aValue > bValue ? 1 : -1;
      } else {
        return aValue < bValue ? 1 : -1;
      }
    });
  }
}
