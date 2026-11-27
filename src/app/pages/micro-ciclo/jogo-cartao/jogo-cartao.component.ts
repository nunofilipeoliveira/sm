import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import {
  JogoSemanaData, SIMBOLO_CLUBE_OMISSAO, corDaEquipa, equipaJogo, simboloClube, textoCasaFora, contrasteDe, tomEscuro,
  textoBalneariosJogo
} from '../microCicloData';
import { deYyyymmdd, nomeDia } from '../micro-ciclo-datas';

// Jogo da semana (v4, R91–R96), só leitura: abre /jogo/:id. Distingue-se do treino sem depender da cor:
// ícone person-skating, a palavra "Jogo" e um contorno duplo (W11).
@Component({
  selector: 'app-jogo-cartao',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './jogo-cartao.component.html',
  styleUrls: ['./jogo-cartao.component.scss']
})
export class JogoCartaoComponent {
  @Input({ required: true }) jogo!: JogoSemanaData;
  /** Cor guardada da equipa (coresEquipas); sem ela, a automática. */
  @Input() cor: string | null = null;
  /** v5 (R110, R111): atleta. Mostra "Convocado" ou "Jogo da tua equipa" e só é link quando pode abrir. */
  @Input() modoAtleta = false;
  /** Interruptor "Mostrar balneários" da página (R25). */
  @Input() mostrarBalnearios = true;

  /** Só no staff (o atleta vê o seu no item-atleta, P15): "Balneário 1 · Adv. Visitantes". */
  get balnearios(): string | null {
    return this.mostrarBalnearios && !this.modoAtleta ? textoBalneariosJogo(this.jogo, true) : null;
  }
  /** v2 (R59): "1 · Adv. Visitantes"; o texto longo fica no rótulo. Sem avisos (R62). */
  get balneariosCurto(): string | null {
    return this.mostrarBalnearios && !this.modoAtleta ? textoBalneariosJogo(this.jogo, true, true) : null;
  }

  private get base(): string { return corDaEquipa(this.jogo.idEquipa, this.cor ?? this.jogo.corEquipa); }
  get corFinal(): string { return this.base; }
  get corTexto(): string { return contrasteDe(this.base); }
  get corBordo(): string { return tomEscuro(this.base); }
  get link(): boolean { return !this.modoAtleta || !!(this.jogo.podeAbrir ?? this.jogo.convocado); }
  get etiquetaAtleta(): string | null {
    if (!this.modoAtleta) { return null; }
    return this.jogo.convocado ? 'Convocado' : 'Jogo da tua equipa';
  }
  get casaFora(): string { return textoCasaFora(this.jogo.casaFora); }
  get equipa(): string { return equipaJogo(this.jogo); }
  get adversario(): string { return this.jogo.nomeAdversario || 'Adversário'; }
  get simbolo(): string { return simboloClube(this.jogo.idAdversario); }
  get resultado(): string | null {
    const j = this.jogo;
    return j.estado === 'CONCLUIDO' && j.golosEquipa != null && j.golosAdversario != null ? `${j.golosEquipa}–${j.golosAdversario}` : null;
  }

  get rotulo(): string {
    const j = this.jogo;
    return [`Jogo ${this.equipa}`, `${nomeDia(deYyyymmdd(j.data))} ${j.hora || 'hora a definir'}`, this.casaFora,
      `contra ${this.adversario}`, this.balnearios ?? '', j.competicao ?? '', this.resultado ? `resultado ${this.resultado}` : '', this.etiquetaAtleta ?? ''].filter(p => p).join(', ');
  }

  semSimbolo(ev: Event): void {
    const img = ev.target as HTMLImageElement;
    if (!img.src.endsWith(SIMBOLO_CLUBE_OMISSAO)) { img.src = SIMBOLO_CLUBE_OMISSAO; }
  }
}
