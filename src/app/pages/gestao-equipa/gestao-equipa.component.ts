import { ToastrService } from 'ngx-toastr';
import { Component, OnInit, OnDestroy } from '@angular/core';
import { EquipaService } from '../../services/equipa.service';
import { ActivatedRoute, Router } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { JogadorSeleccaoComponent } from '../jogador-seleccao/jogador-seleccao.component';
import { EquipaData } from '../equipa/equipaData';
import { PerformanceConfigData, PerformanceService } from '../../services/performance.service';
import { PerformanceConfigService } from '../../services/performance-config.service';
import { PermissaoService, VER_FICHAS, VER_PERFORMANCE } from '../../services/permissao.service';
import { Subscription } from 'rxjs';
import { NomeGrPipe } from '../../shared/nome-gr';

@Component({
  selector: 'gestao-equipa-cmp',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, NomeGrPipe],
  templateUrl: './gestao-equipa.component.html',
  styleUrls: ['./gestao-equipa.component.css']
})
export class GestaoEquipaComponent implements OnInit {
  equipa: EquipaData = {
    id: 0,
    epoca: '',
    escalao: '',
    password: '',
    jogadores: [],
    staff: []
  };
  loading = true;
  mostrarModalJogadores = false;
  jogadoresDisponiveis: any[] = [];
  idEquipa = 0;
  private routeSub!: Subscription;

  // Configuração de performance da equipa (registo e visualização)
  performanceConfig: PerformanceConfigData = { id_equipa: 0, permitir_registo: true, permitir_visualizacao: true };
  loadingPerformanceConfig = false;
  aGravarPerformanceConfig = false;
  sbmPerformanceSuccess = false;
  sbmPerformanceError = false;

  constructor(private toastr: ToastrService, 
    private equipaService: EquipaService,
    private router: Router,
    private route: ActivatedRoute,
    private modalService: NgbModal,
    private performanceService: PerformanceService,
    private perfConfigService: PerformanceConfigService,
    private permissaoService: PermissaoService
  ) { }

  /** Abrir fichas só com "Ver fichas"; configurar a performance da equipa só com "Ver performance" (Q7). */
  get podeVerFichas(): boolean { return this.permissaoService.tem(VER_FICHAS); }
  get podeConfigurarPerformance(): boolean { return this.permissaoService.tem(VER_PERFORMANCE); }

  /** A funcionalidade de performance considera-se ativa quando registo E visualização estão permitidos. */
  get performanceAtiva(): boolean {
    return this.performanceConfig.permitir_registo && this.performanceConfig.permitir_visualizacao;
  }

  set performanceAtiva(ativa: boolean) {
    this.performanceConfig.permitir_registo = ativa;
    this.performanceConfig.permitir_visualizacao = ativa;
  }

  /** Altera o estado (liga/desliga) da funcionalidade de performance da equipa. */
  togglePerformance(): void {
    this.performanceAtiva = !this.performanceAtiva;
    this.gravarPerformanceConfig();
    // Propaga o novo estado aos restantes componentes (sidebar, presenças, etc.)
    this.perfConfigService.setConfig({ ...this.performanceConfig });
  }

  ngOnInit() {

    this.loading = true;
    const routeParams = this.route.snapshot.paramMap;
    this.idEquipa = Number(routeParams.get('idEquipa'));
    console.log('GestaoEquipaComponent | ID da equipa:', this.idEquipa);

    // Inicializar equipa com valores padrão se necessário
    if (!this.equipa) {
      this.equipa = {
        id: 0,
        epoca: '',
        escalao: '',
        password: '',
        jogadores: [],
        staff: []
      };
    }

    this.carregarEquipa(this.idEquipa);

    // Carregar a configuração de performance da equipa
    const idEquipaConfig = this.idEquipa > 0 ? this.idEquipa : (this.equipaService.getEquipa()?.id ?? 0);
    if (idEquipaConfig > 0) {
      this.carregarPerformanceConfig(idEquipaConfig);
    }

    // Subscrever a mudanças de parâmetros de rota para recarregar a equipa
    // quando se regressa de staff-seleccao ou jogador-seleccao
    this.routeSub = this.route.params.subscribe(params => {
      const newIdEquipa = Number(params['idEquipa']);
      if (newIdEquipa > 0 && newIdEquipa !== this.idEquipa) {
        this.idEquipa = newIdEquipa;
        this.carregarEquipa(this.idEquipa);
        this.carregarPerformanceConfig(newIdEquipa);
      }
    });

    console.log('GestaoEquipaComponent | ID da equipa _final:', this.equipa);
  }

  ngOnDestroy() {
    if (this.routeSub) {
      this.routeSub.unsubscribe();
    }
  }

  carregarEquipa(idEquipa: number) {
    if (idEquipa > 0) {
      this.equipaService.getEquipabyIDLight(idEquipa.toString()).subscribe({
        next: (data: EquipaData) => {
          console.log('GestaoEquipaComponent | Dados recebidos:', data);
          // Garantir que jogadores e staff nunca sejam null para evitar erros no *ngFor
          if (data) {
            if (!data.jogadores) {
              data.jogadores = [];
            }
            if (!data.staff) {
              data.staff = [];
            }
            this.equipa = data;
          }
          console.log('GestaoEquipaComponent | Equipa (ID > 0):', this.equipa);
          this.loading = false;
        },
        error: (error) => {
          console.error('GestaoEquipaComponent | Erro ao carregar equipa:', error);
          this.toastr.error('Erro ao carregar dados da equipa. Por favor, tente novamente.');
          this.loading = false;
        }
      });
    } else {
      this.equipa = this.equipaService.getEquipa();
      // Garantir que jogadores e staff nunca sejam null
      if (this.equipa) {
        if (!this.equipa.jogadores) {
          this.equipa.jogadores = [];
        }
        if (!this.equipa.staff) {
          this.equipa.staff = [];
        }
      }
      console.log('GestaoEquipaComponent | Equipa (ID <= 0):', this.equipa);
      this.loading = false;
    }
    console.log('GestaoEquipaComponent | Equipa:', this.equipa);
  }

  // Método para recarregar a equipa após mudanças
  recarregarEquipa() {
    if (this.idEquipa > 0) {
      this.equipaService.getEquipabyIDLight(this.idEquipa.toString()).subscribe({
        next: (data: EquipaData) => {
          console.log('GestaoEquipaComponent | Equipa recarregada:', data);
          if (data) {
            if (!data.jogadores) {
              data.jogadores = [];
            }
            if (!data.staff) {
              data.staff = [];
            }
            this.equipa = data;
          }
          console.log('GestaoEquipaComponent | Equipa recarregada:', this.equipa);
        },
        error: (error) => {
          console.error('GestaoEquipaComponent | Erro ao recarregar equipa:', error);
          this.toastr.error('Erro ao atualizar dados da equipa. Por favor, recarregue a página.');
        }
      });
    }
  }

  abrirModalJogadores() {
    console.log('GestaoEquipaComponent | Abrindo modal jogadores');
    const modalRef = this.modalService.open(JogadorSeleccaoComponent, { size: 'lg' });
    modalRef.componentInstance.idEscalao = this.idEquipa * -1;
    modalRef.componentInstance.origem_gestao_equipa = true;
    console.log('GestaoEquipaComponent | Definindo origem_gestao_equipa = true no modal');

    modalRef.result.then(
      (result) => {
        console.log('GestaoEquipaComponent | Modal fechado com resultado:', result);
        if (result && result.action === 'add_multiple' && result.data) {
          console.log('GestaoEquipaComponent | Recebido add_multiple com dados:', result.data);
          // Adicionar múltiplos jogadores à equipa no backend
          let adicionados = 0;
          const total = result.data.length;
          console.log('GestaoEquipaComponent | Total de jogadores a adicionar:', total);

          let erros = 0;
          // Cada jogador conta uma vez (adicionado, erro ou já existente); recarrega quando todos terminarem
          let processados = 0;
          const marcaProcessado = () => {
            processados++;
            if (processados === total) {
              console.log('GestaoEquipaComponent | Todos os jogadores processados, recarregando equipa. Adicionados:', adicionados, 'Erros:', erros);
              this.recarregarEquipa();
            }
          };
          
          for (const jogador of result.data) {
            console.log('GestaoEquipaComponent | Processando jogador:', jogador);
            // Verificar se o jogador já não está na equipa
            const jaExiste = this.equipa && this.equipa.jogadores ? this.equipa.jogadores.some(j => j.id === jogador.id) : false;
            console.log('GestaoEquipaComponent | Jogador já existe na equipa?', jaExiste);

            if (!jaExiste) {
              // Adicionar ao backend
              console.log('GestaoEquipaComponent | Chamando addJogadorEquipa para jogador:', jogador.id, jogador.nome);
              this.equipaService.addJogadorEquipa(jogador, this.idEquipa).subscribe({
                next: (response) => {
                  console.log('GestaoEquipaComponent | Resposta do backend para adicionar jogador:', response);
                  // Adicionar à lista local após sucesso no backend
                  if (this.equipa && this.equipa.jogadores) {
                    this.equipa.jogadores.push(jogador);
                  }
                  adicionados++;
                  console.log('GestaoEquipaComponent | Jogador adicionado com sucesso:', jogador.nome, 'Total adicionados:', adicionados);
                  marcaProcessado();
                },
                error: (error) => {
                  console.error('GestaoEquipaComponent | Erro ao adicionar jogador:', error);
                  this.toastr.error('Erro ao adicionar jogador: ' + jogador.nome);
                  erros++;
                  marcaProcessado();
                }
              });
            } else {
              console.log('GestaoEquipaComponent | Jogador já existe, pulando.');
              marcaProcessado();
            }
          }
        } else if (result && result.action === 'novo') {
          // Lidar com novo jogador - pode navegar para a página de criação
          this.router.navigate(['/novo-jogador/jogadorSeleccao/-' + this.idEquipa]);
        } else {
          console.log('GestaoEquipaComponent | Ação não reconhecida ou sem dados:', result);
        }
      },
      (reason) => {
        console.log('GestaoEquipaComponent | Modal dispensado com razão:', reason);
      }
    );
  }

  abrirModalStaff() {

    this.router.navigate(['/staffSeleccao/' + this.idEquipa * -1]);
  }

  fecharModalJogadores() {
    this.mostrarModalJogadores = false;
  }

  verFichaJogador(id: number) {
    this.router.navigate(['/fichaJogador/' + id]);
  }
  verFichaStaff(id: number) {
    this.router.navigate(['/fichaStaff/' + id]);
  }

  // Método mantido para compatibilidade, mas não usado com modal
  seleccionarJogador(jogador: any) {
    if (!jogador?.id) {
      console.error('Jogador sem ID válido:', jogador);
      return;
    }

    this.equipa.jogadores.push(jogador);
    this.fecharModalJogadores();
  }

  apagarJogador(id: number) {
    if (confirm('Tem a certeza que deseja remover este jogador?')) {
      const jogador = this.equipa.jogadores.find((j: any) => j.id === id);
      if (!jogador) {
        this.toastr.warning('Jogador não encontrado na equipa.');
        return;
      }
      this.equipaService.removeJogadorEquipa(jogador, this.idEquipa).subscribe({
        next: () => {
          this.equipa.jogadores = this.equipa.jogadores.filter((j: any) => j.id !== id);

        },
        error: (error) => {
          console.error('Erro ao remover:', error);
          this.toastr.error('Ocorreu um erro ao remover o jogador');
        }
      });
    }
  }

  apagarStaff(id: number) {
    if (confirm('Tem a certeza que deseja remover este elemento staff?')) {
      const staff = this.equipa.staff.find((j: any) => j.id === id);
      if (!staff) {
        this.toastr.warning('Staff não encontrado na equipa.');
        return;
      }
      this.equipaService.removeStaffEquipa(staff, this.idEquipa).subscribe({
        next: () => {
          this.equipa.staff = this.equipa.staff.filter((j: any) => j.id !== id);
        },
        error: (error) => {
          console.error('Erro ao remover:', error);
          this.toastr.error('Ocorreu um erro ao remover o staff');
        }
      });
    }
  }

  // ==================== CONFIGURAÇÃO DE PERFORMANCE ====================

  /** Carrega a configuração de performance da equipa (por omissão: tudo permitido). */
  carregarPerformanceConfig(idEquipa: number) {
    this.loadingPerformanceConfig = true;
    this.performanceService.getPerformanceConfig(idEquipa).subscribe({
      next: (config) => {
        this.performanceConfig = {
          id_equipa: idEquipa,
          permitir_registo: config?.permitir_registo ?? true,
          permitir_visualizacao: config?.permitir_visualizacao ?? true
        };
        this.perfConfigService.setConfig({ ...this.performanceConfig });
        this.loadingPerformanceConfig = false;
      },
      error: (error) => {
        console.error('GestaoEquipaComponent | carregarPerformanceConfig | erro', error);
        this.performanceConfig = { id_equipa: idEquipa, permitir_registo: true, permitir_visualizacao: true };
        this.loadingPerformanceConfig = false;
      }
    });
  }

  /** Grava a configuração de performance da equipa no backend. */
  gravarPerformanceConfig() {
    if (!this.performanceConfig.id_equipa) {
      return;
    }
    this.aGravarPerformanceConfig = true;
    this.sbmPerformanceSuccess = false;
    this.sbmPerformanceError = false;

    this.performanceService.gravarPerformanceConfig(this.performanceConfig).subscribe({
      next: () => {
        this.aGravarPerformanceConfig = false;
        this.toastr.success('Configuração gravada.');
        this.perfConfigService.setConfig({ ...this.performanceConfig });
        setTimeout(() => { this.sbmPerformanceSuccess = false; }, 4000);
      },
      error: (error) => {
        console.error('GestaoEquipaComponent | gravarPerformanceConfig | erro', error);
        this.aGravarPerformanceConfig = false;
        this.toastr.error('Não foi possível gravar a configuração.');
        setTimeout(() => { this.sbmPerformanceError = false; }, 5000);
      }
    });
  }
}
