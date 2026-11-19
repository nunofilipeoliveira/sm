import { Component, Input, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { MicroCicloService } from '../../../services/micro-ciclo.service';
import { ResultadoCopiaData, TreinoData, textoTipo } from '../microCicloData';
import {
  abrevDia, deYyyymmdd, formataDiaMes, hoje, inicioPassou, intervalo, nomeDia, paraYyyymmdd, somaDias
} from '../micro-ciclo-datas';
import { mensagemErroGravar } from '../../administracao/convite-link';
import { ConfirmacaoService } from '../../../services/confirmacao.service';

interface DiaCopia { data: number; abrev: string; nome: string; diaMes: string; desativado: boolean; origem: boolean; }

// v4 (R86–R90): copiar um treino para outros dias da semana (e, opcional FR-v4-9, para as semanas seguintes).
// Substitui o "Duplicar". Um só pedido (copiarTreino), com o resultado por data.
@Component({
  selector: 'app-copiar-treino',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './copiar-treino.component.html',
  styleUrls: ['./copiar-treino.component.scss']
})
export class CopiarTreinoComponent implements OnInit {
  @Input({ required: true }) treino!: TreinoData;
  /** Segunda-feira da semana mostrada (yyyymmdd). */
  @Input({ required: true }) segunda!: number;

  dias: DiaCopia[] = [];
  escolhidos = new Set<number>();
  manterAjustes = false;
  semanasSeguintes = 0;
  aGravar = false;
  erro = '';
  resultado: ResultadoCopiaData | null = null;

  constructor(public modal: NgbActiveModal, private microCicloService: MicroCicloService, private confirmacao: ConfirmacaoService) { }

  ngOnInit(): void {
    const h = paraYyyymmdd(hoje());
    this.dias = [0, 1, 2, 3, 4, 5, 6].map(i => {
      const d = somaDias(deYyyymmdd(this.segunda), i);
      const data = paraYyyymmdd(d);
      return {
        data, abrev: abrevDia(d), nome: nomeDia(d), diaMes: formataDiaMes(d), origem: data === this.treino.data,
        desativado: data < h || inicioPassou(data, this.treino.horaInicio)
      };
    });
  }

  get titulo(): string {
    const t = this.treino;
    return `${t.nomeEquipa}${t.subGrupo ? ' (' + t.subGrupo + ')' : ''}, ${textoTipo(t)}, ${intervalo(t.horaInicio, t.horaFim)}`;
  }

  get origemEscolhida(): boolean { return this.escolhidos.has(this.treino.data); }

  alternar(d: DiaCopia): void {
    if (d.desativado) { return; }
    this.escolhidos.has(d.data) ? this.escolhidos.delete(d.data) : this.escolhidos.add(d.data);
  }

  /** Datas a enviar: os dias escolhidos e, com "semanas seguintes", os mesmos dias da semana nessas semanas. */
  get datas(): number[] {
    const base = [...this.escolhidos].sort();
    const todas = [...base];
    for (let k = 1; k <= this.semanasSeguintes; k++) {
      base.forEach(n => todas.push(paraYyyymmdd(somaDias(deYyyymmdd(n), 7 * k))));
    }
    return todas;
  }

  textoData(n: number): string { const d = deYyyymmdd(n); return `${nomeDia(d)}, ${formataDiaMes(d)}`; }

  async copiar(): Promise<void> {
    const datas = this.datas;
    if (datas.length === 0 || this.aGravar) { return; }
    const dias = [...this.escolhidos].sort().map(n => nomeDia(deYyyymmdd(n)));
    const semanas = this.semanasSeguintes > 0 ? ` (esta semana e as ${this.semanasSeguintes} seguintes)` : '';
    const ok = await this.confirmacao.confirmar({
      titulo: 'Copiar o treino?',
      texto: `${this.treino.nomeGrupo || this.treino.nomeEquipa} ${intervalo(this.treino.horaInicio, this.treino.horaFim)} para ${dias.join(', ')}${semanas}.`,
      botaoConfirmar: datas.length === 1 ? 'Copiar para 1 dia' : `Copiar para ${datas.length} dias`
    });
    if (!ok) { return; }
    this.aGravar = true;
    this.erro = '';
    this.microCicloService.copiarTreino(this.treino.id, datas, this.manterAjustes).subscribe({
      next: (r) => { this.aGravar = false; this.resultado = { criados: r?.criados ?? [], falhas: r?.falhas ?? [] }; },
      error: (err) => {
        console.error('CopiarTreino | copiar | erro', err);
        this.aGravar = false;
        this.erro = mensagemErroGravar(err, 'Não foi possível copiar o treino.');
      }
    });
  }

  get avisos(): string[] { return (this.resultado?.criados ?? []).flatMap(t => t.avisos ?? []); }

  fechar(): void {
    if (this.resultado && this.resultado.criados.length > 0) { this.modal.close(true); } else { this.modal.dismiss(); }
  }
}
