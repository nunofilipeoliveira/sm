import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { FuncionalidadeService, MICRO_CICLO } from '../../../services/funcionalidade.service';
import { LoginServiceService } from '../../../services/login-service.service';
import { MicroCicloService } from '../../../services/micro-ciclo.service';

const CHAVE = 'mc_lembrete_fechado';

// Lembrete de treinos por aprovar (v5, R144, R145; W12), no topo do dashboard, que é a entrada do staff.
// Só TREINADOR e ADMIN, com o Micro Ciclo ligado. "Fechar" guarda os ids na sessão; volta se surgir um pendente novo.
@Component({
  selector: 'app-lembrete-pendentes',
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <div *ngIf="total > 0" class="alert alert-warning alert-dismissible lp" role="status">
      <i class="fa-solid fa-hourglass-half me-2" aria-hidden="true"></i>
      <span>Tem <strong>{{ total }}</strong> {{ total === 1 ? 'treino à espera da sua aprovação' : 'treinos à espera da sua aprovação' }}.</span>
      <a class="btn btn-sm btn-primary ms-2" [routerLink]="['/microciclo']"
        [queryParams]="{ vista: 'grelha', equipa: 'minhas', estado: 'PENDENTE', semana: semana }">Rever e aprovar</a>
      <button type="button" class="btn-close" aria-label="Fechar o lembrete" (click)="fechar()"></button>
    </div>`,
  styles: [`.lp { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; } .lp .btn { margin: 0; }`]
})
export class LembretePendentesComponent implements OnInit {
  total = 0;
  semana: number | null = null;
  private ids: number[] = [];

  constructor(private funcionalidadeService: FuncionalidadeService, private loginService: LoginServiceService,
    private microCicloService: MicroCicloService) { }

  ngOnInit(): void {
    const perfil = (this.loginService.getLoginData()?.perfil || '').toUpperCase();
    if (perfil !== 'ADMIN' && perfil !== 'TREINADOR') { return; }
    this.funcionalidadeService.garantir().subscribe(() => {
      if (!this.funcionalidadeService.ativa(MICRO_CICLO)) { return; }
      this.microCicloService.getPendentesMeus().subscribe({
        next: (r) => {
          this.ids = r?.ids ?? [];
          const fechados = new Set<number>(JSON.parse(sessionStorage.getItem(CHAVE) ?? '[]'));
          // Mostra-se se houver algum pendente que não estava na lista fechada
          this.total = this.ids.some(id => !fechados.has(id)) ? (r?.total ?? this.ids.length) : 0;
          this.semana = r?.semana ?? null;
        },
        error: (err) => console.error('LembretePendentes | erro', err) // o lembrete é só ajuda: sem ele, o dashboard segue
      });
    });
  }

  fechar(): void {
    sessionStorage.setItem(CHAVE, JSON.stringify(this.ids));
    this.total = 0;
  }
}
