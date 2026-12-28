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
import { PermissaoGuard } from '../../guard/permissao.guard';
import { MeusAparelhosComponent } from '../../pages/meus-aparelhos/meus-aparelhos.component';
import { VER_FICHAS, EDITAR_FICHAS, VER_PERFORMANCE, GERIR_PRESENCAS, VER_JOGOS, EDITAR_JOGOS } from '../../services/permissao.service';

export const AdminLayoutRoutes: Routes = [
  { path: 'dashboard', component: DashboardComponent, canActivate: [AuthGuard, PerfilGuard], data: { staff: true } }, // Nova rota para o dashboard
  { path: 'equipa', component: EquipaComponent, canActivate: [AuthGuard, PerfilGuard], data: { staff: true } },
  { path: 'fichaJogador/:id', component: FichaJogadorComponent, canActivate: [AuthGuard, PerfilGuard, PermissaoGuard], data: { atleta: true, staff: true, permissao: VER_FICHAS } },
  { path: 'fichaStaff/:id', component: FichaStaffComponent, canActivate: [AuthGuard, PerfilGuard, PermissaoGuard], data: { staff: true, permissao: VER_FICHAS } },
  { path: 'mpresenca', component: Marcar_presencaComponent, canActivate: [AuthGuard, PerfilGuard, PermissaoGuard], data: { staff: true, permissao: GERIR_PRESENCAS } },
  { path: 'mpresenca/:id', component: Marcar_presencaComponent, canActivate: [AuthGuard, PerfilGuard, PermissaoGuard], data: { staff: true, permissao: GERIR_PRESENCAS } },
  { path: 'presencas', component: PresencasComponent, canActivate: [AuthGuard, PerfilGuard, PermissaoGuard], data: { staff: true, permissao: GERIR_PRESENCAS } },
  { path: 'presenca/:id', component: PresencaComponent, canActivate: [AuthGuard, PerfilGuard, PermissaoGuard], data: { staff: true, permissao: GERIR_PRESENCAS } },
  { path: 'staffSeleccao/:id', component: StaffSeleccaoComponent, canActivate: [AuthGuard, PerfilGuard] },
  { path: 'historicologins', component: HistoricoLoginsComponent, canActivate: [AuthGuard, PerfilGuard], data: { perfis: ['ADMIN'] } },
  { path: 'listajogos', component: ListaJogosComponent, canActivate: [AuthGuard, PerfilGuard, PermissaoGuard], data: { staff: true, permissao: VER_JOGOS } },
  { path: 'jogo/:id', component: JogoComponent, canActivate: [AuthGuard, PerfilGuard, PermissaoGuard], data: { atleta: true, staff: true, permissao: VER_JOGOS } },
  { path: 'gestao-equipa', component: GestaoEquipaComponent, canActivate: [AuthGuard, PerfilGuard] }, // Nova rota
  { path: 'gestao-equipa/:idEquipa', component: GestaoEquipaComponent, canActivate: [AuthGuard, PerfilGuard] }, // Nova rota
  { path: 'novo-staff/:origem/:idEquipa', component: NovoStaffComponent, canActivate: [AuthGuard, PerfilGuard, PermissaoGuard], data: { permissao: EDITAR_FICHAS } },
  { path: 'novo-jogador/:origem/:idEquipa', component: NovoJogadorComponent, canActivate: [AuthGuard, PerfilGuard, PermissaoGuard], data: { permissao: EDITAR_FICHAS } },
  { path: 'staffSeleccao/:id/:nomeStaff', component: StaffSeleccaoComponent, canActivate: [AuthGuard, PerfilGuard] },
  { path: 'administracao', component: AdministracaoComponent, canActivate: [AuthGuard, PerfilGuard], data: { perfis: ['ADMIN'] } }, // Nova rota para administração
  { path: 'gestao-utilizador/:idUtilizador', component: GestaoutilizadorComponent, canActivate: [AuthGuard, PerfilGuard], data: { perfis: ['ADMIN'] } },
  { path: 'gestao-clubes', component: GestaoClubesComponent, canActivate: [AuthGuard, PerfilGuard], data: { atleta: true, staff: true } },
  // Entrada com impressão digital: as passkeys da própria conta, para todos os perfis
  { path: 'meus-aparelhos', component: MeusAparelhosComponent, canActivate: [AuthGuard, PerfilGuard], data: { atleta: true, staff: true } },
  { path: 'convocatoria/:id', component: ConvocatoriaComponent, canActivate: [AuthGuard, PerfilGuard, PermissaoGuard], data: { staff: true, permissao: EDITAR_JOGOS } },
  { path: 'estatisticas', component: EstatisticasComponent, canActivate: [AuthGuard, PerfilGuard, PermissaoGuard], data: { permissao: VER_JOGOS } },
  { path: 'performance', component: PerformanceComponent, canActivate: [AuthGuard, PerfilGuard, PermissaoGuard], data: { staff: true, permissao: VER_PERFORMANCE } },
  // Micro Ciclo: só com a funcionalidade ligada no clube; v5 (W13): também a página de entrada do ATLETA
  { path: 'microciclo', component: MicroCicloComponent, canActivate: [AuthGuard, PerfilGuard, FuncionalidadeGuard], data: { perfis: ['ADMIN', 'TREINADOR', 'UTILIZADOR'], funcionalidade: MICRO_CICLO, atleta: true, staff: true } },

];
