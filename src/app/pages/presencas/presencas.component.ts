import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { PresencaService } from '../../services/presenca.service';
import { PdfService, AttendanceExportData, AttendanceRowPdf, AttendanceTreinoPdf } from '../../services/pdf.service';
import { faltouFisico, textoFisicos } from './presenca-fisico';
import { ClubConfigService, ClubConfig } from '../../services/club-config.service';
import { NgbTooltipModule, NgbDatepickerModule } from '@ng-bootstrap/ng-bootstrap';
import { EquipaService } from '../../services/equipa.service';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { RouterLink } from '@angular/router';
import moment, { Moment } from 'moment'
import { normalizar } from '../administracao/convite-link';
import { NomeGrPipe, nomeComGR } from '../../shared/nome-gr';


export interface AtletasDados {
  nome: string;
  presenca_treino: TreinosDados[];

}



export interface LinhaQuadro {
  nomeJogador: string;
  gr?: boolean | null; // guarda-redes na ficha (só atletas; o nome fica sem sufixo)
  idJogador: number;
  presenca_treino: TreinosDados[];
  count_treinos: number;
  count_presenca: number;
  count_falta_injustificada: number;
  count_falta_justificada: number;
  count_falta_lesao: number;
  count_falta_fisico?: number; // presenca-fisico
  escaloes?: EscalaoLinha[]; // presencas-outros-escaloes: decomposição por equipa
  aberta?: boolean;          // presencas-outros-escaloes: "Por escalão" aberto

}

/** presencas-outros-escaloes: opção do seletor "Escalões" */
export type OpcaoEscaloes = 'neste' | 'ambos' | 'outros';

/** presencas-outros-escaloes: contagens de um atleta numa equipa */
export interface EscalaoLinha {
  idEquipa: number;
  nome: string;
  propria: boolean; // equipa ativa
  p: number;
  fj: number;
  fi: number;
  fl: number;
  registos: number;
}

export interface TreinosDados {
  dia: string;
  presenca: string;
  presenca_1letra: string;
  motivo: string
  estilo_presenca: string;
  faltaFisico?: boolean; // presenca-fisico
  fisico?: string;       // presenca-fisico: texto para a dica
}



@Component({
  selector: 'presencas',
  standalone: true,
  imports: [FormsModule, CommonModule, NgbTooltipModule, MatButtonToggleModule, NgbDatepickerModule, MatSlideToggleModule, RouterLink, NomeGrPipe],
  templateUrl: './presencas.component.html',
  styleUrls: ['../administracao/admin-seccao.css', './presencas.component.css']
})
export class PresencasComponent implements OnInit {

  public altetas: AtletasDados[] = [];
  public treinos_selecionados: TreinosDados[] = [];
  public presencas: PresencaData[] = [];
  public linhasQuadro: LinhaQuadro[] = [];
  /** presenca-fisico: há estados de físico no período carregado */
  get comFisico(): boolean {
    return (this.presencas ?? []).some(p => p?.jogadoresPresenca?.some(j => j.fisicos?.length));
  }

  public linhasQuadroStaff: LinhaQuadro[] = [];

  public count_presenca_por_treino: number[] = [];

  presencasFiltradas: LinhaQuadro[] = []; // lista filtrada que será exibida na tabela
  presencasStaffFiltradas: LinhaQuadro[] = []; // lista filtrada que será exibida na tabela

  filtroNome: string = '';
  filtroNome2: string = '';
  filtroNomes: string[] = [];
  countFiltroNome: number = 1;

  spinner: boolean = false;
  public semRegistos: boolean = false;
  public erroCarregar: boolean = false;
  public filtro: string = "mes_atual";
  public filtro_datas: boolean = false;
  public filtro_dataInicio = {
    "year": 0,
    "month": 0,
    "day": 0
  }
  public filtro_dataFim = {
    "year": 0,
    "month": 0,
    "day": 0
  }

  modoResumo: boolean = true;

  // presencas-outros-escaloes: estado só do componente (não é guardado)
  escaloes: OpcaoEscaloes = 'neste';
  /** Treinos da equipa ativa; this.presencas passa a ser as colunas mostradas */
  presencasEquipa: PresencaData[] = [];
  /** Treinos noutras equipas do período carregado (null = ainda não pedidos) */
  presencasOutros: PresencaData[] | null = null;
  periodoIni: string = '';
  periodoFim: string = '';
  erroOutros: boolean = false;

  /** Descrição do período efetivamente carregado do backend (usada no PDF) */
  periodoDescricao: string = 'Todos os períodos';

  /** Estado do botão "Exportar PDF" */
  exportandoPDF: boolean = false;

  /** Configuração do clube (nome, logo e cores) usada no PDF */
  clubeConfig: ClubConfig | null = null;

  // Sorting properties
  sortColumn: string = '';
  sortDirection: 'asc' | 'desc' = 'asc';

  constructor(
    private presencaService: PresencaService,
    private equipaService: EquipaService,
    private pdfService: PdfService,
    private clubConfigService: ClubConfigService) { }

  loadQuadro() {

    for (let i = 0; i < this.presencas.length; i++) {
      console.log("Ciclo Ficha: ", this.presencas[i]);
      if (this.presencas[i].jogadoresPresenca != undefined) {
        for (let z = 0; z < this.presencas[i].jogadoresPresenca.length; z++) {

          const jogadortmp = this.linhasQuadro.filter(altetaQuadro => altetaQuadro.nomeJogador == this.presencas[i].jogadoresPresenca[z].nome_jogador);
          if (jogadortmp.length == 0) {
            const linhaAlteta: LinhaQuadro = { nomeJogador: this.presencas[i].jogadoresPresenca[z].nome_jogador, gr: this.presencas[i].jogadoresPresenca[z].gr, idJogador: this.presencas[i].jogadoresPresenca[z].id_jogador, presenca_treino: [], count_treinos: 0, count_presenca: 0, count_falta_injustificada: 0, count_falta_justificada: 0, count_falta_lesao: 0 }
            this.linhasQuadro.push(linhaAlteta);
          }
        }
      }

    }

    // presencas-outros-escaloes: o staff conta só os treinos da equipa ativa; em "Só noutros" as colunas
    // mostradas não têm staff, por isso usa-se presencasEquipa (no detalhe o staff fica oculto nessa opção)
    const colunasStaff = this.escaloes === 'outros' ? this.presencasEquipa : this.presencas;
    for (let i = 0; i < colunasStaff.length; i++) {
      console.log("carregar Quadro:", i, colunasStaff[i]);
      if (colunasStaff[i].staffPresenca != undefined) {
        for (let z = 0; z < colunasStaff[i].staffPresenca.length; z++) {

          const jogadortmp = this.linhasQuadroStaff.filter(staffQuadro => staffQuadro.nomeJogador == colunasStaff[i].staffPresenca[z].nome_staff);
          if (jogadortmp.length == 0) {
            const linhaAlteta: LinhaQuadro = { nomeJogador: colunasStaff[i].staffPresenca[z].nome_staff, idJogador: colunasStaff[i].staffPresenca[z].id_staff, presenca_treino: [], count_treinos: 0, count_presenca: 0, count_falta_injustificada: 0, count_falta_justificada: 0, count_falta_lesao: 0 }
            this.linhasQuadroStaff.push(linhaAlteta);
          }
        }
      }
    }


    //linhas quadro de jogador
    for (let i = 0; i < this.linhasQuadro.length; i++) {
      for (let z = 0; z < this.presencas.length; z++) {
        const tmpTreino: TreinosDados = { dia: "", presenca: "", motivo: "", estilo_presenca: "", presenca_1letra: "" };
        this.linhasQuadro[i].presenca_treino.push(tmpTreino);

        this.linhasQuadro[i].presenca_treino[z].dia = this.presencas[z].data.toString();

        const jogadortmp = this.presencas[z].jogadoresPresenca.filter(atletaTreino => atletaTreino.id_jogador == this.linhasQuadro[i].idJogador);
        if (jogadortmp.length == 0) {
          this.linhasQuadro[i].presenca_treino[z].motivo = ""
          this.linhasQuadro[i].presenca_treino[z].presenca = ""
        } else {

          if (jogadortmp[0].motivo != "") {
            this.linhasQuadro[i].presenca_treino[z].motivo = " | " + jogadortmp[0].motivo;
          }


          switch (jogadortmp[0].estado) {
            case "Presente":
              this.linhasQuadro[i].presenca_treino[z].presenca_1letra = "P"
              this.linhasQuadro[i].presenca_treino[z].estilo_presenca = "background-color: lightgreen;"
              this.linhasQuadro[i].count_presenca++;
              break;
            case "Ausente (Avisou)":
              this.linhasQuadro[i].presenca_treino[z].presenca_1letra = "A"
              this.linhasQuadro[i].presenca_treino[z].estilo_presenca = "background-color: palegoldenrod"
              this.linhasQuadro[i].count_falta_justificada++;
              break;
            case "Não convocado":
              this.linhasQuadro[i].presenca_treino[z].presenca_1letra = "N"
              this.linhasQuadro[i].presenca_treino[z].estilo_presenca = "background-color:lightgray"
              break;
            case "Ausente (Não Avisou)":
              this.linhasQuadro[i].presenca_treino[z].presenca_1letra = "F"
              this.linhasQuadro[i].presenca_treino[z].estilo_presenca = "background-color: gold;"
              this.linhasQuadro[i].count_falta_injustificada++;
              break;
            case "Lesão":
              this.linhasQuadro[i].presenca_treino[z].presenca_1letra = "L"
              this.linhasQuadro[i].presenca_treino[z].estilo_presenca = "background-color: BlueViolet;"
              this.linhasQuadro[i].count_falta_lesao++;
              break;
          }
          this.linhasQuadro[i].presenca_treino[z].presenca = jogadortmp[0].estado;
          if (this.escaloes !== 'neste') {
            this.acumulaEscalao(this.linhasQuadro[i], this.presencas[z], jogadortmp[0].estado);
          }
          // presenca-fisico: faltas ao físico (não mudam as contagens da pista)
          const celula = this.linhasQuadro[i].presenca_treino[z];
          celula.fisico = textoFisicos(jogadortmp[0]) ? " | " + textoFisicos(jogadortmp[0]) : "";
          celula.faltaFisico = (jogadortmp[0].fisicos ?? []).some(f => faltouFisico(f.estado));
          if (celula.faltaFisico) { this.linhasQuadro[i].count_falta_fisico = (this.linhasQuadro[i].count_falta_fisico ?? 0) + 1; }

        }

      }


    }

    // presencas-outros-escaloes: equipa ativa primeiro, depois por nº de registos
    for (const linha of this.linhasQuadro) {
      linha.escaloes?.sort((a, b) => Number(b.propria) - Number(a.propria) || b.registos - a.registos);
    }

    console.log("LinhasQuadro: Final", this.linhasQuadro);

    console.log("Inicio Quadro Staff", this.linhasQuadroStaff);

    //linhas quadro Staf
    for (let i = 0; i < this.linhasQuadroStaff.length; i++) {
      for (let z = 0; z < colunasStaff.length; z++) {
        const tmpTreino: TreinosDados = { dia: "", presenca: "", motivo: "", estilo_presenca: "", presenca_1letra: "" };
        this.linhasQuadroStaff[i].presenca_treino.push(tmpTreino);
        this.linhasQuadroStaff[i].presenca_treino[z].dia = colunasStaff[z].data.toString();
        if (colunasStaff[z].staffPresenca != undefined) {
          const jogadortmp = colunasStaff[z].staffPresenca.filter(atletaTreino => atletaTreino.id_staff == this.linhasQuadroStaff[i].idJogador);
          console.log("Staff 2");
          if (jogadortmp.length == 0) {
            this.linhasQuadroStaff[i].presenca_treino[z].motivo = ""
            this.linhasQuadroStaff[i].presenca_treino[z].presenca = ""
          } else {

            if (jogadortmp[0].motivo != "") {
              this.linhasQuadroStaff[i].presenca_treino[z].motivo = " | " + jogadortmp[0].motivo;
            }

            switch (jogadortmp[0].estado) {
              case "Presente":
                this.linhasQuadroStaff[i].presenca_treino[z].presenca_1letra = "P"
                this.linhasQuadroStaff[i].presenca_treino[z].estilo_presenca = "background-color: lightgreen;"
                this.linhasQuadroStaff[i].count_presenca++;
                this.linhasQuadro
                break;
              case "Ausente (Avisou)":
                this.linhasQuadroStaff[i].presenca_treino[z].presenca_1letra = "A"
                this.linhasQuadroStaff[i].presenca_treino[z].estilo_presenca = "background-color: palegoldenrod"
                this.linhasQuadroStaff[i].count_falta_justificada++;
                this
                break;
              case "Não convocado":
                this.linhasQuadroStaff[i].presenca_treino[z].presenca_1letra = "N"
                this.linhasQuadroStaff[i].presenca_treino[z].estilo_presenca = "background-color:lightgray"
                break;
              case "Ausente (Não Avisou)":
                this.linhasQuadroStaff[i].presenca_treino[z].presenca_1letra = "F"
                this.linhasQuadroStaff[i].presenca_treino[z].estilo_presenca = "background-color: gold;"
                this.linhasQuadroStaff[i].count_falta_injustificada++;
                break;
            }
            this.linhasQuadroStaff[i].presenca_treino[z].presenca = jogadortmp[0].estado;
          }
        }
      }
    }


    for (let i = 0; i < this.presencas.length; i++) {
      this.count_presenca_por_treino[i] = 0;
    }
    console.log("inicio", this.count_presenca_por_treino);

    //carrega totalizadores
    for (let i = 0; i < this.linhasQuadro.length; i++) {
      let countTreinos = 0
      for (let z = 0; z < this.linhasQuadro[i].presenca_treino.length; z++) {
        if (this.linhasQuadro[i].presenca_treino[z].presenca_1letra == "P") {
          countTreinos = countTreinos + 1;
          this.count_presenca_por_treino[z]++
        }
      }
      this.linhasQuadro[i].count_treinos = countTreinos;
    }

    console.log("totais de jogadores por treino", this.count_presenca_por_treino);

    //carrega totalizadores
    for (let i = 0; i < this.linhasQuadroStaff.length; i++) {
      let countTreinos = 0
      for (let z = 0; z < this.linhasQuadroStaff[i].presenca_treino.length; z++) {
        if (this.linhasQuadroStaff[i].presenca_treino[z].presenca_1letra == "P") {
          countTreinos = countTreinos + 1;
        }
      }
      this.linhasQuadroStaff[i].count_treinos = countTreinos;
    }

    console.log("Quadro Staff - Final", this.linhasQuadroStaff);

  }

  ngOnInit(): void {

    this.spinner = true;
    console.log("PresencasComponent | CarregarPresencas");

    this.clubeConfig = this.clubConfigService.getCurrentClubConfig();

    this.filtroNomes.push("");
    this.loadFromBDPresencas(this.filtro);
    this.presencasFiltradas = [...this.linhasQuadro];
    this.presencasStaffFiltradas = [...this.linhasQuadroStaff];

  }

  /** Há pelo menos um nome escrito na pesquisa */
  get pesquisaAtiva(): boolean {
    return this.filtroNomes.some(filtro => !!filtro && !!filtro.trim());
  }

  limparPesquisa() {
    this.filtroNomes = [""];
    this.filtrarTabela();
  }

  trackByIndex(index: number, item: any): number {
    return index;
  }


  addFiltro() {
    this.filtroNomes.push("");
  }

  removeFiltro(index: number) {
    if (this.filtroNomes.length > 1) {
      this.filtroNomes.splice(index, 1);
    } else {
      this.filtroNomes[0] = "";
    }
    this.filtrarTabela();
  }

  filtrarTabela() {


    // Sem acentos nem maiúsculas: "joao" encontra "João"; vários nomes somam resultados
    const termos = this.filtroNomes.map(filtro => normalizar(filtro).trim()).filter(termo => termo);
    if (termos.length == 0) {
      this.presencasFiltradas = [...this.linhasQuadro];
      this.presencasStaffFiltradas = [...this.linhasQuadroStaff];
    } else {
      const corresponde = (linha: LinhaQuadro) => {
        const nome = normalizar(linha.nomeJogador);
        return termos.some(termo => nome.includes(termo));
      };
      this.presencasFiltradas = this.linhasQuadro.filter(corresponde);
      this.presencasStaffFiltradas = this.linhasQuadroStaff.filter(corresponde);
    }

    // Reapply sorting after filtering
    this.sortData();
  }

  onValChange() {


    if (this.filtro == "datas") {
      this.filtro_datas = true;
    } else {
      this.filtro_datas = false;
      this.loadFromBDPresencas(this.filtro);
    }
  }

  aplicarFiltro() {
    this.loadFromBDPresencas("datas");
    this.filtro_datas = false;
  }

  changed_modoResumo() {
    this.modoResumo = !this.modoResumo;
    console.log("changed_modoResumo", this.modoResumo);
  }

  /** Percentagem de presenças sobre os treinos em que foi convocado (null se não houver) */
  taxa(linha: LinhaQuadro): number | null {
    const total = linha.count_falta_justificada + linha.count_falta_injustificada + linha.count_presenca;
    return total > 0 ? linha.count_presenca / total * 100 : null;
  }

  /** Dia da semana abreviado (seg., ter., ...) a partir de YYYYMMDD */
  diaSemana(data: any): string {
    const texto = data != null ? String(data) : '';
    if (texto.length < 8) {
      return '';
    }
    const dia = new Date(+texto.slice(0, 4), +texto.slice(4, 6) - 1, +texto.slice(6, 8));
    return dia.toLocaleDateString('pt-PT', { weekday: 'short' });
  }

  getStatusClass(status: string): string {
    switch (status) {
      case 'P': return 'btn-success';
      case 'A': return 'btn-warning';
      case 'N': return 'btn-secondary';
      case 'F': return 'btn-danger';
      case 'L': return 'btn-info';
      default: return 'btn-light';
    }
  }

  // Sorting methods
  sortTable(column: string) {
    if (this.sortColumn === column) {
      this.sortDirection = this.sortDirection === 'asc' ? 'desc' : 'asc';
    } else {
      this.sortColumn = column;
      this.sortDirection = 'asc';
    }

    this.sortData();
  }

  private sortData() {
    if (!this.sortColumn) return;

    const sortFn = (a: LinhaQuadro, b: LinhaQuadro) => {
      let aValue: any;
      let bValue: any;

      switch (this.sortColumn) {
        case 'nome':
          aValue = a.nomeJogador.toLowerCase();
          bValue = b.nomeJogador.toLowerCase();
          break;
        case 'presenca':
          aValue = a.count_presenca;
          bValue = b.count_presenca;
          break;
        case 'falta_justificada':
          aValue = a.count_falta_justificada;
          bValue = b.count_falta_justificada;
          break;
        case 'falta_injustificada':
          aValue = a.count_falta_injustificada;
          bValue = b.count_falta_injustificada;
          break;
        case 'falta_lesao':
          aValue = a.count_falta_lesao;
          bValue = b.count_falta_lesao;
          break;
        case 'taxa_presenca':
          aValue = a.count_presenca / (a.count_falta_justificada + a.count_falta_injustificada + a.count_presenca) * 100;
          bValue = b.count_presenca / (b.count_falta_justificada + b.count_falta_injustificada + b.count_presenca) * 100;
          break;
        case 'total':
          aValue = a.count_treinos;
          bValue = b.count_treinos;
          break;
        default:
          return 0;
      }

      if (aValue < bValue) return this.sortDirection === 'asc' ? -1 : 1;
      if (aValue > bValue) return this.sortDirection === 'asc' ? 1 : -1;
      return 0;
    };

    this.presencasFiltradas.sort(sortFn);
    this.presencasStaffFiltradas.sort(sortFn);
  }

  getSortIcon(column: string): string {
    if (this.sortColumn !== column) {
      return 'fa-solid fa-sort text-muted';
    }
    return this.sortDirection === 'asc' ? 'fa-solid fa-sort-up' : 'fa-solid fa-sort-down';
  }

  loadFromBDPresencas(parmFiltro: string) {

    let parmDataInicio: string = "";
    let parmDataFim: string = "";
    this.spinner = true;
    this.erroCarregar = false;

    switch (parmFiltro) {

      case "mes_atual": {
        var date = new Date();
        let firstDay: Date = new Date(date.getFullYear(), date.getMonth(), 1);
        var lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0);
        parmDataInicio = (moment(firstDay)).format('YYYYMMDD');
        parmDataFim = (moment(lastDay)).format('YYYYMMDD');
        this.periodoDescricao = `Mês atual: ${moment(firstDay).format('DD/MM/YYYY')} a ${moment(lastDay).format('DD/MM/YYYY')}`;
        break;
      }

      case "semana_atual": {
        var dt = new Date(); // current date of week
        var currentWeekDay = dt.getDay();
        var lessDays = currentWeekDay == 0 ? 6 : currentWeekDay - 1;
        var wkStart = new Date(new Date(dt).setDate(dt.getDate() - lessDays));
        var wkEnd = new Date(new Date(wkStart).setDate(wkStart.getDate() + 6));

        parmDataInicio = (moment(wkStart)).format('YYYYMMDD');
        parmDataFim = (moment(wkEnd)).format('YYYYMMDD');
        this.periodoDescricao = `Semana atual: ${moment(wkStart).format('DD/MM/YYYY')} a ${moment(wkEnd).format('DD/MM/YYYY')}`;
        break;
      }
      case "datas": {

        parmDataInicio = (this.filtro_dataInicio["year"] * 10000 + this.filtro_dataInicio["month"] * 100 + this.filtro_dataInicio["day"]).toString();
        parmDataFim = (this.filtro_dataFim["year"] * 10000 + this.filtro_dataFim["month"] * 100 + this.filtro_dataFim["day"]).toString();
        this.periodoDescricao = `De ${this.formatarDataLarga(this.filtro_dataInicio)} a ${this.formatarDataLarga(this.filtro_dataFim)}`;
        break;
      }


      default: {
        //Carrega Tudo;
        parmDataInicio = "1";
        parmDataFim = "1";
        this.periodoDescricao = 'Todos os períodos';
        break;
      }

    }


    // presencas-outros-escaloes: novo período, os treinos noutros escalões voltam a ser pedidos se precisos
    this.periodoIni = parmDataInicio;
    this.periodoFim = parmDataFim;
    this.presencasOutros = null;
    this.erroOutros = false;

    this.presencaService.getPresencasByDatas(parmDataInicio, parmDataFim, this.equipaService.getEquipa().id).subscribe(
      {
        next: data => {
          // resposta de um período anterior (o utilizador mudou entretanto): ignora
          if (this.periodoIni !== parmDataInicio || this.periodoFim !== parmDataFim) { return; }
          // sem registos o backend devolve [null]
          this.presencasEquipa = ((data ?? []) as PresencaData[]).filter(p => p != null);
          this.aplicarEscaloes();
          console.log("LoginComponent | carregou presencas, LinhasQuadro", this.linhasQuadro);
        },
        error: error => {
          if (this.periodoIni !== parmDataInicio || this.periodoFim !== parmDataFim) { return; }
          console.log("LoginComponent | Serviço Login Erro!!");
          this.spinner = false;
          this.erroCarregar = true;
        }
      });

  }

  // ---- presencas-outros-escaloes ----

  onEscaloesChange() {
    this.erroOutros = false;
    this.aplicarEscaloes();
  }

  tentarOutrosDeNovo() {
    this.escaloes = 'ambos';
    this.onEscaloesChange();
  }

  /** Pede os treinos noutros escalões só uma vez por período; depois monta o quadro */
  aplicarEscaloes() {
    if (this.escaloes === 'neste' || this.presencasOutros !== null) {
      this.montarQuadro();
      return;
    }
    this.spinner = true;
    const ini = this.periodoIni;
    const fim = this.periodoFim;
    this.presencaService.getPresencasOutrosEscaloes(ini, fim, this.equipaService.getEquipa().id).subscribe({
      next: data => {
        if (ini !== this.periodoIni || fim !== this.periodoFim) { return; } // resposta de um período anterior
        this.presencasOutros = (data ?? []).filter(p => p != null);
        this.montarQuadro();
      },
      error: () => {
        if (ini !== this.periodoIni || fim !== this.periodoFim) { return; }
        console.log("PresencasComponent | Erro ao carregar treinos noutros escalões");
        // nunca mostrar números de uma opção sem os dados dessa opção
        this.erroOutros = true;
        this.escaloes = 'neste';
        this.montarQuadro();
      }
    });
  }

  /** Escolhe as colunas conforme a opção e recalcula o quadro (com 'neste' é igual ao de sempre) */
  montarQuadro() {
    //limpar quadro
    while (this.linhasQuadro.length) {
      this.linhasQuadro.pop();
    }

    while (this.linhasQuadroStaff.length) {
      this.linhasQuadroStaff.pop();
    }

    while (this.count_presenca_por_treino.length) {
      this.count_presenca_por_treino.pop();
    }

    const outros = this.presencasOutros ?? [];
    if (this.escaloes === 'ambos') {
      this.presencas = [...this.presencasEquipa, ...outros]
        .sort((a, b) => a.data - b.data || (a.hora ?? '').localeCompare(b.hora ?? '') || a.id - b.id);
    } else if (this.escaloes === 'outros') {
      this.presencas = [...outros];
    } else {
      this.presencas = [...this.presencasEquipa];
    }

    this.semRegistos = this.presencas.length === 0;
    if (!this.semRegistos) {
      this.loadQuadro();
    }
    this.filtrarTabela(); // mantém a pesquisa ao mudar de período
    this.spinner = false;
  }

  private acumulaEscalao(linha: LinhaQuadro, presenca: PresencaData, estado: string) {
    linha.escaloes ??= [];
    let escalao = linha.escaloes.find(e => e.idEquipa == presenca.id_escalao);
    if (!escalao) {
      escalao = { idEquipa: presenca.id_escalao, nome: presenca.escalao_descricao, propria: !this.outroEscalao(presenca), p: 0, fj: 0, fi: 0, fl: 0, registos: 0 };
      linha.escaloes.push(escalao);
    }
    switch (estado) {
      case "Presente": escalao.p++; break;
      case "Ausente (Avisou)": escalao.fj++; break;
      case "Ausente (Não Avisou)": escalao.fi++; break;
      case "Lesão": escalao.fl++; break;
    }
    escalao.registos = escalao.p + escalao.fj + escalao.fi + escalao.fl;
  }

  outroEscalao(presenca: PresencaData): boolean {
    return Number(presenca.id_escalao) !== Number(this.equipaService.getEquipa().id);
  }

  /** Há colunas de outros escalões no quadro */
  get temColunasOutro(): boolean {
    return this.escaloes !== 'neste' && this.presencas.some(p => this.outroEscalao(p));
  }

  /** Escalões com registos do atleta, só com os que contam */
  escaloesComRegistos(linha: LinhaQuadro): EscalaoLinha[] {
    return (linha.escaloes ?? []).filter(e => e.registos > 0);
  }

  /** "Sub-15 · Sub-17 (3)": a equipa ativa sem número, as outras com o nº de registos */
  textoEscaloes(linha: LinhaQuadro): string {
    return this.escaloesComRegistos(linha).map(e => e.propria ? e.nome : `${e.nome} (${e.registos})`).join(' · ');
  }

  /** Mesma regra de taxa(): presenças sobre treinos convocados, sem lesões */
  taxaEscalao(e: EscalaoLinha): number | null {
    const total = e.p + e.fj + e.fi;
    return total > 0 ? e.p / total * 100 : null;
  }

  /** Faixa "Treinos": só a equipa ativa, presentes contados como sempre */
  presentesFaixa(i: number): number {
    if (this.escaloes === 'neste') {
      return this.count_presenca_por_treino[i] || 0;
    }
    return (this.presencasEquipa[i]?.jogadoresPresenca ?? []).filter(j => j.estado === 'Presente').length;
  }

  /**
   * Exporta para PDF exatamente a informação visível no ecrã:
   * período carregado, atletas apresentados (após filtros/ordenação) e
   * modo (resumo/detalhe). Os nomes usados nos filtros não são apresentados.
   */
  exportarPDF(): void {
    if (this.exportandoPDF || this.spinner) {
      return;
    }
    this.exportandoPDF = true;
    const dados = this.montarDadosExportacao();
    this.pdfService.generateAttendancePDF(dados)
      .then(() => console.log("PresencasComponent | PDF de presenças exportado"))
      .catch((error) => console.error("PresencasComponent | Erro ao exportar PDF", error))
      .finally(() => { this.exportandoPDF = false; });
  }

  /** Agrega os atletas tal como estão visíveis (filtros e ordenação já aplicados) */
  private montarDadosExportacao(): AttendanceExportData {
    const config: ClubConfig = this.clubeConfig != null
      ? this.clubeConfig
      : this.clubConfigService.getCurrentClubConfig();

    const equipa = this.equipaService.getEquipa();
    const escalao = equipa && equipa.escalao ? equipa.escalao : (localStorage.getItem('descritivo_escalao') || '');
    const agora = new Date();

    const treinos: AttendanceTreinoPdf[] = (this.presencas || []).map((presenca) => ({
      id: presenca.id,
      data: this.formatarDataCurta(presenca.data),
      hora: presenca.hora,
      escalao: this.escaloes !== 'neste' && this.outroEscalao(presenca) ? presenca.escalao_descricao : undefined
    }));

    const paraLinha = (linha: LinhaQuadro, staff: boolean): AttendanceRowPdf => ({
      id: linha.idJogador,
      nome: nomeComGR(linha.nomeJogador, !staff && linha.gr),
      foto: `assets/img/jogadores/${linha.idJogador}${staff ? '_avatar_staff' : '_avatar'}.jpg`,
      fotoFallback: 'assets/img/jogadores/default_avatar.jpg',
      total: linha.count_treinos,
      presencas: linha.count_presenca,
      faltaJustificada: linha.count_falta_justificada,
      faltaInjustificada: linha.count_falta_injustificada,
      faltaLesao: linha.count_falta_lesao,
      faltasFisico: linha.count_falta_fisico ?? 0,
      escaloes: !staff && this.escaloes !== 'neste' ? this.textoEscaloes(linha) : undefined,
      celulas: (linha.presenca_treino || []).map((treino) => ({
        letra: treino.presenca_1letra || '',
        estado: treino.presenca || '',
        motivo: (treino.motivo || '').replace(' | ', ''),
        faltaFisico: !!treino.faltaFisico
      }))
    });

    return {
      clubeNome: config.name,
      clubeLogo: config.logoPath,
      clubeLogoFallback: 'assets/img/clubes/default_clube.png',
      clubeCor: config.loginGradientStart,
      escalao: escalao,
      periodo: this.periodoDescricao,
      modoResumo: this.modoResumo,
      dataFicheiro: this.formatarDataFicheiro(agora),
      treinos: treinos,
      contagensPorTreino: [...(this.count_presenca_por_treino || [])],
      atletas: (this.presencasFiltradas || []).map((linha) => paraLinha(linha, false)),
      // presencas-outros-escaloes: como no ecrã, sem staff no detalhe com "Só noutros"
      staff: !this.modoResumo && this.escaloes === 'outros' ? [] : (this.presencasStaffFiltradas || []).map((linha) => paraLinha(linha, true)),
      comFisico: this.comFisico,
      escaloesOpcao: this.escaloes === 'ambos' ? 'neste e noutros' : this.escaloes === 'outros' ? 'só noutros' : undefined
    };
  }

  private pad2(valor: number): string {
    return valor < 10 ? '0' + valor : String(valor);
  }

  /** dd/mm - igual à apresentação no cabeçalho da tabela do ecrã */
  formatarDataCurta(data: any): string {
    const texto = data != null ? String(data) : '';
    if (texto.length < 8) {
      return texto;
    }
    return `${texto.slice(6, 8)}/${texto.slice(4, 6)}`;
  }

  /** dd/mm/yyyy - para descrever o período no PDF */
  private formatarDataLarga(data: { year: number; month: number; day: number }): string {
    return `${this.pad2(data.day)}/${this.pad2(data.month)}/${data.year}`;
  }

  private formatarDataFicheiro(data: Date): string {
    return `${data.getFullYear()}-${this.pad2(data.getMonth() + 1)}-${this.pad2(data.getDate())}`;
  }


}
