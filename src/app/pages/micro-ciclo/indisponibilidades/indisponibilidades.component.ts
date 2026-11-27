import { Component, EventEmitter, Input, OnInit, Output, TemplateRef, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NgbModal, NgbModalRef } from '@ng-bootstrap/ng-bootstrap';
import { MicroCicloService } from '../../../services/micro-ciclo.service';
import { ConfirmacaoService } from '../../../services/confirmacao.service';
import {
  CATEGORIAS_AUSENCIA, CategoriaAusencia, IndisponibilidadeData, MOTIVO_AUSENCIA_MAX, SituacaoIndisponibilidade, textoCategoria
} from '../microCicloData';
import { deYyyymmdd, formataDiaMes, hoje, paraYyyymmdd, somaDias } from '../micro-ciclo-datas';
import { mensagemErroGravar, mensagemErroLista } from '../../administracao/convite-link';

/** Q5: o mesmo limite do servidor (IndisponibilidadeHelper.MAXIMO_DIAS). */
const MAXIMO_DIAS = 90;

const TEXTO_SITUACAO: Record<SituacaoIndisponibilidade, string> = {
  AGENDADA: 'Agendada', EM_CURSO: 'Em curso', TERMINADA: 'Terminada', CANCELADA: 'Cancelada'
};

interface FormIndisponibilidade {
  id: number;
  inicio: string;            // yyyy-mm-dd (input type="date")
  fim: string;
  categoria: CategoriaAusencia | null;
  motivo: string;
  podeMudarInicio: boolean;
  passo: 'dados' | 'confirmar';
  previa: IndisponibilidadeData | null;
  erro: string;
}

function paraIso(n: number): string {
  const s = String(n);
  return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
}
function deIso(s: string): number { return /^\d{4}-\d{2}-\d{2}$/.test(s) ? Number(s.replace(/-/g, '')) : 0; }
function plural(n: number, um: string, varios: string): string { return n === 1 ? `1 ${um}` : `${n} ${varios}`; }

// "As minhas indisponibilidades" (desenho das indisponibilidades §7.1, FE-2): lista, criar, editar e cancelar.
// Fica na página do atleta, no ponto D7 do redesenho. Cada escrita é pré-visualizada pelo servidor (simular, Z11)
// antes de ser confirmada (R8). Com 403/404 na leitura (funcionalidade desligada ou backend antigo) não mostra nada.
@Component({
  selector: 'app-indisponibilidades',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './indisponibilidades.component.html',
  styleUrls: ['./indisponibilidades.component.scss']
})
export class IndisponibilidadesComponent implements OnInit {
  @Input({ required: true }) idJogador!: number;
  /** Depois de criar, editar ou cancelar: as ausências dos treinos mudaram. */
  @Output() mudou = new EventEmitter<void>();
  /** Os dias (yyyymmdd) cobertos pelas indisponibilidades ativas, para a marca por dia da semana (D7). */
  @Output() dias = new EventEmitter<ReadonlySet<number>>();

  @ViewChild('formulario') private formulario!: TemplateRef<unknown>;

  lista: IndisponibilidadeData[] = [];
  carregado = false;
  oculto = false;
  erroLista = '';
  aviso = '';
  avisoErro = false;
  avisoSemTreinador = false;
  aGravar = false;
  aCancelar: number | null = null;
  f: FormIndisponibilidade | null = null;
  private ref?: NgbModalRef;

  readonly categorias = CATEGORIAS_AUSENCIA;
  readonly max = MOTIVO_AUSENCIA_MAX;
  readonly maximoDias = MAXIMO_DIAS;
  readonly textoCategoria = textoCategoria;

  constructor(private microCicloService: MicroCicloService, private modal: NgbModal, private confirmacao: ConfirmacaoService) { }

  ngOnInit(): void { this.carregar(); }

  carregar(): void {
    if (!(this.idJogador > 0)) { this.oculto = true; return; }
    this.erroLista = '';
    this.microCicloService.getIndisponibilidades(this.idJogador).subscribe({
      next: (l) => {
        this.lista = l ?? [];
        this.carregado = true;
        this.dias.emit(this.diasCobertos());
      },
      error: (err) => {
        console.error('Indisponibilidades | carregar | erro', err?.status);
        // CA30 e backend antigo: sem a secção
        if (err?.status === 403 || err?.status === 404) { this.oculto = true; this.dias.emit(new Set()); return; }
        this.erroLista = mensagemErroLista(err, 'Não tens acesso às indisponibilidades.', 'Não foi possível carregar as tuas indisponibilidades.');
      }
    });
  }

  private diasCobertos(): ReadonlySet<number> {
    const s = new Set<number>();
    for (const i of this.lista.filter(x => x.estado === 'ATIVA')) {
      for (let d = deYyyymmdd(i.dataInicio), k = 0; paraYyyymmdd(d) <= i.dataFim && k <= MAXIMO_DIAS; d = somaDias(d, 1), k++) {
        s.add(paraYyyymmdd(d));
      }
    }
    return s;
  }

  /** v3: as em curso e as agendadas ficam à vista; as terminadas e as canceladas, recolhidas. */
  get atuais(): IndisponibilidadeData[] { return this.lista.filter(i => !this.passada(i)); }
  get anteriores(): IndisponibilidadeData[] { return this.lista.filter(i => this.passada(i)); }
  private passada(i: IndisponibilidadeData): boolean { return i.situacao === 'TERMINADA' || i.situacao === 'CANCELADA'; }

  // --- Textos ----------------------------------------------------------------------------------------------------
  intervalo(de: number, ate: number): string {
    const a = formataDiaMes(deYyyymmdd(de));
    return de === ate ? a : `${a} a ${formataDiaMes(deYyyymmdd(ate))}`;
  }
  situacao(i: IndisponibilidadeData): string { return TEXTO_SITUACAO[i.situacao] ?? i.situacao; }
  cobre(i: { treinos: number; jogos: number }): string {
    return `${plural(i.treinos, 'treino', 'treinos')} e ${plural(i.jogos, 'jogo', 'jogos')}`;
  }
  jogosConvocado(datas: number[]): string {
    return datas.map(d => formataDiaMes(deYyyymmdd(d))).join(', ');
  }
  motivoDe(i: IndisponibilidadeData): string { return textoCategoria(i.categoria) + (i.motivo ? `, ${i.motivo}` : ''); }

  // --- Formulário (criar e editar) -------------------------------------------------------------------------------------
  get hojeIso(): string { return paraIso(paraYyyymmdd(hoje())); }

  nova(origem: EventTarget | null): void {
    const h = this.hojeIso;
    this.abrir({ id: 0, inicio: h, fim: h, categoria: null, motivo: '', podeMudarInicio: true, passo: 'dados', previa: null, erro: '' }, origem);
  }

  editar(i: IndisponibilidadeData, origem: EventTarget | null): void {
    this.abrir({
      id: i.id, inicio: paraIso(i.dataInicio), fim: paraIso(i.dataFim), categoria: i.categoria, motivo: i.motivo ?? '',
      podeMudarInicio: i.podeMudarInicio, passo: 'dados', previa: null, erro: ''
    }, origem);
  }

  private abrir(f: FormIndisponibilidade, origem: EventTarget | null): void {
    this.f = f;
    this.aviso = '';
    this.ref = this.modal.open(this.formulario, { modalDialogClass: 'modal-fullscreen-sm-down', ariaLabelledBy: 'ind-titulo' });
    setTimeout(() => (document.querySelector('.ind-form input:not([disabled])') as HTMLElement | null)?.focus());
    const fim = () => { this.f = null; this.ref = undefined; setTimeout(() => (origem as HTMLElement | null)?.focus?.()); };
    this.ref.result.then(fim, fim);
  }

  /** A mesma validação do servidor (CA2), para dizer logo o que falta; o servidor volta a validar. */
  get erroDados(): string {
    const f = this.f;
    if (!f) { return ''; }
    const ini = deIso(f.inicio);
    const fim = deIso(f.fim);
    const h = paraYyyymmdd(hoje());
    if (!ini || !fim) { return 'Indica as datas de início e de fim.'; }
    if (f.podeMudarInicio && ini < h) { return 'O início não pode ser antes de hoje.'; }
    if (fim < ini) { return 'O fim tem de ser no mesmo dia ou depois do início.'; }
    if (fim < h) { return 'O fim não pode ser antes de hoje.'; }
    if (Math.round((deYyyymmdd(fim).getTime() - deYyyymmdd(ini).getTime()) / 86_400_000) + 1 > MAXIMO_DIAS) {
      return `No máximo ${MAXIMO_DIAS} dias. Para mais tempo, cria outra a seguir.`;
    }
    if (!f.categoria) { return 'Escolhe o motivo.'; }
    if (f.categoria === 'OUTRO' && !f.motivo.trim()) { return 'Explica o motivo.'; }
    if (f.motivo.length > this.max) { return `O motivo tem no máximo ${this.max} caracteres.`; }
    return '';
  }

  get titulo(): string { return this.f?.id ? 'Alterar a indisponibilidade' : 'Nova indisponibilidade'; }

  /** Passo 1: o servidor simula e devolve as contagens (R8). Passo 2: grava de verdade. */
  continuar(): void {
    const f = this.f;
    if (!f || this.aGravar) { return; }
    if (f.passo === 'dados') {
      if (this.erroDados) { f.erro = this.erroDados; return; }
      this.gravar(f, true);
    } else {
      this.gravar(f, false);
    }
  }

  voltar(): void { if (this.f) { this.f.passo = 'dados'; this.f.erro = ''; } }

  private gravar(f: FormIndisponibilidade, simular: boolean): void {
    f.erro = '';
    this.aGravar = true;
    this.microCicloService.gravarIndisponibilidade(this.idJogador, {
      id: f.id, dataInicio: deIso(f.inicio), dataFim: deIso(f.fim), categoria: f.categoria!, motivo: f.motivo.trim() || null, simular
    }).subscribe({
      next: (r) => {
        this.aGravar = false;
        if (simular) {
          f.previa = r;
          f.passo = 'confirmar';
          setTimeout(() => (document.querySelector('.ind-form .ind-confirmar') as HTMLElement | null)?.focus());
          return;
        }
        this.ref?.close();
        this.depoisDeGravar(f.id ? 'Indisponibilidade alterada.' : 'Indisponibilidade guardada.', r);
      },
      error: (err) => {
        console.error('Indisponibilidades | gravar | erro', err?.status);
        this.aGravar = false;
        f.passo = 'dados';
        f.erro = mensagemErroGravar(err, 'Não foi possível guardar. Tenta de novo.');
      }
    });
  }

  private depoisDeGravar(texto: string, r: IndisponibilidadeData | null): void {
    this.avisoSemTreinador = !!r?.semTreinador;
    this.avisoErro = false;
    this.aviso = '';
    setTimeout(() => { this.aviso = texto; }, 50); // região viva: volta a anunciar o mesmo texto
    this.carregar();
    this.mudou.emit();
  }

  // --- Cancelar (R7) -------------------------------------------------------------------------------------------------
  async cancelar(i: IndisponibilidadeData): Promise<void> {
    if (this.aCancelar) { return; }
    this.aviso = '';
    this.aCancelar = i.id;
    let previa: IndisponibilidadeData;
    try {
      previa = await new Promise<IndisponibilidadeData>((ok, falha) =>
        this.microCicloService.cancelarIndisponibilidade(this.idJogador, i.id, true).subscribe({ next: ok, error: falha }));
    } catch (err: any) {
      this.aCancelar = null;
      this.erroCancelar(err);
      return;
    }
    const treinos = Math.max(0, i.treinos - (previa?.treinos ?? 0));
    const jogos = Math.max(0, i.jogos - (previa?.jogos ?? 0));
    const emCurso = i.situacao === 'EM_CURSO';
    const sim = await this.confirmacao.confirmar({
      titulo: `Cancelar a indisponibilidade de ${this.intervalo(i.dataInicio, i.dataFim)}?`,
      texto: (emCurso ? 'Já começou: termina ontem e os dias que já passaram ficam como estão. ' : '')
        + (treinos || jogos
          ? `Deixa de cobrir ${this.cobre({ treinos, jogos })}. Nesses treinos ficas sem resposta: confirma se vais.`
          : 'Não há treinos nem jogos marcados nestas datas.'),
      botaoConfirmar: 'Cancelar a indisponibilidade',
      botaoCancelar: 'Manter',
      perigo: true
    });
    if (!sim) { this.aCancelar = null; return; }
    this.microCicloService.cancelarIndisponibilidade(this.idJogador, i.id, false).subscribe({
      next: (r) => {
        this.aCancelar = null;
        this.depoisDeGravar('Indisponibilidade cancelada.', r);
      },
      error: (err) => { this.aCancelar = null; this.erroCancelar(err); }
    });
  }

  private erroCancelar(err: any): void {
    console.error('Indisponibilidades | cancelar | erro', err?.status);
    this.avisoSemTreinador = false;
    this.avisoErro = true;
    this.aviso = mensagemErroGravar(err, 'Não foi possível cancelar. Tenta de novo.');
    if (err?.status === 409) { this.carregar(); }
  }

  trackById(_: number, i: IndisponibilidadeData): number { return i.id; }
}
