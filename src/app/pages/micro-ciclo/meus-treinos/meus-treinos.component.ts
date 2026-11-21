import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges } from '@angular/core';
import { ToastrService } from 'ngx-toastr';
import { ConfirmacaoService } from '../../../services/confirmacao.service';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { MicroCicloService } from '../../../services/micro-ciclo.service';
import { JogoCartaoComponent } from '../jogo-cartao/jogo-cartao.component';
import {
  AcaoAusencia, CATEGORIAS_AUSENCIA, JogoSemanaData, CategoriaAusencia, MOTIVO_AUSENCIA_MAX, TreinoAtletaData, chaveJogo, chaveTreino,
  comparaItens, corDaEquipa, textoCategoria, textoTipo, contrasteDe, tomEscuro, fisicosAntes, fisicosDepois, restoFisico, intervaloFisico
} from '../microCicloData';
import {
  formataDiaMes, formataTimestamp, hoje, intervalo, minutos, nomeDia, paraYyyymmdd, segundaDe, somaDias
} from '../micro-ciclo-datas';
import { mensagemErroGravar, mensagemErroLista } from '../../administracao/convite-link';

interface DiaAtleta { data: number; nome: string; diaMes: string; hoje: boolean; treinos: TreinoAtletaData[]; jogos: JogoSemanaData[]; }

// "Os meus treinos" do atleta (v5: na página Micro Ciclo; antes, bloco da ficha): treinos da semana atual ou seguinte, "Não vou" / "Afinal vou" (R26–R40).
// Usa só getTreinosAtleta, getJogosAtleta (v4) e indicarAusencia (o ATLETA recebe 403 nas outras rotas do Micro Ciclo).
@Component({
  selector: 'app-meus-treinos',
  standalone: true,
  imports: [CommonModule, FormsModule, JogoCartaoComponent],
  templateUrl: './meus-treinos.component.html',
  styleUrls: ['./meus-treinos.component.scss']
})
export class MeusTreinosComponent implements OnChanges {
  @Input({ required: true }) idJogador!: number;
  /** v5: dia (yyyymmdd) a mostrar ao abrir, vindo da notificação (?dia=). */
  @Input() dia: number | null = null;
  /** v8: muda quando a página confirmou treinos (o aviso do topo); recarrega. */
  @Input() atualizar = 0;
  /** v8: o atleta respondeu (a página recarrega o aviso "por confirmar"). */
  @Output() respondeu = new EventEmitter<void>();

  seguinte = false;
  dias: DiaAtleta[] = [];
  loading = false;
  erroCarregar = '';

  // Formulário "Não vou" (um de cada vez, no próprio cartão)
  idForm = 0;
  categoria: CategoriaAusencia | null = null;
  motivo = '';
  aGravar = 0;
  erros: Record<number, string> = {};

  readonly categorias = CATEGORIAS_AUSENCIA;
  readonly max = MOTIVO_AUSENCIA_MAX;
  readonly textoCategoria = textoCategoria;
  readonly textoTipo = textoTipo;
  readonly intervalo = intervalo;
  // v6 (R170): o físico ligado é uma linha do treino (a sessão)
  readonly fisicosAntes = fisicosAntes;
  readonly fisicosDepois = fisicosDepois;
  readonly restoFisico = restoFisico;
  readonly horaFis = intervaloFisico;
  readonly formataTimestamp = formataTimestamp;

  constructor(private microCicloService: MicroCicloService, private confirmacao: ConfirmacaoService, private toastr: ToastrService) { }

  ngOnChanges(ch: SimpleChanges): void {
    // O dia da notificação pode ser da semana seguinte
    if (ch['dia'] && this.dia) { this.seguinte = this.dia >= paraYyyymmdd(somaDias(segundaDe(hoje()), 7)); }
    this.carregar();
  }

  get titulo(): string { return this.seguinte ? 'Os meus treinos da próxima semana' : 'Os meus treinos desta semana'; }

  private get segunda(): Date { return somaDias(segundaDe(hoje()), this.seguinte ? 7 : 0); }

  mudarSemana(seguinte: boolean): void {
    if (this.seguinte === seguinte) { return; }
    this.seguinte = seguinte;
    this.carregar();
  }

  carregar(): void {
    if (!(this.idJogador > 0)) { return; }
    this.loading = true;
    this.erroCarregar = '';
    this.fecharForm();
    const segunda = this.segunda;
    const data = paraYyyymmdd(segunda);
    // v4 (R96): os jogos vêm à parte; um erro só nos jogos (backend antigo) não esconde os treinos
    forkJoin({
      treinos: this.microCicloService.getTreinosAtleta(this.idJogador, data),
      jogos: this.microCicloService.getJogosAtleta(this.idJogador, data).pipe(catchError(() => of([] as JogoSemanaData[])))
    }).subscribe({
      next: (r) => {
        this.montar(segunda, r.treinos ?? [], r.jogos ?? []);
        this.loading = false;
        if (this.dia) { setTimeout(() => document.getElementById('mt-dia-' + this.dia)?.scrollIntoView({ block: 'start' })); }
      },
      error: (err) => {
        console.error('MeusTreinos | carregar | erro', err);
        this.loading = false;
        this.dias = [];
        this.erroCarregar = mensagemErroLista(err, 'Não foi possível ver os teus treinos.', 'Não foi possível carregar os teus treinos.');
      }
    });
  }

  private montar(segunda: Date, lista: TreinoAtletaData[], jogos: JogoSemanaData[]): void {
    const h = paraYyyymmdd(hoje());
    this.dias = [0, 1, 2, 3, 4, 5, 6].map(i => {
      const d = somaDias(segunda, i);
      const data = paraYyyymmdd(d);
      return {
        data, nome: nomeDia(d), diaMes: formataDiaMes(d), hoje: data === h,
        // v5 (R105): a mesma ordem das outras vistas (hora, escalão, jogo antes do treino, sub-grupo)
        treinos: lista.filter(t => t.data === data)
          .sort((a, b) => comparaItens(chaveTreino({ ...a, idEquipa: 1 }), chaveTreino({ ...b, idEquipa: 1 }))),
        jogos: jogos.filter(j => j.data === data)
      };
    });
  }

  get semTreinos(): boolean { return this.dias.every(d => d.treinos.length === 0 && d.jogos.length === 0); }

  /** Ordem por hora dentro do dia (CSS order): treinos e jogos misturados; sem hora vai para o fim. */
  ordem(hora: string | null | undefined): number { const m = minutos(hora); return isNaN(m) ? 2000 : m; }

  /** Posição de cada item no dia pela ordem de comparaItens (CSS order: treinos e jogos misturados). */
  ordemTreino(d: DiaAtleta, t: TreinoAtletaData): number { return this.posicoes(d).indexOf('t' + t.id); }
  ordemJogo(d: DiaAtleta, j: JogoSemanaData): number { return this.posicoes(d).indexOf('j' + j.id); }
  private posicoes(d: DiaAtleta): string[] {
    return [
      ...d.treinos.map(t => ({ k: 't' + t.id, o: chaveTreino({ ...t, idEquipa: 1 }) })),
      ...d.jogos.map(j => ({ k: 'j' + j.id, o: chaveJogo(j) }))
    ].sort((a, b) => comparaItens(a.o, b.o)).map(x => x.k);
  }

  corFundo(t: TreinoAtletaData): string { return corDaEquipa(0, t.corEquipa); }
  corTexto(t: TreinoAtletaData): string { return contrasteDe(this.corFundo(t)); }
  corBordo(t: TreinoAtletaData): string { return tomEscuro(corDaEquipa(0, t.corEquipa)); }

  abrevDe(d: DiaAtleta): string { return d.hoje ? 'Hoje' : d.nome; }

  // --- Ausência ----------------------------------------------------------------
  abrirForm(t: TreinoAtletaData): void {
    this.idForm = t.id;
    this.categoria = null;
    this.motivo = '';
    delete this.erros[t.id];
  }

  fecharForm(): void { this.idForm = 0; }

  get motivoObrigatorio(): boolean { return this.categoria === 'OUTRO'; }
  get formValido(): boolean {
    return !!this.categoria && this.motivo.length <= this.max && (!this.motivoObrigatorio || this.motivo.trim().length > 0);
  }

  indicar(t: TreinoAtletaData): void {
    if (!this.formValido) { return; }
    this.enviar(t, 'INDICAR', this.categoria, this.motivo.trim() || null);
  }

  enviar(t: TreinoAtletaData, acao: AcaoAusencia, categoria: CategoriaAusencia | null = null, motivo: string | null = null): void {
    this.aGravar = t.id;
    delete this.erros[t.id];
    this.microCicloService.indicarAusencia(t.id, acao, t.versao, categoria, motivo).subscribe({
      next: (novo) => {
        this.aGravar = 0;
        this.fecharForm();
        this.substituir(novo ?? t);
        this.respondeu.emit();
      },
      error: (err) => {
        console.error('MeusTreinos | indicarAusencia | erro', err);
        this.aGravar = 0;
        this.erros[t.id] = mensagemErroGravar(err, 'Não foi possível gravar. Tenta de novo.');
      }
    });
  }

  private substituir(novo: TreinoAtletaData): void {
    for (const d of this.dias) {
      const i = d.treinos.findIndex(x => x.id === novo.id);
      if (i >= 0) { d.treinos[i] = novo; }
    }
  }

  podeAgir(t: TreinoAtletaData): boolean { return t.estado === 'APROVADO'; }

  // --- v8: "Vou" (R218–R230) ----------------------------------------------------------------------------
  /** O backend é v8 (manda podeResponder). Sem isto, fica tudo como na v7. */
  v8(t: TreinoAtletaData): boolean { return t.podeResponder !== undefined; }
  /** Confirmou e o treino não mudou desde então. */
  confirmou(t: TreinoAtletaData): boolean { return t.resposta === 'VOU' && !t.caducada; }
  /** Precisa de resposta: pode responder, não avisou que não vai e não tem um "Vou" válido. */
  porResponder(t: TreinoAtletaData): boolean { return !!t.podeResponder && !t.ausencia && !this.confirmou(t); }

  get porConfirmar(): TreinoAtletaData[] {
    return this.dias.flatMap(d => d.treinos).filter(t => this.porResponder(t) && !!t.sessao);
  }

  responder(t: TreinoAtletaData, acao: 'VOU' | 'ANULAR'): void {
    this.aGravar = t.id;
    delete this.erros[t.id];
    this.microCicloService.responderTreino(t.id, acao, acao === 'VOU' ? (t.sessao ?? null) : null).subscribe({
      next: (novo) => {
        this.aGravar = 0;
        this.substituir(novo ?? t);
        this.respondeu.emit();
      },
      error: (err) => {
        console.error('MeusTreinos | responderTreino | erro', err);
        this.aGravar = 0;
        // 409: mudou entretanto, fora do prazo ou já não está aprovado; mostra o treino como está agora
        if (err?.status === 409) {
          this.erros[t.id] = /mudou/i.test(err?.error?.message ?? '')
            ? 'O treino mudou entretanto. Vê as horas novas e confirma de novo.'
            : mensagemErroGravar(err, 'Já não é possível responder a este treino.');
          this.carregar();
          return;
        }
        this.erros[t.id] = mensagemErroGravar(err, 'Não foi possível gravar. Tenta de novo.');
      }
    });
  }

  async confirmarTodos(): Promise<void> {
    const lista = this.porConfirmar;
    if (!lista.length || this.aGravar) { return; }
    if (!(await this.confirmacao.confirmar({
      titulo: lista.length === 1 ? 'Confirmar que vais a 1 treino?' : `Confirmar que vais aos ${lista.length} treinos?`,
      texto: 'Ficam confirmados com as horas que vês agora.',
      detalhes: lista.map(t => `${this.diaDe(t)} ${t.horaInicio}, ${t.nomeEquipa}`),
      botaoConfirmar: 'Confirmar que vou'
    }))) { return; }
    this.aGravar = -1;
    this.microCicloService.confirmarTodos(this.idJogador, lista.map(t => ({ id: t.id, sessao: t.sessao! }))).subscribe({
      next: (r) => {
        this.aGravar = 0;
        const ok = r?.confirmados?.length ?? 0;
        const mudaram = (r?.falhas ?? []).length;
        const texto = `${ok === 1 ? '1 treino confirmado' : ok + ' treinos confirmados'}`
          + (mudaram ? `; ${mudaram === 1 ? '1 mudou' : mudaram + ' mudaram'} entretanto: confirma de novo.` : '.');
        if (mudaram) { this.toastr.warning(texto); } else { this.toastr.success(texto); }
        this.respondeu.emit();
        this.carregar();
      },
      error: (err) => {
        this.aGravar = 0;
        this.toastr.error(mensagemErroGravar(err, 'Não foi possível confirmar os treinos. Tenta de novo.'));
        this.carregar();
      }
    });
  }

  private diaDe(t: TreinoAtletaData): string { return this.dias.find(d => d.data === t.data)?.nome ?? ''; }
}
