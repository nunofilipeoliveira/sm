import { ToastrService } from 'ngx-toastr';
import { PresencaService } from './../../services/presenca.service';
import { CommonModule } from '@angular/common';
import { NgbCalendar, NgbDropdownModule, NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { Component, OnInit, inject, ViewChild, ElementRef } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NgbAlertModule, NgbDatepickerModule, NgbDateStruct, NgbAccordionModule, NgbTimepickerModule } from '@ng-bootstrap/ng-bootstrap';

import {
  MatDialog,
} from '@angular/material/dialog';
import { PoppupMotivoComponent } from '../poppup-motivo/poppup-motivo.component';
import { JogadorSeleccaoComponent } from '../jogador-seleccao/jogador-seleccao.component';
import { EquipaService } from '../../services/equipa.service';
import { LoginServiceService } from '../../services/login-service.service';
import { PermissaoService, VER_PERFORMANCE } from '../../services/permissao.service';
import { ActivatedRoute, Router } from '@angular/router';
import { EquipaData } from '../equipa/equipaData';
import { StarRatingComponent } from '../../shared/star-rating/star-rating.component';
import { PerformanceService } from '../../services/performance.service';
import { FuncionalidadeService, MICRO_CICLO } from '../../services/funcionalidade.service';
import { MicroCicloService } from '../../services/micro-ciclo.service';
import { TreinoData } from '../micro-ciclo/microCicloData';
import { deYyyymmdd, formataDiaMes, intervalo, minutos, nomeDia } from '../micro-ciclo/micro-ciclo-datas';
import { TreinosPlaneadosComponent } from './treinos-planeados/treinos-planeados.component';
import { mensagemErroGravar } from '../administracao/convite-link';
import { ESTADOS_FISICO, estadoDaPista, estadoNoFisico, fisicosParaEnviar, horaFisico, rotuloFisico } from '../presencas/presenca-fisico';
import { NomeGrPipe } from '../../shared/nome-gr';




export class NgbdDropdownBasic { }

@Component({
  selector: 'icons-cmp',
  standalone: true,
  imports: [NgbDatepickerModule, NgbAlertModule, FormsModule, CommonModule, NgbDropdownModule, NgbAccordionModule, NgbTimepickerModule, StarRatingComponent, TreinosPlaneadosComponent, NomeGrPipe],
  templateUrl: './marcar_presenca.component.html',
  styleUrl: './marcar_presenca.component.css'
})


export class Marcar_presencaComponent implements OnInit {

  public canRatePerformance: boolean = false;

  @ViewChild('alertsSection') alertsSection!: ElementRef;

  private scrollToAlerts() {
    if (this.alertsSection) {
      this.alertsSection.nativeElement.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  getStatusBtnClass(estado: string): string {
    switch (estado) {
      case 'Presente':
        return 'btn-success';
      case 'Ausente (Avisou)':
        return 'btn-warning';
      case 'Ausente (Não Avisou)':
        return 'btn-danger';
      case 'Não convocado':
        return 'btn-secondary';
      case 'Lesão':
        return 'btn-info';
      default:
        return 'btn-outline-secondary';
    }
  }

  trackByFn(index: number, item: any): any {
    return item.id_staff || index;
  }


  public dataTreino = {
    "year": new Date().getFullYear(),
    "month": new Date().getMonth() + 1,
    "day": new Date().getDate()
  }
  public selecionouData: boolean = false;
  public time = { hour: new Date().getHours(), minute: 0 };
  public selecionouPresenca: boolean = false;
  public selecionouOutro: boolean = false;
  public altetas: any[] = [];
  public collapse_first: boolean = false;
  public collapse_second: boolean = false;
  public presencaJogadores: jogadorPresencaData[] = [];
  public presencaStaff: staffPresencaData[] = [];
  public equipaData: EquipaData;
  public presenca = {} as PresencaData;
  public spinner: boolean = false;
  public idFicha: number = 0;




  public sbmSuccess: boolean = false;
  public sbmError: boolean = false;
  public abrirMarcacao = true;
  public sbmvalidacao = false;
  public semFisico = '';                // presenca-fisico: nomes sem estado no físico
  public sbmErroDia = false;

  // Micro Ciclo (§6.4). Com a funcionalidade desligada nada disto é usado e o fluxo é o de sempre (R59).
  public microCicloAtivo = false;
  public aguardarPlano = false;            // a ler a configuração: esconde o passo 1 para não "piscar"
  public mostrarTreinosPlaneados = false;
  public idTreino = 0;                     // 0 = presença manual
  public idEquipaTreino = 0;               // equipa do treino (modo treino), para "Adicionar Jogador"
  public treinoResumo = '';
  public idPresencaManual: number | null = null;
  /** presenca-fisico: físicos ligados ao treino (com participantes); vazio sem físicos ou presença manual. */
  public fisicosTreino: PresencaFisicoData[] = [];
  readonly estadosFisico = ESTADOS_FISICO;
  readonly rotuloFisico = rotuloFisico;
  readonly horaFisico = horaFisico;
  readonly estadoNoFisico = estadoNoFisico;
  /** idJogador_idFisico mudados à mão: deixam de seguir o estado da pista */
  private fisicoManual = new Set<string>();

  fisicosDe(j: jogadorPresencaData): PresencaFisicoData[] {
    return this.fisicosTreino.filter(f => f.participantes.includes(Number(j.id_jogador)));
  }

  excluidoDe(j: jogadorPresencaData): PresencaFisicoData[] {
    return this.fisicosTreino.filter(f => (f.excluidos ?? []).includes(Number(j.id_jogador)));
  }

  /** Dá a cada participante uma linha por físico. comPista: copia o estado da pista (marcação nova). */
  private iniciaFisicos(comPista: boolean): void {
    this.fisicoManual.clear();
    for (const j of this.presencaJogadores) {
      const meus = this.fisicosDe(j);
      if (!meus.length) { continue; }
      const gravados = j.fisicos ?? [];
      j.fisicos = meus.map(f => gravados.find(g => g.idFisico === f.idFisico)
        ?? { idFisico: f.idFisico, estado: comPista ? estadoDaPista(j.estado) : '', motivo: comPista && estadoDaPista(j.estado) ? j.motivo ?? '' : '' });
      if (!comPista) { j.fisicos.forEach(f => this.fisicoManual.add(`${j.id_jogador}_${f.idFisico}`)); }
    }
  }

  /** Os físicos não mudados à mão seguem o estado e o motivo da pista. */
  private seguePista(j: jogadorPresencaData): void {
    for (const f of j.fisicos ?? []) {
      if (this.fisicoManual.has(`${j.id_jogador}_${f.idFisico}`)) { continue; }
      f.estado = estadoDaPista(j.estado);
      f.motivo = f.estado ? j.motivo ?? '' : '';
    }
  }

  mudaFisico(j: jogadorPresencaData, idFisico: number, estado: string): void {
    const f = estadoNoFisico(j, idFisico);
    if (!f) { return; }
    this.fisicoManual.add(`${j.id_jogador}_${idFisico}`);
    f.estado = estado;
    f.motivo = '';
    if (estado === 'Ausente (Avisou)' || estado === 'Lesão') {
      const modalRef = this.modalService.open(PoppupMotivoComponent);
      modalRef.result.then(
        (motivo: string) => { f.motivo = motivo ?? ''; if (!f.motivo) { f.estado = ''; } },
        () => { f.estado = ''; }
      );
    }
  }
  public avisoPlaneado: { tipo: 'mesma' | 'intervalo'; treino: TreinoData } | null = null;
  public avisoPendente = '';
  public erroPlano = '';
  /** Indisponibilidades (Z15, Z16): jogadores pré-preenchidos a partir de uma indisponibilidade ("Marcar todos" não lhes toca). */
  public idsIndisponiveis = new Set<number>();
  private indisponiveisManual: { idJogador: number; motivo: string }[] = [];

  constructor(private router: Router, private modalService: NgbModal, private equipaService: EquipaService, private presencaService: PresencaService, private loginws: LoginServiceService, private route: ActivatedRoute, private performanceService: PerformanceService,
    private funcionalidadeService: FuncionalidadeService, private microCicloService: MicroCicloService, private permissaoService: PermissaoService,
    private toastr: ToastrService) {

    this.equipaData = {
      id: 0,
      epoca: "",
      escalao: "",
      password: "",
      jogadores: [],
      staff: []
    }
  }

  ngOnInit() {

    this.sbmSuccess = false;
    this.sbmError = false;
    this.sbmvalidacao = false;
    this.abrirMarcacao = true;

    this.canRatePerformance = this.permissaoService.tem(VER_PERFORMANCE); // carregadas pelo PermissaoGuard da rota

    const routeParams = this.route.snapshot.paramMap;
    this.idFicha = Number(routeParams.get('id'));

    console.log("Marcar_presencaComponent | idFicha", this.idFicha);

    // Always start with date/time selection
    this.collapse_first = false;
    this.collapse_second = true;

    // If editing existing attendance, load team data and show the form
    if (this.idFicha > 0) {
      this.loadTeamDataAndInitialize();
    } else {
      // Nova presença: aplica a configuração de performance da equipa ativa
      const idEquipaAtiva = this.equipaService.getEquipa()?.id ?? 0;
      this.aplicarConfigPerformance(idEquipaAtiva);
      this.iniciarMicroCiclo();
    }
  }

  // --- Micro Ciclo -------------------------------------------------------------------

  /** Nova presença: com o Micro Ciclo ligado, começa pelos treinos planeados ou pelo treino do ?treino=. */
  private iniciarMicroCiclo(): void {
    this.aguardarPlano = true;
    this.funcionalidadeService.garantir().subscribe(() => {
      this.aguardarPlano = false;
      this.microCicloAtivo = this.funcionalidadeService.ativa(MICRO_CICLO);
      if (!this.microCicloAtivo) { return; }
      const idTreino = Number(this.route.snapshot.queryParamMap.get('treino')) || 0;
      if (idTreino > 0) {
        this.usarTreino(idTreino);
      } else {
        this.mostrarTreinosPlaneados = true;
      }
    });
  }

  get idEquipaCabecalho(): number {
    return this.equipaService.getEquipa()?.id || Number(localStorage.getItem('idequipa_escalao') ?? 0);
  }

  /** Modo treino (R53): equipa, data e hora vêm do treino; não se chama isPresencaByEquipaDataHora. */
  usarTreino(idTreino: number, treino?: TreinoData): void {
    this.avisoPlaneado = null;
    this.avisoPendente = '';
    this.erroPlano = '';
    this.sbmErroDia = false;
    this.spinner = true;
    this.equipaService.ensureEquipaLoaded().subscribe({
      next: (equipaData) => {
        if (equipaData) { this.equipaData = equipaData; }
        this.microCicloService.getPresencaTreino(idTreino).subscribe({
          next: (r) => {
            const p = r.presenca;
            this.idTreino = idTreino;
            this.idEquipaTreino = p.id_escalao;
            this.idPresencaManual = r.idPresencaManual ?? null;
            this.fisicosTreino = (r.fisicos ?? []).filter(f => f.participantes.length);
            this.idsIndisponiveis = new Set(r.indisponiveis ?? []);
            this.dataTreino = { year: Math.floor(p.data / 10000), month: Math.floor(p.data / 100) % 100, day: p.data % 100 };
            const [h, m] = (p.hora ?? '00:00').split(':');
            this.time = { hour: Number(h), minute: Number(m) };
            this.presencaJogadores = (p.jogadoresPresenca ?? []).map(j => ({
              ...j, motivo: j.motivo ?? '', estado: j.estado ?? '', estilo_estado: this.estiloEstado(j.estado), apagar: false,
              classificacao: j.classificacao ?? null
            }));
            this.presencaStaff = (p.staffPresenca ?? []).map(s => ({
              ...s, motivo: s.motivo ?? '', estado: s.estado ?? '', estilo_estado: this.estiloEstado(s.estado)
            }));
            this.iniciaFisicos(true);
            const d = deYyyymmdd(p.data);
            const sub = treino?.subGrupo ? ` (${treino.subGrupo})` : '';
            const horas = treino ? intervalo(treino.horaInicio, treino.horaFim) : p.hora;
            this.treinoResumo = `Treino de ${p.escalao_descricao}${sub}, ${nomeDia(d)} ${formataDiaMes(d)}, ${horas}`;
            this.mostrarTreinosPlaneados = false;
            this.collapse_first = true;
            this.collapse_second = false;
            this.spinner = false;
          },
          error: (err) => {
            console.error('Marcar_presencaComponent | getPresencaTreino | erro', err);
            this.spinner = false;
            this.erroPlano = mensagemErroGravar(err, 'Não foi possível abrir a presença deste treino.');
            this.voltarTreinosPlaneados();
            setTimeout(() => this.scrollToAlerts(), 100);
          }
        });
      },
      error: (error) => {
        console.error('Marcar_presencaComponent | Error loading equipa', error);
        this.spinner = false;
        this.abrirMarcacao = false;
      }
    });
  }

  treinoManual(): void {
    this.mostrarTreinosPlaneados = false;
    this.erroPlano = '';
  }

  voltarTreinosPlaneados(): void {
    this.idTreino = 0;
    this.idEquipaTreino = 0;
    this.idPresencaManual = null;
    this.fisicosTreino = [];
    this.idsIndisponiveis = new Set();
    this.indisponiveisManual = [];
    this.treinoResumo = '';
    this.presencaJogadores = [];
    this.presencaStaff = [];
    this.avisoPlaneado = null;
    this.avisoPendente = '';
    this.collapse_first = false;
    this.collapse_second = true;
    this.mostrarTreinosPlaneados = true;
  }

  /** R56.4: liga o treino à presença manual que já existe à mesma hora. */
  ligarPresencaExistente(): void {
    if (!this.idTreino || !this.idPresencaManual) { return; }
    this.spinner = true;
    this.microCicloService.ligarPresencaTreino(this.idTreino, this.idPresencaManual).subscribe({
      next: (r) => { this.spinner = false; this.router.navigate(['/presenca', r?.idPresenca ?? this.idPresencaManual]); },
      error: (err) => {
        this.spinner = false;
        this.erroPlano = mensagemErroGravar(err, 'Não foi possível ligar o treino à presença existente.');
        setTimeout(() => this.scrollToAlerts(), 100);
      }
    });
  }

  continuarManual(): void {
    this.avisoPlaneado = null;
    this.validateDateAndShowTeam();
  }

  /** Fluxo manual com o Micro Ciclo ligado (R56.1, .2, .5): procura treinos planeados à hora escolhida. */
  private verificarPlanoEValidar(): void {
    const data = this.dataTreino.year * 10000 + this.dataTreino.month * 100 + this.dataTreino.day;
    const m = this.time.hour * 60 + this.time.minute;
    this.avisoPlaneado = null;
    this.avisoPendente = '';
    this.microCicloService.getTreinosEquipaDia(this.equipaData.id, data).subscribe({
      next: (r) => {
        this.indisponiveisManual = r?.indisponiveis ?? []; // R21: usado em initializePresencaData
        const dia = r?.dia ?? [];
        const contem = (t: TreinoData) => {
          const ini = minutos(t.horaInicio);
          const fim = t.horaFim ? minutos(t.horaFim) : ini + 60; // D23
          return m >= ini && m < fim;
        };
        const aprovados = dia.filter(t => t.estado === 'APROVADO' && !t.idPresenca);
        const mesma = aprovados.find(t => minutos(t.horaInicio) === m);
        const noIntervalo = aprovados.find(contem);
        if (mesma || noIntervalo) {
          this.avisoPlaneado = { tipo: mesma ? 'mesma' : 'intervalo', treino: (mesma ?? noIntervalo)! };
          this.scrollToAlerts();
          return;
        }
        const pendente = dia.find(t => t.estado === 'PENDENTE' && contem(t));
        if (pendente) {
          this.avisoPendente = `Há um treino por aprovar desta equipa das ${intervalo(pendente.horaInicio, pendente.horaFim)}. A presença manual não fica ligada a esse treino.`;
        }
        this.validateDateAndShowTeam();
      },
      error: (err) => {
        console.error('Marcar_presencaComponent | getTreinosEquipaDia | erro', err);
        this.indisponiveisManual = [];
        this.validateDateAndShowTeam(); // não bloqueia a marcação manual
      }
    });
  }

  private estiloEstado(estado: string | null | undefined): string {
    switch (estado) {
      case 'Ausente (Avisou)': return 'background-color: palegoldenrod';
      case 'Presente': return 'background-color: lightgreen;';
      case 'Não convocado': return 'background-color:lightgray';
      case 'Ausente (Não Avisou)': return 'background-color: gold;';
      case 'Lesão': return 'background-color: BlueViolet;';
      default: return '';
    }
  }

  /**
   * Configuração da equipa: se a funcionalidade de performance estiver
   * desativada (registo OU visualização bloqueados), esconde as estrelas.
   */
  private aplicarConfigPerformance(parmIdEquipa: number): void {
    if (parmIdEquipa <= 0) { return; }
    this.performanceService.getPerformanceConfig(parmIdEquipa).subscribe({
      next: (config) => {
        const perfilPermite = this.permissaoService.tem(VER_PERFORMANCE);
        this.canRatePerformance = perfilPermite && !!config?.permitir_registo && !!config?.permitir_visualizacao;
      },
      error: (error) => {
        console.error('Marcar_presencaComponent | aplicarConfigPerformance | erro', error);
      }
    });
  }

  private loadTeamDataAndInitialize() {
    this.equipaService.ensureEquipaLoaded().subscribe({
      next: (equipaData) => {
        if (equipaData) {
          this.equipaData = equipaData;
          this.equipaData.jogadores.sort((a, b) => (a.data_nascimento - b.data_nascimento));
          this.equipaService.setEquipa(this.equipaData);
          console.log("Marcar_presencaComponent | equipa loaded", this.equipaData);
          console.log("Marcar_presencaComponent | equipa staff", this.equipaData.staff);
          console.log("Marcar_presencaComponent | staff length", this.equipaData.staff?.length || 0);

          // Aplica a configuração de performance da equipa (esconde as estrelas se desativada)
          this.aplicarConfigPerformance(this.equipaData.id);

          // After loading team data, validate date and show team members
          this.validateDateAndShowTeam();
        } else {
          console.error("Marcar_presencaComponent | No equipa data available");
          this.abrirMarcacao = false;
        }
      },
      error: (error) => {
        console.error("Marcar_presencaComponent | Error loading equipa", error);
        this.abrirMarcacao = false;
      }
    });
  }

  private validateDateAndShowTeam() {
    let tmpData: number = (this.dataTreino["year"] * 10000 + this.dataTreino["month"] * 100 + this.dataTreino["day"])
    let tmpHora: string = this.leftPad(this.time.hour.toString(), 2) + ':' + this.leftPad(this.time.minute.toString(), 2);

    console.log("Marcar_presencaComponent | validating date:", tmpData, tmpHora);

    this.presencaService.isPresencaByEquipaDataHora(this.equipaData.id, tmpData, tmpHora).subscribe(
      {
        next: data => {
          console.log("Marcar_presencaComponent | date validation result:", data);
          if (data == true) {
            console.log("Existe um treino na mesma data");
            this.collapse_first = false;
            this.collapse_second = true;
            this.sbmErroDia = true;
            this.scrollToAlerts();
          } else {
            this.sbmErroDia = false;
            console.log("Marcar_presencaComponent | date is valid, initializing team data");
            this.initializePresencaData();
            console.log("Marcar_presencaComponent | showing team members interface");
            this.collapse_first = true;
            this.collapse_second = false;
          }
        },
        error: error => {
          console.log("isPresencaByEquipaDataHora error:", error);
        }
      });
  }

  private initializePresencaData() {
    if (this.presencaJogadores.length > 0 || this.presencaStaff.length > 0) {
      return;
    }

    if (this.equipaData && this.equipaData.jogadores && Array.isArray(this.equipaData.jogadores)) {
      for (let i = 0; i < this.equipaData.jogadores.length; i++) {
        const tmpPresencaJogador = {} as jogadorPresencaData;
        tmpPresencaJogador.id_jogador = this.equipaData.jogadores[i].id;
        tmpPresencaJogador.nome_jogador = this.equipaData.jogadores[i].nome;
        tmpPresencaJogador.gr = this.equipaData.jogadores[i].guarda_redes;
        tmpPresencaJogador.motivo = "";
        tmpPresencaJogador.estado = "";
        tmpPresencaJogador.estilo_estado = "";
        tmpPresencaJogador.apagar = false;
        tmpPresencaJogador.classificacao = null;
        // R21: indisponível nesse dia → "Ausente (Avisou)" com o motivo do servidor (já mascarado)
        const indisp = this.indisponiveisManual.find(x => x.idJogador === Number(tmpPresencaJogador.id_jogador));
        if (indisp) {
          tmpPresencaJogador.estado = 'Ausente (Avisou)';
          tmpPresencaJogador.motivo = indisp.motivo ?? '';
          tmpPresencaJogador.estilo_estado = 'background-color: palegoldenrod';
          this.idsIndisponiveis.add(indisp.idJogador);
        }
        this.presencaJogadores.push(tmpPresencaJogador);
      }
    }

    if (this.equipaData && this.equipaData.staff && Array.isArray(this.equipaData.staff)) {
      for (let i = 0; i < this.equipaData.staff.length; i++) {
        const tmpPresencaStaff = {} as staffPresencaData;
        tmpPresencaStaff.id_staff = this.equipaData.staff[i].id;
        tmpPresencaStaff.nome_staff = this.equipaData.staff[i].nome;
        tmpPresencaStaff.motivo = "";
        tmpPresencaStaff.estado = "";
        tmpPresencaStaff.estilo_estado = "";
        this.presencaStaff.push(tmpPresencaStaff);
      }
    }

    console.log("Marcar_presencaComponent | initialized presenca data", this.presencaJogadores);
    console.log("Marcar_presencaComponent | initialized staff data", this.presencaStaff);
    console.log("Marcar_presencaComponent | presencaStaff length:", this.presencaStaff.length);
    console.log("Marcar_presencaComponent | presencaStaff content:", this.presencaStaff);

    this.collapse_first = false;
    this.collapse_second = true;
    // Date and time are already initialized in the class properties
    console.log('DataTreino initialized:', this.dataTreino);
    console.log('Time initialized:', this.time);
  }

  private initializeComponent() {
    if (this.idFicha == 0) {

      //verifica se estamos a meio de preencher:
      let tmpPresencas2: jogadorPresencaData[] = this.presencaService.getPresenca()
      this.idFicha = this.presencaService.getPresencaTmp().id;
      this.presenca = this.presencaService.getPresencaTmp();

      console.log("Marcar_presencaComponent | jogadorPresencaData", tmpPresencas2);

      if (tmpPresencas2.length > 0) {
        // Load team data first when returning from player selection
        this.equipaService.ensureEquipaLoaded().subscribe({
          next: (equipaData) => {
            if (equipaData) {
              this.equipaData = equipaData;
              this.equipaData.jogadores.sort((a, b) => (a.data_nascimento - b.data_nascimento));
              this.equipaService.setEquipa(this.equipaData);
              console.log("Marcar_presencaComponent | equipa loaded on return", this.equipaData);

              var today = new Date();
              console.log("Marcar_presencaComponent | data", this.presencaService.getData_Presenta());
              console.log("Marcar_presencaComponent | hora", this.presencaService.gethora());
              this.dataTreino = this.presencaService.getData_Presenta();
              this.time = this.presencaService.gethora();
              this.collapse_first = true;
              this.collapse_second = false;
              this.presencaJogadores = tmpPresencas2;
              this.presencaStaff = this.presencaService.getStaffPresenca();
              console.log("Marcar_presencaComponent | loaded existing staff data", this.presencaStaff);
            } else {
              console.error("Marcar_presencaComponent | No equipa data available on return");
              this.abrirMarcacao = false;
            }
          },
          error: (error) => {
            console.error("Marcar_presencaComponent | Error loading equipa on return", error);
            this.abrirMarcacao = false;
          }
        });
      }
      else {



        console.log("Marcar_presencaComponent | oninit | presencaJogadorData", this.presencaJogadores);
        console.log("Marcar_presencaComponent | oninit | equipaData", this.equipaData);
        console.log("Marcar_presencaComponent | oninit | staff data", this.presencaService.getStaffPresenca());

        this.initializePresencaData();

      }
    }
    else {
      console.log("Vai carregar ficha");
      this.collapse_first = true;
      this.collapse_second = false;
      this.spinner = true;
      this.abrirMarcacao = false;


      this.presencaService.getPresencasByid(this.idFicha).subscribe(
        {
          next: data => {
            this.presenca = data;
            // Garante que as listas são arrays (o backend pode devolvê-las a null quando a
            // presença não tem jogadores/staff) para evitar erros ao iterar/gravar a edição.
            if (!this.presenca.jogadoresPresenca) { this.presenca.jogadoresPresenca = []; }
            if (!this.presenca.staffPresenca) { this.presenca.staffPresenca = []; }
            let tmphora = this.presenca.hora.split(':')
            this.time = { hour: Number(tmphora[0]), minute: Number(tmphora[1]) };

            // Aplica a configuração de performance da equipa da ficha
            this.aplicarConfigPerformance(this.presenca.id_escalao);

            console.log("dia:", this.presenca.data - ((this.presenca.data / 10000 | 0) * 10000 + ((((this.presenca.data) - ((this.presenca.data / 10000 | 0) * 10000)) / 100 | 0)) * 100));


            this.dataTreino = {
              "year": Number(this.presenca.data / 10000 | 0),
              "month": Number((((this.presenca.data) - ((this.presenca.data / 10000 | 0) * 10000)) / 100 | 0)),
              "day": Number(this.presenca.data - ((this.presenca.data / 10000 | 0) * 10000 + ((((this.presenca.data) - ((this.presenca.data / 10000 | 0) * 10000)) / 100 | 0)) * 100))
            }

            if (data != null) {

              for (let i = 0; i < this.presenca.jogadoresPresenca.length; i++) {

                const tmpPresencaJogador = {} as jogadorPresencaData;
                tmpPresencaJogador.id_jogador = this.presenca.jogadoresPresenca[i].id_jogador;
                tmpPresencaJogador.nome_jogador = this.presenca.jogadoresPresenca[i].nome_jogador;
                tmpPresencaJogador.gr = this.presenca.jogadoresPresenca[i].gr;
                tmpPresencaJogador.motivo = this.presenca.jogadoresPresenca[i].motivo;
                tmpPresencaJogador.estado = this.presenca.jogadoresPresenca[i].estado;
                tmpPresencaJogador.estilo_estado = this.presenca.jogadoresPresenca[i].estilo_estado;
                tmpPresencaJogador.classificacao = this.presenca.jogadoresPresenca[i].classificacao ?? null;
                tmpPresencaJogador.fisicos = (this.presenca.jogadoresPresenca[i].fisicos ?? []).map(f => ({ ...f }));

                if (tmpPresencaJogador.estado == 'Ausente (Avisou)') {
                  tmpPresencaJogador.estilo_estado = "background-color: palegoldenrod";
                }
                if (tmpPresencaJogador.estado == 'Presente') {
                  tmpPresencaJogador.estilo_estado = "background-color: lightgreen;";
                }
                if (tmpPresencaJogador.estado == 'Não convocado') {
                  tmpPresencaJogador.estilo_estado = "background-color:lightgray";
                }
                if (tmpPresencaJogador.estado == 'Ausente (Não Avisou)') {
                  tmpPresencaJogador.estilo_estado = "background-color: gold;";
                }
                if (tmpPresencaJogador.estado == 'Lesão') {
                  tmpPresencaJogador.estilo_estado = "background-color: BlueViolet;";
                }
                if (tmpPresencaJogador.estado == '') {
                  tmpPresencaJogador.estilo_estado = "";
                }

                this.presencaJogadores.push(tmpPresencaJogador);

              }

              for (let i = 0; i < this.presenca.staffPresenca.length; i++) {

                const tmpStaffJogador = {} as staffPresencaData;
                tmpStaffJogador.id_staff = this.presenca.staffPresenca[i].id_staff;
                tmpStaffJogador.nome_staff = this.presenca.staffPresenca[i].nome_staff;
                tmpStaffJogador.motivo = this.presenca.staffPresenca[i].motivo;
                tmpStaffJogador.estado = this.presenca.staffPresenca[i].estado;
                tmpStaffJogador.estilo_estado = this.presenca.staffPresenca[i].estilo_estado;

                if (tmpStaffJogador.estado == 'Ausente (Avisou)') {
                  tmpStaffJogador.estilo_estado = "background-color: palegoldenrod";
                }
                if (tmpStaffJogador.estado == 'Presente') {
                  tmpStaffJogador.estilo_estado = "background-color: lightgreen;";
                }
                if (tmpStaffJogador.estado == 'Não convocado') {
                  tmpStaffJogador.estilo_estado = "background-color:lightgray";
                }
                if (tmpStaffJogador.estado == 'Ausente (Não Avisou)') {
                  tmpStaffJogador.estilo_estado = "background-color: gold;";
                }
                if (tmpStaffJogador.estado == 'Lesão') {
                  tmpStaffJogador.estilo_estado = "background-color: BlueViolet;";
                }
                if (tmpStaffJogador.estado == '') {
                  tmpStaffJogador.estilo_estado = "";
                }

                this.presencaStaff.push(tmpStaffJogador);

              }

              // presenca-fisico: edição; participantes sem registo ficam "—" (não obrigatório, R25)
              this.fisicosTreino = (this.presenca.fisicos ?? []).filter(f => f.participantes.length);
              this.iniciaFisicos(false);

              this.spinner = false;
              this.abrirMarcacao = true;

            } else {

            }
          },
          error: error => {
            console.log("Marcar_presencaComponent | Serviço equipa Erro!!");

          }
        });




    }


  }

  allPresente() {
    for (let i = 0; i < this.presencaJogadores.length; i++) {
      // Indisponibilidades (R20, Q7): quem vem "Ausente (Avisou)" de uma indisponibilidade fica como está
      if (this.idsIndisponiveis.has(Number(this.presencaJogadores[i].id_jogador)) && this.presencaJogadores[i].estado === 'Ausente (Avisou)') { continue; }
      this.presencaJogadores[i].estado = "Presente";
      this.presencaJogadores[i].motivo = "";
      this.presencaJogadores[i].estilo_estado = "background-color: lightgreen;";
      for (const f of this.presencaJogadores[i].fisicos ?? []) { f.estado = 'Presente'; f.motivo = ''; }
    }

    for (let i = 0; i < this.presencaStaff.length; i++) {
      this.presencaStaff[i].estado = "Presente";
      this.presencaStaff[i].motivo = "";
      this.presencaStaff[i].estilo_estado = "background-color: lightgreen;";
    }
  }


  openDialog(posicao: any, estado: string): void {
    const modalRef = this.modalService.open(PoppupMotivoComponent);
    modalRef.componentInstance.motivoInicial = this.presencaJogadores[posicao]["motivo"];
    modalRef.result.then(
      (result: string) => {
        console.log(result);
        this.presencaJogadores[posicao]["motivo"] = result;

        if (result == '') {
          this.presencaJogadores[posicao]["estado"] = "";
          this.presencaJogadores[posicao]["estilo_estado"] = "";
        } else {
          this.presencaJogadores[posicao]["estado"] = estado;
          if (estado == 'Ausente (Avisou)') {
            this.presencaJogadores[posicao]["estilo_estado"] = "background-color: palegoldenrod";
          } else if (estado == 'Lesão') {
            this.presencaJogadores[posicao]["estilo_estado"] = "background-color: BlueViolet;";
          }
        }
        this.seguePista(this.presencaJogadores[posicao]);
      },
      (reason: any) => {
        // dismissed - reset state to unfilled
        this.presencaJogadores[posicao]["estado"] = "";
        this.presencaJogadores[posicao]["estilo_estado"] = "";
        this.presencaJogadores[posicao]["motivo"] = "";
        this.seguePista(this.presencaJogadores[posicao]);
      }
    );
  }

  openDialog_staff(posicao: any, estado: string): void {
    const modalRef = this.modalService.open(PoppupMotivoComponent);
    modalRef.componentInstance.motivoInicial = this.presencaStaff[posicao]["motivo"];
    modalRef.result.then(
      (result: string) => {
        console.log(result);
        this.presencaStaff[posicao]["motivo"] = result;

        if (result == '') {
          this.presencaStaff[posicao]["estado"] = "";
          this.presencaStaff[posicao]["estilo_estado"] = "";
        } else {
          this.presencaStaff[posicao]["estado"] = estado;
          if (estado == 'Ausente (Avisou)') {
            this.presencaStaff[posicao]["estilo_estado"] = "background-color: palegoldenrod";
          }
        }
      },
      (reason: any) => {
        // dismissed - reset state to unfilled
        this.presencaStaff[posicao]["estado"] = "";
        this.presencaStaff[posicao]["estilo_estado"] = "";
        this.presencaStaff[posicao]["motivo"] = "";
      }
    );
  }


  seleccionarJogador() {
    console.log("SelecionarJogador", this.presenca);
    this.presencaService.setPresenca(this.presencaJogadores);
    this.presencaService.setData_Presenca(this.dataTreino.year, this.dataTreino.month, this.dataTreino.day);
    this.presencaService.setHora(this.time.hour, this.time.minute);
    this.presencaService.setStaffPresenca(this.presencaStaff);
    this.presencaService.setPresencaTmp(this.presenca);
    const modalRef = this.modalService.open(JogadorSeleccaoComponent, { size: 'lg' });
    // Modo treino: jogadores disponíveis para a equipa do treino; senão, a do cabeçalho (como antes)
    modalRef.componentInstance.idEscalao = this.idTreino > 0 && this.idEquipaTreino > 0 ? this.idEquipaTreino : this.equipaService.getEquipa().id;
    modalRef.componentInstance.origem_gestao_equipa = false;
    modalRef.result.then(
      (result) => {
        console.log('Modal closed with result:', result);
        if (result.action === 'presenca_multiple' && result.data) {
          for (const jogador of result.data) {
            const jaExiste = this.presencaJogadores.some(j => j.id_jogador === jogador.id_jogador);
            if (!jaExiste) {
              this.presencaJogadores.push(jogador);
            }
          }
        }
      },
      (reason) => {
        console.log('Modal dismissed with reason:', reason);
      }
    );
  }



  ngDropDwonClick(posicao: any, value: any) {
    this.presencaJogadores[posicao]["estado"] = value;
    if (value == 'Ausente (Avisou)') {
      this.openDialog(posicao, value);
    }
    if (value == 'Presente') {
      this.presencaJogadores[posicao]["estilo_estado"] = "background-color: lightgreen;";
      this.presencaJogadores[posicao]["motivo"] = "";
    }
    if (value == 'Não convocado') {
      this.presencaJogadores[posicao]["estilo_estado"] = "background-color:lightgray";
      this.presencaJogadores[posicao]["motivo"] = "";
    }
    if (value == 'Ausente (Não Avisou)') {
      this.presencaJogadores[posicao]["estilo_estado"] = "background-color: gold;";
      this.presencaJogadores[posicao]["motivo"] = "";
    }
    if (value == 'Lesão') {
      this.openDialog(posicao, value);
    }

    if (value == '') {
      this.presencaJogadores[posicao]["estilo_estado"] = "";
      this.presencaJogadores[posicao]["motivo"] = "";
    }
    this.seguePista(this.presencaJogadores[posicao]);

  }

  retirarJogador(indice_jogador: number, posicao: any) {
    console.log("Retirar Jogador", indice_jogador);
    this.presencaJogadores.splice(posicao, 1);

  }

  onClassificacaoChange(posicao: number, valor: number) {
    this.presencaJogadores[posicao].classificacao = valor || null;
  }

  ngDropDwonClick_staff(posicao: any, value: any) {
    this.presencaStaff[posicao]["estado"] = value;
    if (value == 'Ausente (Avisou)') {
      this.openDialog_staff(posicao, value);
    }
    if (value == 'Presente') {
      this.presencaStaff[posicao]["estilo_estado"] = "background-color: lightgreen;";
      this.presencaStaff[posicao]["motivo"] = "";
    }
    if (value == 'Não convocado') {
      this.presencaStaff[posicao]["estilo_estado"] = "background-color:lightgray";
      this.presencaStaff[posicao]["motivo"] = "";
    }
    if (value == 'Ausente (Não Avisou)') {
      this.presencaStaff[posicao]["estilo_estado"] = "background-color: gold;";
      this.presencaStaff[posicao]["motivo"] = "";
    }

    if (value == '') {
      this.presencaStaff[posicao]["estilo_estado"] = "";
      this.presencaStaff[posicao]["motivo"] = "";
    }

  }


  doSelecionaData() {
    console.log('Data Treino:', this.dataTreino);

    // Load team data first, then validate date
    this.equipaService.ensureEquipaLoaded().subscribe({
      next: (equipaData) => {
        if (equipaData) {
          this.equipaData = equipaData;
          this.equipaData.jogadores.sort((a, b) => (a.data_nascimento - b.data_nascimento));
          this.equipaService.setEquipa(this.equipaData);
          console.log("Marcar_presencaComponent | equipa loaded", this.equipaData);
          console.log("Marcar_presencaComponent | equipa staff", this.equipaData.staff);
          console.log("Marcar_presencaComponent | staff length", this.equipaData.staff?.length || 0);

          // After loading team data, validate date and show team members
          // (com o Micro Ciclo ligado, numa presença nova, verifica antes os treinos planeados: R56)
          if (this.microCicloAtivo && this.idFicha == 0 && this.idTreino == 0) {
            this.verificarPlanoEValidar();
          } else {
            this.validateDateAndShowTeam();
          }
        } else {
          console.error("Marcar_presencaComponent | No equipa data available");
          this.abrirMarcacao = false;
        }
      },
      error: (error) => {
        console.error("Marcar_presencaComponent | Error loading equipa", error);
        this.abrirMarcacao = false;
      }
    });
  }

  private validateDateAndProceed() {
    let tmpData: number = (this.dataTreino["year"] * 10000 + this.dataTreino["month"] * 100 + this.dataTreino["day"])
    let tmpHora: string = this.leftPad(this.time.hour.toString(), 2) + ':' + this.leftPad(this.time.minute.toString(), 2);

    this.presencaService.isPresencaByEquipaDataHora(this.equipaData.id, tmpData, tmpHora).subscribe(
      {
        next: data => {
          if (data == true) {
            console.log("Existe um treino na mesma data");
            this.collapse_first = false;
            this.collapse_second = true;
            this.sbmErroDia = true;
            this.scrollToAlerts();

          } else {
            this.sbmErroDia = false;
            // Initialize team data and show players/staff section
            console.log("Marcar_presencaComponent | initializing team data after date validation");
            this.initializePresencaData();
            console.log("Marcar_presencaComponent | showing players/staff section");
            this.collapse_first = true;
            this.collapse_second = false;
          }

          if (data != null) {

          } else {

          }
        },
        error: error => {
          console.log("isPresencaByEquipaDataHora!!");

        }
      });
  }

  voltarParaData() {
    this.collapse_first = false;
    this.collapse_second = true;
    this.sbmErroDia = false;
  }

  doSelecionaPresenca(posicao: any) {

    this.selecionouPresenca = true;
    console.log('Selecionado', posicao);
    this.altetas[posicao]["estiloBotaoPresenca"] = "background-color: rgb(132, 216, 142);"
    this.altetas[posicao]["estilo_estado"] = "background-color: rgb(132, 216, 142);"
  }



  doGravar() {

    console.log("gravar - presenças_staff", this.presencaStaff);


    this.spinner = true;
    console.log("Gravar e validar", this.presencaJogadores);
    let flagAtletaSemMarcacao = false;
    let count_marcacoes = 0;
    for (let i = 0; i < this.presencaJogadores.length; i++) {
      if (this.presencaJogadores[i].estado == undefined || this.presencaJogadores[i].estado == "") {
        flagAtletaSemMarcacao = true;
        this.sbmvalidacao = true
        this.collapse_first = true;
        this.collapse_second = false;
        this.spinner = false;
        this.scrollToAlerts();
      }
    }

    for (let i = 0; i < this.presencaStaff.length; i++) {
      if (this.presencaStaff[i].estado == undefined || this.presencaStaff[i].estado == "") {
        flagAtletaSemMarcacao = true;
        this.sbmvalidacao = true
        this.collapse_first = true;
        this.collapse_second = false;
        this.spinner = false;
        this.scrollToAlerts();
      }
    }


    // presenca-fisico: na marcação nova, cada participante tem de ter estado no físico
    this.semFisico = '';
    if (!flagAtletaSemMarcacao && this.idFicha == 0 && this.idTreino > 0) {
      const nomes = this.presencaJogadores
        .filter(j => j.estado !== 'Não convocado' && (j.fisicos ?? []).some(f => !f.estado))
        .map(j => j.nome_jogador);
      if (nomes.length) {
        flagAtletaSemMarcacao = true;
        this.semFisico = nomes.join(', ');
        this.spinner = false;
        this.scrollToAlerts();
      }
    }

    console.log("Validação", flagAtletaSemMarcacao);




    if (flagAtletaSemMarcacao == false) {
      this.sbmvalidacao = false;
      console.log("gravar | equipaData", this.equipaData);
      this.collapse_first = true;
      this.collapse_second = true;
      this.abrirMarcacao = false;

      const presenca = {} as PresencaData;
      console.log("gravar | equipaData 1");

      // Use the original arrays directly - the service will handle JSON formatting
      presenca.jogadoresPresenca = this.presencaJogadores.map(j => ({ ...j, fisicos: fisicosParaEnviar(j) }));
      presenca.staffPresenca = this.presencaStaff;

      console.log("gravar | jogadoresPresenca", presenca.jogadoresPresenca);
      console.log("gravar | staffPresenca", presenca.staffPresenca);

      console.log("gravar | equipaData 2");
      presenca.data = (this.dataTreino["year"] * 10000 + this.dataTreino["month"] * 100 + this.dataTreino["day"])
      console.log("gravar | equipaData 3");
      presenca.hora = this.leftPad(this.time.hour.toString(), 2) + ':' + this.leftPad(this.time.minute.toString(), 2);
      console.log("gravar | equipaData 4");
      presenca.escalao_descricao = this.equipaData.escalao;
      console.log("gravar | equipaData 5");
      console.log("gravar | ", presenca);
      presenca.id_escalao = this.equipaService.getEquipa().id;
      console.log("gravar | equipaData 6");
      presenca.id_utilizador_criacao = this.loginws.getLoginData().id;
      console.log("gravar | equipaData 7");
      var today = new Date();
      console.log("gravar | equipaData 8");
      presenca.data_criacao = today.getFullYear() + String(today.getMonth() + 1).padStart(2, '0') + String(today.getDate()).padStart(2, '0')
      presenca.user_criacao = this.loginws.getLoginData().user;
      console.log("gravar | equipaData 9");


      if (this.idFicha == 0 && this.idTreino > 0) {
        // Presença de um treino planeado (D19): o backend impõe equipa, data e hora do treino e liga a presença
        this.erroPlano = '';
        this.microCicloService.marcarPresencaTreino(this.idTreino, presenca).subscribe({
          next: (r) => {
            this.spinner = false;
            this.idFicha = r?.idPresenca ?? 0;
            this.notificaSucesso();
          },
          error: (err) => {
            console.error('Marcar_presencaComponent | marcarPresencaTreino | erro', err);
            this.spinner = false;
            this.notificaErro(mensagemErroGravar(err, ''));
          }
        });
      } else if (this.idFicha == 0) {

        this.presencaService.createPresenca(presenca).subscribe(
          {
            next: data => {
              console.log("Marcar_presencaComponent | Pedido para criar Presenca", this.equipaData);
              if (data != null) {
                this.spinner = false;
                if (data == false) {
                  this.notificaErro();
                }
                if (data == true) {
                  this.notificaSucesso();
                }
                // Scroll to alerts after a brief delay to ensure DOM is updated
                setTimeout(() => this.scrollToAlerts(), 100);
              } else {
              }
            },
            error: error => {
              console.log("Marcar_presencaComponent | Serviço gravarFichaJogador Erro!!");
              this.notificaErro();
              this.scrollToAlerts();
            }
          });
      } else {
        this.presenca.id = this.idFicha;
        this.presenca.jogadoresPresenca = this.presencaJogadores;
        this.presenca.staffPresenca = this.presencaStaff;
        console.log("Marcar_presencaComponent | idPresenca", this.presenca.id);
        this.presencaService.updatePresenca(this.presenca, this.loginws.getLoginData().id).subscribe(
          {
            next: data => {
              console.log("Marcar_presencaComponent | Pedido para update Presenca", this.equipaData);
              if (data != null) {
                this.spinner = false;
                if (data == false) {
                  this.notificaErro();
                }
                if (data == true) {
                  this.notificaSucesso();
                }
                // Scroll to alerts after a brief delay to ensure DOM is updated
                setTimeout(() => this.scrollToAlerts(), 100);
              } else {
              }
            },
            error: error => {
              console.log("Marcar_presencaComponent | Serviço updatePresenca Erro!!");
              this.notificaErro();
              this.scrollToAlerts();
            }
          });
      }

    }

    this.presencaService.clear();
  }

  leftPad(parmnumber: string, targetLength: number) {
    var output = parmnumber + '';
    while (output.length < targetLength) {
      output = '0' + output;
    }
    return output;
  }

  cancelarMarcacao() {
    // Clear all manually added players and navigate back to /equipa
    this.presencaJogadores = this.presencaJogadores.filter(jogador => !jogador.apagar);
    this.router.navigate(['/equipa']);
  }

  // Notificações como em Administração › Perfis e permissões (toastr)
  private notificaSucesso(): void {
    this.toastr.success('Folha de presenças gravada.');
    this.sair();
  }

  private notificaErro(mensagem?: string): void {
    this.toastr.error(mensagem || 'Não foi possível gravar a folha de presenças.');
    this.abrirMarcacao = true;
    this.collapse_first = true;
    this.collapse_second = false;
  }

  sair() {
    // After saving, navigate back to the updated presenca view
    if (this.idFicha > 0) {
      this.router.navigate(['/presenca/' + this.idFicha]);
    } else {
      this.router.navigate(['equipa']);
    }
  }

  desligarWarn() {
    this.sbmvalidacao = false;
  }


}
