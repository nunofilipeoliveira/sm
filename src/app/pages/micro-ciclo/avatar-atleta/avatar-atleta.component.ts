import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';

// shortcut: lembra as fotos em falta até recarregar a página (uma foto carregada entretanto só aparece depois de recarregar)
const SEM_FOTO = new Set<number>();

/**
 * Foto pequena do atleta, ao lado do nome (mesma imagem da convocatória do jogo: assets/img/jogadores/{id}_avatar.jpg).
 * Sem foto ou se falhar: o ícone indicado ou as iniciais. A imagem é decorativa (alt vazio), o nome está ao lado.
 */
@Component({
  selector: 'app-avatar-atleta',
  standalone: true,
  imports: [CommonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <img *ngIf="temFoto; else semFoto" class="aa" [src]="'assets/img/jogadores/' + idJogador + '_avatar.jpg'"
      alt="" width="28" height="28" loading="lazy" decoding="async" (error)="falhou()">
    <ng-template #semFoto>
      <span class="aa aa--sem" [class.aa--ic]="!!icone" aria-hidden="true">
        <i *ngIf="icone; else ini" class="fa-solid {{ icone }}"></i>
        <ng-template #ini>{{ iniciais }}</ng-template>
      </span>
    </ng-template>
  `,
  styles: [`
    :host { display: inline-flex; flex: 0 0 auto; }
    .aa { width: 28px; height: 28px; border-radius: 50%; object-fit: cover; background: var(--sm-surface-2); }
    .aa--sem { display: inline-flex; align-items: center; justify-content: center;
      font-size: .6875rem; font-weight: 700; line-height: 1; color: var(--sm-ink-2); }
    .aa--ic { background: transparent; color: inherit; font-size: 1rem; }
  `]
})
export class AvatarAtletaComponent {
  @Input() idJogador: number | null | undefined;
  @Input() nome = '';
  /** Ícone (classe fa-*) a mostrar quando não há foto; sem ícone, mostra as iniciais. */
  @Input() icone: string | null = null;

  get temFoto(): boolean { return this.idJogador != null && !SEM_FOTO.has(this.idJogador); }

  get iniciais(): string {
    const p = (this.nome ?? '').trim().split(/\s+/).filter(Boolean);
    return ((p[0]?.[0] ?? '') + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase();
  }

  falhou(): void { if (this.idJogador != null) { SEM_FOTO.add(this.idJogador); } }
}
