import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { SemanaClubeAtletaData } from '../microCicloData';
import { formataDiaMes, hoje, nomeDia, paraYyyymmdd, somaDias } from '../micro-ciclo-datas';
import { AcaoItem, DiaSemanaAtleta, ItemSemanaAtleta } from './semana-atleta-modelo';
import { ItemAtletaComponent } from '../item-atleta/item-atleta.component';

// A agenda da semana do atleta, só de apresentação: a página é dona dos dados, da semana, do filtro e das ações.
// Vista simples: uma só apresentação, os 7 dias em lista (os passados atenuados, "Hoje" só assinalado).
@Component({
  selector: 'app-semana-atleta',
  standalone: true,
  imports: [CommonModule, ItemAtletaComponent],
  templateUrl: './semana-atleta.component.html',
  styleUrls: ['./semana-atleta.component.scss']
})
export class SemanaAtletaComponent {
  @Input({ required: true }) dias: DiaSemanaAtleta[] = [];
  @Input() clube: SemanaClubeAtletaData | null = null;
  @Input() filtro: 'meus' | 'clube' = 'meus';
  @Input() aGravar: { id: number; acao: AcaoItem } | null = null;
  @Input() erros: Record<number, string> = {};
  /** D7 (§7.6): os dias (yyyymmdd) indisponíveis; vazio por omissão, sem nada no DOM. */
  @Input() indisponiveis: ReadonlySet<number> = new Set();
  @Output() acao = new EventEmitter<{ acao: AcaoItem; item: ItemSemanaAtleta; origem: HTMLElement }>();

  get publicado(): boolean { return this.clube?.publicado !== false; }

  itensDe(d: DiaSemanaAtleta): ItemSemanaAtleta[] { return this.filtro === 'meus' ? d.itens.filter(i => i.doAtleta) : d.itens; }
  indisponivel(d: DiaSemanaAtleta): boolean { return this.indisponiveis.has(d.data); }

  /** "Hoje", "Amanhã" ou "Quinta" (com maiúscula no código: ::first-letter não funciona em flex). */
  titulo(d: DiaSemanaAtleta): string {
    if (this.eHoje(d)) { return 'Hoje'; }
    if (d.data === paraYyyymmdd(somaDias(hoje(), 1))) { return 'Amanhã'; }
    const n = nomeDia(d.date);
    return n.charAt(0).toUpperCase() + n.slice(1);
  }
  diaMes(d: DiaSemanaAtleta): string { return formataDiaMes(d.date); }
  eHoje(d: DiaSemanaAtleta): boolean { return d.data === paraYyyymmdd(hoje()); }
  passado(d: DiaSemanaAtleta): boolean { return d.data < paraYyyymmdd(hoje()); }
  vazio(): string { return this.filtro === 'meus' ? 'Livre' : 'Sem treinos nem jogos'; }

  gravarDe(i: ItemSemanaAtleta): AcaoItem | null { return i.meu && this.aGravar?.id === i.meu.id ? this.aGravar.acao : null; }
  erroDe(i: ItemSemanaAtleta): string | null { return i.meu ? (this.erros[i.meu.id] ?? null) : null; }

  trackItem(_: number, i: ItemSemanaAtleta): string { return i.chave; }
  trackDia(_: number, d: DiaSemanaAtleta): number { return d.data; }
}
