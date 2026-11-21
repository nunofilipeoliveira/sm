import { Component, NgZone, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { MicroCicloService } from '../../../services/micro-ciclo.service';
import { LoginServiceService } from '../../../services/login-service.service';
import {
  ItemClubeAtleta, JogoSemanaData, SemanaClubeAtletaData, TreinoData, chaveJogo, chaveTreino, comparaItens, corDaEquipa,
  PorConfirmarAtletaData, textoTipo, contrasteDe, tomEscuro, FisicoData, fisicosAntes, fisicosDepois, restoFisico, intervaloFisico
} from '../microCicloData';
import { abrevDia, deYyyymmdd, formataDiaMes, hoje, intervalo, nomeDia, paraYyyymmdd, segundaDe, somaDias } from '../micro-ciclo-datas';
import { mensagemErroLista } from '../../administracao/convite-link';
import { MeusTreinosComponent } from '../meus-treinos/meus-treinos.component';
import { ToastrService } from 'ngx-toastr';
import { ConfirmacaoService } from '../../../services/confirmacao.service';
import { mensagemErroGravar } from '../../administracao/convite-link';
import { CalendarioSemanaComponent, DiaCalendario } from '../calendario-semana/calendario-semana.component';
import { JogoCartaoComponent } from '../jogo-cartao/jogo-cartao.component';

interface ItemDiaClube { chave: string; item?: ItemClubeAtleta; jogo?: JogoSemanaData; }
interface DiaClube { data: number; nome: string; diaMes: string; hoje: boolean; itens: ItemDiaClube[]; }

// Página Micro Ciclo do atleta (v5, R135–R141; W13). Duas vistas, só de leitura:
//  - "Os meus treinos": os seus treinos (com "Não vou") e os jogos do seu escalão (meus-treinos);
//  - "Calendário do clube": os treinos aprovados de todas as equipas, os eventos e os jogos, com os seus em destaque.
// Só usa as rotas do atleta (getTreinosAtleta, getJogosAtleta, getMicroCicloAtleta, indicarAusencia).
@Component({
  selector: 'app-micro-ciclo-atleta',
  standalone: true,
  imports: [CommonModule, MeusTreinosComponent, CalendarioSemanaComponent, JogoCartaoComponent],
  templateUrl: './micro-ciclo-atleta.component.html',
  styleUrls: ['./micro-ciclo-atleta.component.scss']
})
export class MicroCicloAtletaComponent implements OnInit, OnDestroy {
  readonly idJogador: number;
  vista: 'meus' | 'clube' = 'meus';
  dia: number | null = null;

  // Calendário do clube
  seguinte = false;
  soMeus = false;
  clube: SemanaClubeAtletaData | null = null;
  loading = false;
  erro = '';
  diasCal: DiaCalendario[] = [];
  diasLista: DiaClube[] = [];
  destaqueIds = new Map<string, string>();
  largo = false;

  private sub?: Subscription;
  private mq?: MediaQueryList;
  private readonly onMq = (e: MediaQueryListEvent) => this.zone.run(() => this.largo = e.matches);

  constructor(private route: ActivatedRoute, private router: Router, private microCicloService: MicroCicloService,
    loginService: LoginServiceService, private zone: NgZone, private confirmacao: ConfirmacaoService, private toastr: ToastrService) {
    this.idJogador = Number(loginService.getLoginData()?.idJogador ?? 0);
  }

  ngOnInit(): void {
    this.mq = window.matchMedia('(min-width: 992px)');
    this.largo = this.mq.matches;
    this.mq.addEventListener('change', this.onMq);
    this.carregarPorConfirmar();
    // ?vista=meus&dia=yyyymmdd (vindo da notificação)
    this.sub = this.route.queryParamMap.subscribe(p => {
      this.vista = p.get('vista') === 'clube' ? 'clube' : 'meus';
      const d = Number(p.get('dia'));
      this.dia = /^\d{8}$/.test(String(d)) ? d : null;
      if (this.vista === 'clube' && !this.clube) { this.carregarClube(); }
    });
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
    this.mq?.removeEventListener('change', this.onMq);
  }

  mudarVista(v: 'meus' | 'clube'): void {
    this.router.navigate([], { relativeTo: this.route, queryParams: { vista: v, dia: null }, queryParamsHandling: 'merge' });
  }

  // --- v8 (R225): "Tens N treinos por confirmar" ------------------------------------------------------
  porConfirmar: PorConfirmarAtletaData | null = null;
  aConfirmar = false;
  /** Muda depois de confirmar pelo aviso, para "Os meus treinos" recarregar. */
  atualizarMeus = 0;

  /** Esconde-se com 0 ou com erro (backend v7: 404). */
  carregarPorConfirmar(): void {
    if (!(this.idJogador > 0)) { return; }
    this.microCicloService.getPorConfirmarAtleta(this.idJogador).subscribe({
      next: (r) => this.porConfirmar = r?.total ? r : null,
      error: () => this.porConfirmar = null
    });
  }

  async confirmarTodosAviso(): Promise<void> {
    const itens = this.porConfirmar?.itens ?? [];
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
        this.atualizarMeus++;
        this.carregarPorConfirmar();
      },
      error: (err) => {
        this.aConfirmar = false;
        this.toastr.error(mensagemErroGravar(err, 'Não foi possível confirmar os treinos. Tenta de novo.'));
        this.carregarPorConfirmar();
      }
    });
  }

  /** "Ver": abre "Os meus treinos" no dia do primeiro por confirmar. */
  verPorConfirmar(): void {
    const d = this.porConfirmar?.itens[0]?.data ?? null;
    this.router.navigate([], { relativeTo: this.route, queryParams: { vista: 'meus', dia: d }, queryParamsHandling: 'merge' });
  }

  // --- Calendário do clube ---------------------------------------------------------------------------
  private get segunda(): Date { return somaDias(segundaDe(hoje()), this.seguinte ? 7 : 0); }
  get tituloClube(): string { return this.seguinte ? 'Calendário do clube, próxima semana' : 'Calendário do clube, esta semana'; }

  mudarSemana(seguinte: boolean): void {
    if (this.seguinte === seguinte) { return; }
    this.seguinte = seguinte;
    this.carregarClube();
  }

  alternarSoMeus(): void { this.soMeus = !this.soMeus; this.montar(); }

  carregarClube(): void {
    if (!(this.idJogador > 0)) { return; }
    this.loading = true;
    this.erro = '';
    this.microCicloService.getMicroCicloAtleta(this.idJogador, paraYyyymmdd(this.segunda)).subscribe({
      next: (r) => { this.clube = r; this.loading = false; this.montar(); },
      error: (err) => {
        console.error('MicroCicloAtleta | carregarClube | erro', err);
        this.loading = false;
        this.clube = null;
        this.diasCal = [];
        this.diasLista = [];
        this.erro = mensagemErroLista(err, 'Não foi possível ver o calendário do clube.', 'Não foi possível carregar o calendário do clube.');
      }
    });
  }

  private corItem(i: ItemClubeAtleta): string | null {
    if (i.idGrupo) { return this.clube?.grupos.find(g => g.idGrupo === i.idGrupo)?.cor ?? null; }
    return this.clube?.cores.find(c => c.idEquipa === i.idEquipa)?.cor ?? null;
  }

  corEquipa = (idEquipa: number): string | null => this.clube?.cores.find(c => c.idEquipa === idEquipa)?.cor ?? null;

  /** O calendário só mostra; o item do atleta é adaptado à forma do TreinoData, sem estado nem contagens. */
  private paraTreino(i: ItemClubeAtleta): TreinoData {
    return {
      id: i.id, idMicroCiclo: 0, idEquipa: i.idGrupo ? 0 : i.idEquipa, nomeEquipa: i.nomeEquipa ?? '', idGrupo: i.idGrupo,
      nomeGrupo: i.nomeGrupo, tipo: i.tipo, tipoDescricao: i.tipoDescricao, subGrupo: i.subGrupo, data: i.data,
      horaInicio: i.horaInicio, horaFim: i.horaFim, local: i.local, observacoes: i.observacoes, corEquipa: this.corItem(i),
      estado: '' as any, motivoEstado: null, versao: 0, idPresenca: null, aprovadoPor: null, dataAprovacao: null,
      numConvocados: null as any, numAusencias: 0, naoAprovadoATempo: false, podeAprovar: false, avisos: null,
      fisicos: i.fisicos ?? null // v6 (R170): o calendário mostra-os como etiqueta do bloco
    };
  }

  private montar(): void {
    const c = this.clube;
    const h = paraYyyymmdd(hoje());
    const itens = (c?.itens ?? []).filter(i => !this.soMeus || i.meu);
    const jogos = (c?.jogos ?? []).filter(j => !this.soMeus || j.meu || j.convocado);
    this.destaqueIds = new Map();
    itens.filter(i => i.meu).forEach(i => this.destaqueIds.set('t' + i.id, 'O teu treino'));
    jogos.filter(j => j.convocado || j.meu).forEach(j => this.destaqueIds.set('j' + j.id, j.convocado ? 'Convocado' : 'O teu jogo'));
    this.diasCal = [];
    this.diasLista = [];
    for (let k = 0; k < 7; k++) {
      const date = somaDias(this.segunda, k);
      const data = paraYyyymmdd(date);
      const dItens = itens.filter(i => i.data === data);
      const dJogos = jogos.filter(j => j.data === data);
      this.diasCal.push({
        data, date, nome: nomeDia(date), abrev: abrevDia(date), diaMes: formataDiaMes(date), hoje: data === h, passado: data < h,
        treinos: dItens.map(i => this.paraTreino(i)), fora: [], jogos: dJogos
      });
      this.diasLista.push({
        data, nome: nomeDia(date), diaMes: formataDiaMes(date), hoje: data === h,
        itens: [
          ...dItens.map(i => ({ chave: 't' + i.id, item: i as ItemClubeAtleta | undefined, jogo: undefined as JogoSemanaData | undefined, o: chaveTreino(this.paraTreino(i)) })),
          ...dJogos.map(j => ({ chave: 'j' + j.id, item: undefined as ItemClubeAtleta | undefined, jogo: j as JogoSemanaData | undefined, o: chaveJogo(j) }))
        ].sort((a, b) => comparaItens(a.o, b.o)).map(({ chave, item, jogo }) => ({ chave, item, jogo }))
      });
    }
  }

  get semItens(): boolean { return this.diasLista.every(d => d.itens.length === 0); }

  // Apresentação da lista (< 992px)
  nome(i: ItemClubeAtleta): string { return i.idGrupo ? (i.nomeGrupo ?? '') : (i.nomeEquipa ?? ''); }
  horas(i: ItemClubeAtleta): string { return intervalo(i.horaInicio, i.horaFim); }
  // v6 (R170): físicos ligados, como linhas do item (antes: acima do horário; os outros: abaixo)
  fisAntes(i: ItemClubeAtleta): FisicoData[] { return fisicosAntes(i); }
  fisDepois(i: ItemClubeAtleta): FisicoData[] { return fisicosDepois(i); }
  horaFis(f: FisicoData): string { return intervaloFisico(f); }
  restoFis(f: FisicoData, i: ItemClubeAtleta): string { return restoFisico(f, i.local); }
  tipo(i: ItemClubeAtleta): string | null { return i.idGrupo ? '' : i.tipo === 'ESCALAO' ? null : textoTipo(i); }
  fundo(i: ItemClubeAtleta): string { return corDaEquipa(i.idGrupo || i.idEquipa, this.corItem(i)); }
  texto(i: ItemClubeAtleta): string { return contrasteDe(this.fundo(i)); }
  bordo(i: ItemClubeAtleta): string { return tomEscuro(corDaEquipa(i.idGrupo || i.idEquipa, this.corItem(i))); }

  /** No calendário, só os jogos em que está convocado abrem (Q65); os treinos não têm detalhe para o atleta. */
  abrirJogo(j: JogoSemanaData): void {
    if (j.podeAbrir ?? j.convocado) { this.router.navigate(['/jogo', j.id]); }
  }

  trackItem(_: number, i: ItemDiaClube): string { return i.chave; }
}
