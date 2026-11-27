import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { SemanaClubeAtletaData } from '../microCicloData';
import { abrevDia, formataDiaMes, hoje, nomeDia, paraYyyymmdd, somaDias } from '../micro-ciclo-datas';
import { AcaoItem, DiaSemanaAtleta, ItemSemanaAtleta, porResponder } from './semana-atleta-modelo';
import { ItemAtletaComponent } from '../item-atleta/item-atleta.component';

// A agenda da semana do atleta (redesenho, §7.3), só de apresentação: a página é dona dos dados, do dia, do filtro e
// das ações. Três apresentações: "dia" (barra de dias + um dia), "semana" (os 7 dias em lista) e "grelha" (≥ 1200px).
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
  @Input() apres: 'dia' | 'semana' | 'grelha' = 'dia';
  @Input() filtro: 'meus' | 'clube' = 'meus';
  /** Índice do dia mostrado em "dia" (0 = segunda). */
  @Input() dia = 0;
  @Input() podeAnterior = true;
  @Input() podeSeguinte = true;
  @Input() aGravar: { id: number; acao: AcaoItem } | null = null;
  @Input() erros: Record<number, string> = {};
  /** D7 (§7.6): os dias (yyyymmdd) indisponíveis; vazio por omissão, sem nada no DOM. */
  @Input() indisponiveis: ReadonlySet<number> = new Set();
  /** O índice pedido (pode ser -1 ou 7: a página decide se muda de semana). */
  @Output() mudarDia = new EventEmitter<number>();
  @Output() acao = new EventEmitter<{ acao: AcaoItem; item: ItemSemanaAtleta; origem: HTMLElement }>();
  @Output() abrirItem = new EventEmitter<ItemSemanaAtleta>();

  get publicado(): boolean { return this.clube?.publicado !== false; }

  itensDe(d: DiaSemanaAtleta): ItemSemanaAtleta[] { return this.filtro === 'meus' ? d.itens.filter(i => i.doAtleta) : d.itens; }
  marcasDe(d: DiaSemanaAtleta): number { return d.itens.filter(i => i.doAtleta && !i.cancelado).length; }
  temPorConfirmar(d: DiaSemanaAtleta): boolean { return d.itens.some(i => porResponder(i)); }
  /** Até 3 pontos (os itens do atleta no dia). */
  pontos(d: DiaSemanaAtleta): number[] { return Array.from({ length: Math.min(3, this.marcasDe(d)) }, (_, k) => k); }
  indisponivel(d: DiaSemanaAtleta): boolean { return this.indisponiveis.has(d.data); }

  nomeDia(d: DiaSemanaAtleta): string { return nomeDia(d.date); }
  /** "Hoje", "Amanhã" ou "Quinta" (com maiúscula no código: ::first-letter não funciona em flex). */
  titulo(d: DiaSemanaAtleta): string {
    if (this.eHoje(d)) { return 'Hoje'; }
    if (d.data === paraYyyymmdd(somaDias(hoje(), 1))) { return 'Amanhã'; }
    const n = nomeDia(d.date);
    return n.charAt(0).toUpperCase() + n.slice(1);
  }
  abrevDia(d: DiaSemanaAtleta): string { return abrevDia(d.date); }
  diaMes(d: DiaSemanaAtleta): string { return formataDiaMes(d.date); }
  eHoje(d: DiaSemanaAtleta): boolean { return d.data === paraYyyymmdd(hoje()); }
  passado(d: DiaSemanaAtleta): boolean { return d.data < paraYyyymmdd(hoje()); }
  vazio(): string { return this.filtro === 'meus' ? 'Livre' : 'Sem treinos nem jogos'; }

  // --- Lista: os dias que já passaram ficam recolhidos (o que interessa é hoje e a seguir) ---------------------
  verAnteriores = false;
  get anteriores(): DiaSemanaAtleta[] { return this.dias.filter(d => this.passado(d)); }
  get diasLista(): DiaSemanaAtleta[] { return this.verAnteriores ? this.dias : this.dias.filter(d => !this.passado(d)); }
  get nAnteriores(): number { return this.anteriores.reduce((n, d) => n + this.itensDe(d).length, 0); }

  gravarDe(i: ItemSemanaAtleta): AcaoItem | null { return i.meu && this.aGravar?.id === i.meu.id ? this.aGravar.acao : null; }
  erroDe(i: ItemSemanaAtleta): string | null { return i.meu ? (this.erros[i.meu.id] ?? null) : null; }

  // --- Barra de dias: setas e Home/End, presos nos extremos da semana (P9) -------------------------------------
  tecla(ev: KeyboardEvent): void {
    const n = ev.key === 'ArrowRight' ? this.dia + 1 : ev.key === 'ArrowLeft' ? this.dia - 1
      : ev.key === 'Home' ? 0 : ev.key === 'End' ? 6 : null;
    if (n === null) { return; }
    ev.preventDefault();
    const alvo = Math.max(0, Math.min(6, n));
    if (alvo !== this.dia) { this.mudarDia.emit(alvo); }
    setTimeout(() => (document.getElementById('sa-tab-' + alvo) as HTMLElement | null)?.focus());
  }

  // Swipe (≥ 50px na horizontal), sem animação
  private x0: number | null = null;
  private y0 = 0;
  inicioToque(ev: PointerEvent): void { if (ev.pointerType !== 'mouse') { this.x0 = ev.clientX; this.y0 = ev.clientY; } }
  fimToque(ev: PointerEvent): void {
    if (this.x0 === null) { return; }
    const dx = ev.clientX - this.x0;
    const dy = ev.clientY - this.y0;
    this.x0 = null;
    if (Math.abs(dx) < 50 || Math.abs(dx) <= Math.abs(dy)) { return; }
    if (dx < 0 && this.podeSeguinte) { this.mudarDia.emit(this.dia + 1); }
    if (dx > 0 && this.podeAnterior) { this.mudarDia.emit(this.dia - 1); }
  }

  trackItem(_: number, i: ItemSemanaAtleta): string { return i.chave; }
  trackDia(_: number, d: DiaSemanaAtleta): number { return d.data; }
}
