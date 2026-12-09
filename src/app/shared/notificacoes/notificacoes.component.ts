import { Component, ElementRef, HostListener, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { NavigationEnd, Router } from '@angular/router';
import { Subscription, filter, timer } from 'rxjs';
import { NotificacaoService } from '../../services/notificacao.service';
import { LoginServiceService } from '../../services/login-service.service';
import { NotificacaoData } from '../../pages/micro-ciclo/microCicloData';
import { formataTimestamp } from '../../pages/micro-ciclo/micro-ciclo-datas';

const INTERVALO_MS = 120000;     // D21: a cada 120 s com o separador visível
const MINIMO_NAVEGAR_MS = 30000; // no fim de cada navegação, no máximo 1 vez a cada 30 s

// Sino das notificações (R47–R49): contador, painel com a lista, polling por HTTP.
const ICONES: Record<string, string> = {
  MICRO_CICLO_PUBLICADO: 'fa-bullhorn', MICRO_CICLO_CANCELADO: 'fa-ban', PRONTO_A_PUBLICAR: 'fa-circle-check',
  TREINO_MUDOU: 'fa-rotate-right', TREINO_NOVO_ATLETA: 'fa-calendar-plus', TREINO_CANCELADO: 'fa-ban',
  CONFIRMACAO_CADUCOU: 'fa-rotate-right', FISICO_ENTROU: 'fa-dumbbell', FISICO_SAIU: 'fa-dumbbell',
  CONVOCATORIA_ENTROU: 'fa-user-plus', CONVOCATORIA_SAIU: 'fa-user-minus', TREINOS_PENDENTES: 'fa-hourglass-half', CONVOCATORIA_JOGO: 'fa-person-skating',
  // Indisponibilidades (Z13): o texto vem do servidor, sem o motivo
  INDISPONIBILIDADE_INDICADA: 'fa-user-clock', INDISPONIBILIDADE_ALTERADA: 'fa-user-clock', INDISPONIBILIDADE_CANCELADA: 'fa-user-check'
};

@Component({
  selector: 'app-notificacoes',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './notificacoes.component.html',
  styleUrls: ['./notificacoes.component.scss']
})
export class NotificacoesComponent implements OnInit, OnDestroy {
  naoLidas = 0;
  aberto = false;
  lista: NotificacaoData[] = [];
  loading = false;
  erro = '';

  readonly formataTimestamp = formataTimestamp;

  private subs = new Subscription();
  private ultimaContagem = 0;
  private parado = false;

  readonly isAtleta: boolean;

  constructor(private notificacaoService: NotificacaoService, private router: Router, private el: ElementRef<HTMLElement>,
    loginService: LoginServiceService) {
    this.isAtleta = loginService.isAtleta();
  }

  ngOnInit(): void {
    this.subs.add(this.notificacaoService.naoLidas$.subscribe(n => this.naoLidas = n));
    this.contar();
    this.subs.add(timer(INTERVALO_MS, INTERVALO_MS)
      .pipe(filter(() => document.visibilityState === 'visible'))
      .subscribe(() => this.contar()));
    this.subs.add(this.router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe(() => {
      this.aberto = false;
      if (Date.now() - this.ultimaContagem >= MINIMO_NAVEGAR_MS) { this.contar(); }
    }));
  }

  ngOnDestroy(): void { this.subs.unsubscribe(); }

  private contar(): void {
    if (this.parado) { return; }
    this.ultimaContagem = Date.now();
    this.notificacaoService.atualizarContagem().subscribe({
      error: (err) => {
        // 401/403 (sessão terminada, token antigo ou funcionalidade desligada): para o polling
        if (err?.status === 401 || err?.status === 403) { this.parado = true; this.subs.unsubscribe(); }
      }
    });
  }

  get contador(): string { return this.naoLidas > 9 ? '9+' : String(this.naoLidas); }
  get rotulo(): string { return `Notificações, ${this.naoLidas} por ler`; }

  alternar(): void {
    this.aberto = !this.aberto;
    if (this.aberto) { this.carregar(); }
  }

  fechar(): void { this.aberto = false; }

  carregar(): void {
    this.loading = true;
    this.erro = '';
    this.notificacaoService.getNotificacoes().subscribe({
      next: (l) => { this.lista = l ?? []; this.loading = false; },
      error: (err) => {
        console.error('Notificacoes | carregar | erro', err);
        this.loading = false;
        this.erro = 'Não foi possível carregar as notificações.';
      }
    });
  }

  marcarLida(n: NotificacaoData): void {
    if (n.lida) { return; }
    this.notificacaoService.marcarNotificacaoLida(n.id).subscribe({
      next: () => { n.lida = true; this.notificacaoService.menosUma(); },
      error: (err) => console.error('Notificacoes | marcarLida | erro', err)
    });
  }

  marcarTodas(): void {
    this.notificacaoService.marcarNotificacoesLidas().subscribe({
      next: () => this.lista.forEach(n => n.lida = true),
      error: (err) => { console.error('Notificacoes | marcarTodas | erro', err); this.erro = 'Não foi possível marcar como lidas.'; }
    });
  }

  /** Abrir: marca como lida e vai para o detalhe do treino (R48). */
  abrir(n: NotificacaoData): void {
    this.marcarLida(n);
    this.aberto = false;
    if (this.isAtleta) {
      // v9: a publicação abre a vista "Semana"; as outras vão para "Os meus treinos" nessa semana (R153)
      const vista = n.tipo === 'MICRO_CICLO_PUBLICADO' || n.tipo === 'MICRO_CICLO_CANCELADO' ? 'semana' : 'meus';
      this.router.navigate(['/microciclo'], { queryParams: { vista, dia: n.semanaTreino } });
    } else if (n.tipo === 'PRONTO_A_PUBLICAR') {
      // v9 (R248): o ADMIN abre a semana para a publicar
      this.router.navigate(['/microciclo'], { queryParams: { semana: n.semanaTreino, treino: null } });
    } else if (n.tipo.startsWith('INDISPONIBILIDADE_') && !n.idTreino) {
      // Indisponibilidades (V3): sem treino afetado, abre "Os meus atletas" na semana atual
      this.router.navigate(['/microciclo'], { queryParams: { vista: 'atletas', semana: null, treino: null } });
    } else if (n.idTreino) {
      this.router.navigate(['/microciclo'], { queryParams: { semana: n.semanaTreino, treino: n.idTreino } });
    }
  }

  get temPorLer(): boolean { return this.lista.some(n => !n.lida); }

  /** v9: um ícone por tipo (o texto da notificação diz o resto); os tipos desconhecidos ficam com o sino. */
  icone(n: NotificacaoData): string { return ICONES[n.tipo] ?? 'fa-bell'; }

  @HostListener('document:keydown.escape')
  onEscape(): void { this.aberto = false; }

  @HostListener('document:click', ['$event'])
  onDocumentClick(ev: MouseEvent): void {
    if (this.aberto && !this.el.nativeElement.contains(ev.target as Node)) { this.aberto = false; }
  }
}
