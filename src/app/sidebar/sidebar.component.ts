import { Component, OnDestroy, OnInit } from '@angular/core';
import { LoginServiceService } from '../services/login-service.service';
import { Router } from '@angular/router';
import { ClubConfigService } from '../services/club-config.service';
import { EquipaService } from '../services/equipa.service';
import { PerformanceConfigService } from '../services/performance-config.service';
import { merge, Subscription } from 'rxjs';
import { FuncionalidadeService, LOGIN_PASSKEY, MICRO_CICLO } from '../services/funcionalidade.service';
import { GERIR_PRESENCAS, PermissaoService, VER_JOGOS, VER_PERFORMANCE } from '../services/permissao.service';

export interface RouteInfo {
  path: string;
  title: string;
  icon: string;
  class: string;
}

export const ROUTES: RouteInfo[] = [
  { path: '/dashboard', title: 'Dashboard', icon: 'fa-house', class: '' },
  { path: '/equipa', title: 'Equipa', icon: 'fa-users', class: '' },
  { path: '/mpresenca', title: 'Marcar Presença', icon: 'fa-clipboard-check', class: '' },
  { path: '/presencas', title: 'Presenças', icon: 'fa-clipboard-list', class: '' },
  { path: '/listajogos', title: 'Jogos', icon: 'fa-person-skating', class: '' },
  { path: '/estatisticas', title: 'Estatísticas', icon: 'fa-chart-column', class: '' },
  { path: '/gestao-clubes', title: 'Clubes', icon: 'fa-shield', class: '' },

];

// Fora de ROUTES para não aparecer com a funcionalidade desligada; entra a seguir a Dashboard (syncMicroCicloMenu)
export const MICRO_CICLO_MENU: RouteInfo = { path: '/microciclo', title: 'Micro Ciclo', icon: 'fa-calendar-week', class: '' };




@Component({
  selector: 'sidebar-cmp',
  templateUrl: 'sidebar.component.html',
})

export class SidebarComponent implements OnInit, OnDestroy {
  public menuItems: any[] = [];
  public logoPath: string = ''; // Adicione esta propriedade
  public titleText: string = 'HC Maia'; // Nova propriedade para controlar o texto
  private perfConfigSub?: Subscription;
  private funcionalidadesSub?: Subscription;
  private permissoesSub?: Subscription;

  historicologinsMenu: RouteInfo = { path: '/historicologins', title: 'Historico_Logins', icon: 'fa-clock-rotate-left', class: '' };
  jogosMenu: RouteInfo = { path: '/listajogos', title: 'Jogos', icon: 'fa-person-skating', class: '' };
  adminMenu: RouteInfo = { path: '/administracao', title: 'Administração', icon: 'fa-gear', class: '' };
  gestaoClubesMenu: RouteInfo = { path: '/gestao-clubes', title: 'Clubes', icon: 'fa-shield', class: '' };
  performanceMenu: RouteInfo = { path: '/performance', title: 'Performance', icon: 'fa-chart-line', class: '' };
  aparelhosMenu: RouteInfo = { path: '/meus-aparelhos', title: 'Os meus aparelhos', icon: 'fa-fingerprint', class: '' };
  sairMenu: RouteInfo = { path: '/', title: 'Sair', icon: 'fa-right-from-bracket', class: 'active-pro' };




  constructor(private loginws: LoginServiceService, private router: Router, private clubConfigService: ClubConfigService,
    private equipaService: EquipaService, private perfConfigService: PerformanceConfigService,
    private funcionalidadeService: FuncionalidadeService, private permissaoService: PermissaoService) { }
  ngOnInit() {
    // O atleta só tem a própria ficha e o Sair; v5 (R135): com o Micro Ciclo ligado, também "Micro Ciclo", primeiro
    if (this.loginws.isAtleta()) {
      const clubConfigAtleta = this.clubConfigService.getCurrentClubConfig();
      this.logoPath = clubConfigAtleta.logoPath;
      this.titleText = clubConfigAtleta.name;
      const ficha: RouteInfo = { path: '/fichaJogador/' + this.loginws.getLoginData().idJogador, title: 'Ficha do Atleta', icon: 'fa-id-card', class: '' };
      this.menuItems = [ficha, this.gestaoClubesMenu, this.sairMenu];
      this.funcionalidadesSub = this.funcionalidadeService.estado$.subscribe(() => {
        const micro = this.funcionalidadeService.ativa(MICRO_CICLO) ? [MICRO_CICLO_MENU] : [];
        const aparelhos = this.funcionalidadeService.ativa(LOGIN_PASSKEY) ? [this.aparelhosMenu] : [];
        this.menuItems = [...micro, ficha, this.gestaoClubesMenu, ...aparelhos, this.sairMenu];
      });
      this.funcionalidadeService.garantir().subscribe();
      return;
    }

    // O staff (seccionista e outras funções de apoio) só tem o trabalho de campo, filtrado pelas permissões do perfil;
    // Micro Ciclo a seguir a Jogos, se ligado; Performance com a permissão e com a equipa a permitir
    if (this.loginws.isStaff()) {
      const clubConfigStaff = this.clubConfigService.getCurrentClubConfig();
      this.logoPath = clubConfigStaff.logoPath;
      this.titleText = clubConfigStaff.name;
      const montar = () => {
        const base = ROUTES.filter(item => ['/dashboard', '/equipa', '/mpresenca', '/presencas', '/listajogos'].includes(item.path) && this.permitido(item.path));
        const micro = this.funcionalidadeService.ativa(MICRO_CICLO) ? [MICRO_CICLO_MENU] : [];
        const perf = this.permissaoService.tem(VER_PERFORMANCE) && this.perfConfigService.performanceAtiva ? [this.performanceMenu] : [];
        const aparelhos = this.funcionalidadeService.ativa(LOGIN_PASSKEY) ? [this.aparelhosMenu] : [];
        this.menuItems = [...base, ...micro, ...perf, this.gestaoClubesMenu, ...aparelhos, this.sairMenu];
      };
      montar();
      this.funcionalidadesSub = merge(this.funcionalidadeService.estado$, this.permissaoService.estado$, this.perfConfigService.config$).subscribe(montar);
      this.funcionalidadeService.garantir().subscribe();
      this.permissaoService.garantir().subscribe();
      const idEquipaStaff = this.equipaService.getEquipa()?.id ?? Number(localStorage.getItem('idequipa_escalao') ?? 0);
      if (idEquipaStaff > 0) {
        this.perfConfigService.carregarConfig(idEquipaStaff);
      }
      return;
    }

    this.menuItems = ROUTES.filter(menuItem => menuItem);

    // Performance: com a permissão do perfil e com a equipa a permitir (syncPerformanceMenu)
    this.addPerformanceMenu();

    if (this.loginws.isSuperUtilizador()) {
      this.menuItems.push(this.historicologinsMenu)

    }

    if (this.loginws.getLoginData().perfil == "ADMIN") {
      this.menuItems.push(this.adminMenu)
    }

    this.menuItems.push(this.sairMenu);

    // Obtém a configuração do clube atual
    const clubConfig = this.clubConfigService.getCurrentClubConfig();
    this.logoPath = clubConfig.logoPath;
    this.titleText = clubConfig.name;

    // Sincroniza o item "Performance" com a configuração da equipa atual
    this.perfConfigSub = this.perfConfigService.config$.subscribe(() => this.syncPerformanceMenu());
    const idEquipaAtual = this.equipaService.getEquipa()?.id
      ?? Number(localStorage.getItem('idequipa_escalao') ?? 0);
    if (idEquipaAtual > 0) {
      this.perfConfigService.carregarConfig(idEquipaAtual);
    }

    // Itens "Micro Ciclo" e "Os meus aparelhos" só com a funcionalidade ligada no clube
    this.funcionalidadesSub = this.funcionalidadeService.estado$.subscribe(() => { this.syncMicroCicloMenu(); this.syncAparelhosMenu(); });
    this.funcionalidadeService.garantir().subscribe();

    // Permissões do perfil: retira os itens sem permissão quando chegam (o ADMIN tem sempre tudo)
    this.permissoesSub = this.permissaoService.estado$.subscribe(estado => {
      if (estado === null) { return; }
      this.menuItems = this.menuItems.filter(item => this.permitido(item.path));
      this.syncPerformanceMenu();
    });
    this.permissaoService.garantir().subscribe();
  }

  ngOnDestroy(): void {
    this.perfConfigSub?.unsubscribe();
    this.funcionalidadesSub?.unsubscribe();
    this.permissoesSub?.unsubscribe();
  }

  /** Item do menu permitido pelas permissões do perfil (presenças e jogos). */
  private permitido(path: string): boolean {
    switch (path) {
      case '/mpresenca':
      case '/presencas':
        return this.permissaoService.tem(GERIR_PRESENCAS);
      case '/listajogos':
      case '/estatisticas':
        return this.permissaoService.tem(VER_JOGOS);
      default:
        return true;
    }
  }

  /** Insere "Micro Ciclo" logo a seguir a "Dashboard" com a funcionalidade ligada; retira-o se desligada. */
  private syncMicroCicloMenu(): void {
    const idx = this.menuItems.findIndex(item => item.path === MICRO_CICLO_MENU.path);
    if (this.funcionalidadeService.ativa(MICRO_CICLO)) {
      if (idx === -1) {
        const iDashboard = this.menuItems.findIndex(item => item.path === '/dashboard');
        this.menuItems.splice(iDashboard + 1, 0, MICRO_CICLO_MENU);
      }
    } else if (idx !== -1) {
      this.menuItems.splice(idx, 1);
    }
  }

  /** Insere "Os meus aparelhos" antes de "Sair" com LOGIN_PASSKEY ligada; retira-o se desligada. */
  private syncAparelhosMenu(): void {
    const idx = this.menuItems.findIndex(item => item.path === this.aparelhosMenu.path);
    if (this.funcionalidadeService.ativa(LOGIN_PASSKEY)) {
      if (idx === -1) {
        const iSair = this.menuItems.indexOf(this.sairMenu);
        this.menuItems.splice(iSair === -1 ? this.menuItems.length : iSair, 0, this.aparelhosMenu);
      }
    } else if (idx !== -1) {
      this.menuItems.splice(idx, 1);
    }
  }

  /** Adiciona o item do menu Performance (apenas com a permissão VER_PERFORMANCE). */
  private addPerformanceMenu(): void {
    if (!this.permissaoService.tem(VER_PERFORMANCE)) { return; }
    if (!this.menuItems.some(item => item.title === this.performanceMenu.title)) {
      this.menuItems.push(this.performanceMenu);
    }
  }

  /**
   * Mantém o item "Performance" alinhado com a configuração da equipa:
   * quando a funcionalidade de performance está desativada, o item é removido
   * (é como se não existisse).
   */
  private syncPerformanceMenu(): void {
    const perfAtiva = this.perfConfigService.performanceAtiva;
    const idx = this.menuItems.findIndex(item => item.title === this.performanceMenu.title);
    if (perfAtiva) {
      this.addPerformanceMenu();
    } else if (idx !== -1) {
      this.menuItems.splice(idx, 1);
    }
  }

  ngDoCheck() {

    if (this.loginws.isAtleta() || this.loginws.isStaff()) {
      return; // o menu do atleta e o do staff são fixos (ngOnInit)
    }

    // Verifica se o utilizador é super-utilizador
    if (this.loginws.isSuperUtilizador()) {
      // Cria um array com os títulos dos menus que o super-utilizador deve ter
      const requiredMenus = [this.historicologinsMenu.title];

      // Cria um array com os títulos dos menus atualmente disponíveis
      const currentMenuTitles = this.menuItems.map(item => item.title);

      // Verifica se todos os menus requeridos estão presentes
      const allMenusPresent = requiredMenus.every(menu => currentMenuTitles.includes(menu));

      // Se algum menu estiver faltando, adiciona-o
      if (!allMenusPresent) {
        this.menuItems = [...this.menuItems, this.historicologinsMenu];
      }

      if (this.menuItems[this.menuItems.length - 1]?.title !== 'Sair') {
        this.menuItems = this.menuItems.filter(item => item.title !== 'Sair');
        this.menuItems.push(this.sairMenu);
      }
    }




    if (this.loginws.getLoginData().perfil == "ADMIN") {
      // Cria um array com os títulos dos menus que o ADMIN deve ter
      const requiredMenus = [this.adminMenu.title];

      // Cria um array com os títulos dos menus atualmente disponíveis
      const currentMenuTitles = this.menuItems.map(item => item.title);

      // Verifica se todos os menus requeridos estão presentes
      const allMenusPresent = requiredMenus.every(menu => currentMenuTitles.includes(menu));

      // Se algum menu estiver faltando, adiciona-o
      if (!allMenusPresent) {
        this.menuItems.push(this.adminMenu);
      }

      if (this.menuItems[this.menuItems.length - 1]?.title !== 'Sair') {
        this.menuItems = this.menuItems.filter(item => item.title !== 'Sair');
        this.menuItems.push(this.sairMenu);
      }
    }



  }

  logout() {
    console.log('SidebarComponent | logout | clearing all session data');
    this.loginws.clear();
  }



}
