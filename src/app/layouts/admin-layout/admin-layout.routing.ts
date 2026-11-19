import { FichaJogadorComponent } from './../../pages/fichaJogador/fichaJogador.component';
import { Routes } from '@angular/router';
import { EquipaComponent } from '../../pages/equipa/equipa.component';
import { Marcar_presencaComponent } from '../../pages/marcar_presenca/marcar_presenca.component';
import { PresencasComponent } from '../../pages/presencas/presencas.component';
import { PresencaComponent } from '../../pages/presenca/presenca.component';
import { FichaStaffComponent } from '../../pages/ficha-staff/ficha-staff.component';
import { HistoricoLoginsComponent } from '../../pages/historico-logins/historico-logins.component';
import { ListaJogosComponent } from '../../pages/lista-jogos/lista-jogos.component';
import { JogoComponent } from '../../pages/jogo/jogo.component';
import { AuthGuard } from '../../guard/auth.guard'; // Certifique-se que o caminho está correto
import { GestaoEquipaComponent } from '../../pages/gestao-equipa/gestao-equipa.component'; // Adicione esta linha
import { StaffSeleccaoComponent } from '../../pages/staff-seleccao/staff-seleccao.component';
import { NovoStaffComponent } from '../../pages/novo-staff/novo-staff.component';
import { NovoJogadorComponent } from '../../pages/novo-jogador/novo-jogador.component';
import { AdministracaoComponent } from '../../pages/administracao/administracao.component';
import { GestaoutilizadorComponent } from '../../pages/gestaoutilizador/gestaoutilizador.component';
import { DashboardComponent } from '../../pages/dashboard/dashboard.component';
import { GestaoClubesComponent } from '../../pages/gestao-clubes/gestao-clubes.component';
import { ConvocatoriaComponent } from '../../pages/convocatoria/convocatoria.component';
import { EstatisticasComponent } from '../../pages/estatisticas/estatisticas.component';
import { PerformanceComponent } from '../../pages/performance/performance.component';
import { PerfilGuard } from '../../guard/perfil.guard';
import { FuncionalidadeGuard } from '../../guard/funcionalidade.guard';
import { MicroCicloComponent } from '../../pages/micro-ciclo/micro-ciclo.component';
import { MICRO_CICLO } from '../../services/funcionalidade.service';

export const AdminLayoutRoutes: Routes = [
  { path: 'dashboard', component: DashboardComponent, canActivate: [AuthGuard, PerfilGuard] }, // Nova rota para o dashboard
  { path: 'equipa', component: EquipaComponent, canActivate: [AuthGuard, PerfilGuard] },
  { path: 'fichaJogador/:id', component: FichaJogadorComponent, canActivate: [AuthGuard, PerfilGuard], data: { atleta: true } },
  { path: 'fichaStaff/:id', component: FichaStaffComponent, canActivate: [AuthGuard, PerfilGuard] },
  { path: 'mpresenca', component: Marcar_presencaComponent, canActivate: [AuthGuard, PerfilGuard] },
  { path: 'mpresenca/:id', component: Marcar_presencaComponent, canActivate: [AuthGuard, PerfilGuard] },
  { path: 'presencas', component: PresencasComponent, canActivate: [AuthGuard, PerfilGuard] },
  { path: 'presenca/:id', component: PresencaComponent, canActivate: [AuthGuard, PerfilGuard] },
  { path: 'staffSeleccao/:id', component: StaffSeleccaoComponent, canActivate: [AuthGuard, PerfilGuard] },
  { path: 'historicologins', component: HistoricoLoginsComponent, canActivate: [AuthGuard, PerfilGuard], data: { perfis: ['ADMIN'] } },
  { path: 'listajogos', component: ListaJogosComponent, canActivate: [AuthGuard, PerfilGuard] },
  { path: 'jogo/:id', component: JogoComponent, canActivate: [AuthGuard, PerfilGuard], data: { atleta: true } },
  { path: 'gestao-equipa', component: GestaoEquipaComponent, canActivate: [AuthGuard, PerfilGuard] }, // Nova rota
  { path: 'gestao-equipa/:idEquipa', component: GestaoEquipaComponent, canActivate: [AuthGuard, PerfilGuard] }, // Nova rota
  { path: 'novo-staff/:origem/:idEquipa', component: NovoStaffComponent, canActivate: [AuthGuard, PerfilGuard] },
  { path: 'novo-jogador/:origem/:idEquipa', component: NovoJogadorComponent, canActivate: [AuthGuard, PerfilGuard] },
  { path: 'staffSeleccao/:id/:nomeStaff', component: StaffSeleccaoComponent, canActivate: [AuthGuard, PerfilGuard] },
  { path: 'administracao', component: AdministracaoComponent, canActivate: [AuthGuard, PerfilGuard], data: { perfis: ['ADMIN'] } }, // Nova rota para administração
  { path: 'gestao-utilizador/:idUtilizador', component: GestaoutilizadorComponent, canActivate: [AuthGuard, PerfilGuard], data: { perfis: ['ADMIN'] } },
  { path: 'gestao-clubes', component: GestaoClubesComponent, canActivate: [AuthGuard, PerfilGuard] },
  { path: 'convocatoria/:id', component: ConvocatoriaComponent, canActivate: [AuthGuard, PerfilGuard] },
  { path: 'estatisticas', component: EstatisticasComponent, canActivate: [AuthGuard, PerfilGuard] },
  { path: 'performance', component: PerformanceComponent, canActivate: [AuthGuard, PerfilGuard], data: { perfis: ['ADMIN', 'TREINADOR'] } },
  // Micro Ciclo: só com a funcionalidade ligada no clube; v5 (W13): também a página de entrada do ATLETA
  { path: 'microciclo', component: MicroCicloComponent, canActivate: [AuthGuard, PerfilGuard, FuncionalidadeGuard], data: { perfis: ['ADMIN', 'TREINADOR', 'UTILIZADOR'], funcionalidade: MICRO_CICLO, atleta: true } },

];
