import { Component, EventEmitter, Input, OnChanges, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { MicroCicloService } from '../../../services/micro-ciclo.service';
import { ICONE_ESTADO, TEXTO_ESTADO, TreinoData, intervaloFisico, textoTipo } from '../../micro-ciclo/microCicloData';
import {
  deYyyymmdd, formataDiaMes, hoje, inicioPassou, intervalo, nomeDia, paraYyyymmdd, segundaDe, somaDias
} from '../../micro-ciclo/micro-ciclo-datas';
import { mensagemErroLista } from '../../administracao/convite-link';

// Primeiro passo de "Marcar Presença" com o Micro Ciclo ligado (R51, R52): treinos planeados da equipa no dia,
// os "Por marcar" em atraso, e sempre "Adicionar treino manual" (R54).
@Component({
  selector: 'app-treinos-planeados',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './treinos-planeados.component.html',
  styleUrls: ['./treinos-planeados.component.scss']
})
export class TreinosPlaneadosComponent implements OnChanges {
  @Input({ required: true }) idEquipa!: number;
  @Output() escolher = new EventEmitter<TreinoData>();
  @Output() manual = new EventEmitter<void>();

  dia: Date = hoje();
  treinosDia: TreinoData[] = [];
  porMarcar: TreinoData[] = [];
  loading = false;
  erro = '';

  readonly textoEstado = TEXTO_ESTADO;
  readonly iconeEstado = ICONE_ESTADO;
  readonly textoTipo = textoTipo;
  readonly intervalo = intervalo;

  constructor(private microCicloService: MicroCicloService) { }

  ngOnChanges(): void { this.carregar(); }

  get tituloDia(): string {
    const prefixo = paraYyyymmdd(this.dia) === paraYyyymmdd(hoje()) ? 'Hoje, ' : '';
    return `${prefixo}${nomeDia(this.dia)}, ${formataDiaMes(this.dia)}`;
  }

  mudarDia(passo: number): void {
    this.dia = somaDias(this.dia, passo);
    this.carregar();
  }

  carregar(): void {
    if (!(this.idEquipa > 0)) { this.erro = 'Escolha a equipa no topo da página.'; return; }
    this.loading = true;
    this.erro = '';
    this.microCicloService.getTreinosEquipaDia(this.idEquipa, paraYyyymmdd(this.dia)).subscribe({
      next: (r) => {
        this.treinosDia = r?.dia ?? [];
        this.porMarcar = r?.porMarcar ?? [];
        this.loading = false;
      },
      error: (err) => {
        console.error('TreinosPlaneados | carregar | erro', err);
        this.loading = false;
        this.treinosDia = [];
        this.porMarcar = [];
        this.erro = mensagemErroLista(err, 'Não tem acesso aos treinos desta equipa.',
          'Não foi possível carregar os treinos planeados. Pode marcar um treino manual.');
      }
    });
  }

  realizado(t: TreinoData): boolean { return t.estado === 'REALIZADO' || !!t.idPresenca; }
  porMarcarAgora(t: TreinoData): boolean { return t.estado === 'APROVADO' && !t.idPresenca; }
  /** v6 (X8): a marcação abre no início da sessão (o físico "antes", se existir). */
  inicio(t: TreinoData): string { return t.inicioSessao ?? t.horaInicio; }
  comecou(t: TreinoData): boolean { return inicioPassou(t.data, this.inicio(t)); }
  /** v6 (R171): "inclui físico 17:00–18:00". */
  textoFisicos(t: TreinoData): string { return (t.fisicos ?? []).map(f => intervaloFisico(f)).join(", "); }
  diaDe(t: TreinoData): string { const d = deYyyymmdd(t.data); return `${nomeDia(d)}, ${formataDiaMes(d)}`; }
  semanaDe(t: TreinoData): number { return paraYyyymmdd(segundaDe(deYyyymmdd(t.data))); }
}
