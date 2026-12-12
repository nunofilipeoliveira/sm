import { ToastrService } from 'ngx-toastr';
import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { EquipaService } from '../../../services/equipa.service';
import { EpocaData } from '../EpocaData';
import { mensagemErro } from '../convite-link';
import { LoginServiceService } from '../../../services/login-service.service';

interface EscalaoData {
  id: number;
  escalaoDescritivo: string;
}

interface EquipaLista {
  id: number;
  escalao: string;
}

@Component({
  selector: 'app-admin-epoca',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './admin-epoca.component.html',
  styleUrls: ['../admin-seccao.css']
})
export class AdminEpocaComponent implements OnInit {
  epocaAtual: EpocaData | null = null;
  todasEpocas: EpocaData[] = [];
  epocaSelecionadaId: number | null = null;
  listaEquipas: EquipaLista[] = [];
  aOrdenar = false;
  escaloes: EscalaoData[] = [];

  loadingEpoca = true;
  loadingTodasEpocas = true;
  loadingEquipas = true;
  loadingAplicarEpoca = false;
  aGravarEquipa = false;
  erroEpoca = '';
  erroEquipas = '';
  erroFormulario = '';
  // Notificação como em Administração › Perfis e permissões (toastr); não fica no ecrã
  get sucesso(): string { return ''; }
  set sucesso(m: string) { if (m) { this.toastr.success(m); } }
  // Notificação como em Administração › Perfis e permissões (toastr); não fica no ecrã
  get erro(): string { return ''; }
  set erro(m: string) { if (m) { this.toastr.error(m); } }

  modoInsercaoEquipa = false;
  escalaoSelecionadaId = 0;
  textoDescritivoEscalaoSelecionado = '';

  constructor(private toastr: ToastrService, private equipaService: EquipaService, private router: Router, private loginService: LoginServiceService) { }

  // Só esconde controlos; o backend recusa (403) quem não é super-utilizador
  readonly superUtilizador = this.loginService.isSuperUtilizador();

  ngOnInit(): void {
    this.carregarEpocas();
    this.carregarListaEquipas();
  }

  carregarEpocas(): void {
    this.loadingEpoca = true;
    this.loadingTodasEpocas = true;
    this.erroEpoca = '';
    this.equipaService.getEpocaAtual().subscribe({
      next: (data: EpocaData) => {
        this.epocaAtual = data;
        this.epocaSelecionadaId = data?.id ?? null;
        this.loadingEpoca = false;
      },
      error: (err) => {
        console.error('Erro ao carregar época atual:', err);
        this.erroEpoca = 'Não foi possível carregar a época atual.';
        this.loadingEpoca = false;
      }
    });
    this.equipaService.getAllEpocas().subscribe({
      next: (data: EpocaData[]) => {
        this.todasEpocas = data ?? [];
        this.loadingTodasEpocas = false;
      },
      error: (err) => {
        console.error('Erro ao carregar todas as épocas:', err);
        this.erroEpoca = 'Não foi possível carregar as épocas disponíveis.';
        this.loadingTodasEpocas = false;
      }
    });
  }

  carregarListaEquipas(): void {
    this.loadingEquipas = true;
    this.erroEquipas = '';
    this.equipaService.getEquipasPorEpoca().subscribe({
      next: (data: EquipaLista[]) => {
        this.listaEquipas = data ?? [];
        this.loadingEquipas = false;
      },
      error: (err) => {
        console.error('Erro ao carregar lista de equipas:', err);
        this.erroEquipas = 'Não foi possível carregar a lista de equipas.';
        this.loadingEquipas = false;
      }
    });
  }

  /** Sobe (-1) ou desce (+1) uma equipa e grava logo a nova ordem; em erro volta à ordem anterior. */
  moverEquipa(indice: number, sentido: -1 | 1): void {
    const destino = indice + sentido;
    if (this.aOrdenar || destino < 0 || destino >= this.listaEquipas.length) { return; }
    const anterior = [...this.listaEquipas];
    const nova = [...this.listaEquipas];
    [nova[indice], nova[destino]] = [nova[destino], nova[indice]];
    this.listaEquipas = nova;
    this.aOrdenar = true;
    this.equipaService.ordenarEquipas(nova.map(e => e.id)).subscribe({
      next: () => { this.aOrdenar = false; },
      error: (err) => {
        console.error('Erro ao ordenar equipas:', err);
        this.aOrdenar = false;
        this.listaEquipas = anterior;
        this.toastr.error(err?.status === 409
          ? 'A lista de equipas mudou entretanto. Atualize a página e tente de novo.'
          : 'Não foi possível gravar a nova ordem.');
      }
    });
  }

  get podeAplicarEpoca(): boolean {
    return !this.loadingAplicarEpoca && this.epocaSelecionadaId !== null && this.epocaSelecionadaId !== this.epocaAtual?.id;
  }

  aplicarEpoca(): void {
    if (!this.superUtilizador) { return; }
    const epoca = this.todasEpocas.find(e => e.id === this.epocaSelecionadaId);
    if (!epoca || !this.podeAplicarEpoca) { return; }
    if (!confirm(`Aplicar a época ${epoca.epocaDescritivo}?\n\nIsto muda a época atual para todos os utilizadores do clube.`)) { return; }
    this.loadingAplicarEpoca = true;
    this.limparMensagens();
    this.equipaService.setEpocaAtual(epoca.id).subscribe({
      next: () => {
        this.loadingAplicarEpoca = false;
        this.sucesso = `Época ${epoca.epocaDescritivo} aplicada.`;
        this.carregarEpocas();
        this.carregarListaEquipas();
      },
      error: (err) => {
        console.error('Erro ao aplicar época:', err);
        this.loadingAplicarEpoca = false;
        this.erro = mensagemErro(err, `Não foi possível aplicar a época ${epoca.epocaDescritivo}.`);
      }
    });
  }

  novaEquipa(): void {
    if (!this.superUtilizador) { return; }
    this.modoInsercaoEquipa = true;
    this.erroFormulario = '';
    this.escalaoSelecionadaId = 0;
    this.textoDescritivoEscalaoSelecionado = '';
    if (this.escaloes.length > 0) { return; }
    this.equipaService.getAllEscaloes().subscribe({
      next: (data: EscalaoData[]) => { this.escaloes = data ?? []; },
      error: (err) => {
        console.error('Erro ao carregar escalões:', err);
        this.erroFormulario = 'Não foi possível carregar os escalões.';
      }
    });
  }

  onEscalaoChange(): void {
    const escalaoSelecionado = this.escaloes.find(e => e.id === this.escalaoSelecionadaId);
    this.textoDescritivoEscalaoSelecionado = escalaoSelecionado ? escalaoSelecionado.escalaoDescritivo : '';
  }

  get podeAdicionar(): boolean {
    return !this.aGravarEquipa && !!this.escalaoSelecionadaId && this.textoDescritivoEscalaoSelecionado.trim() !== '';
  }

  adicionar(): void {
    if (!this.superUtilizador) { return; }
    if (!this.podeAdicionar) { return; }
    const descritivo = this.textoDescritivoEscalaoSelecionado.trim();
    const tmpEscalao: escalao_epoca = { id_escalao_epoca: this.escalaoSelecionadaId, descritivo_escalao: descritivo };
    this.aGravarEquipa = true;
    this.erroFormulario = '';
    this.limparMensagens();
    this.equipaService.createEscalaoEpoca(tmpEscalao).subscribe({
      next: (ok) => {
        this.aGravarEquipa = false;
        if (ok === false) {
          this.erroFormulario = `Não foi possível criar a equipa ${descritivo}.`;
          return;
        }
        this.sucesso = `Equipa ${descritivo} criada.`;
        this.modoInsercaoEquipa = false;
        this.carregarListaEquipas();
      },
      error: (err) => {
        console.error('Erro ao criar escalão:', err);
        this.aGravarEquipa = false;
        this.erroFormulario = mensagemErro(err, `Não foi possível criar a equipa ${descritivo}.`);
      }
    });
  }

  apagarEquipa(equipa: EquipaLista): void {
    if (!this.superUtilizador) { return; }
    if (!confirm(`Apagar a equipa ${equipa.escalao}?`)) { return; }
    this.limparMensagens();
    const falha = `Não foi possível apagar a equipa ${equipa.escalao} (pode ter jogadores, staff, treinos ou jogos associados).`;
    const tmpEscalao: escalao_epoca = { id_escalao_epoca: equipa.id, descritivo_escalao: '' };
    this.equipaService.deleteEscalaoEpoca(tmpEscalao).subscribe({
      next: (ok) => {
        if (ok === true) {
          this.sucesso = `Equipa ${equipa.escalao} apagada.`;
          this.carregarListaEquipas();
        } else {
          this.erro = falha;
        }
      },
      error: (err) => {
        console.error('Erro ao apagar equipa:', err);
        this.erro = err?.status === 403 ? mensagemErro(err, falha) : falha;
      }
    });
  }

  gestaoEquipa(idEquipa: number): void {
    this.router.navigate(['/gestao-equipa/' + idEquipa]);
  }

  limparMensagens(): void {
    this.sucesso = '';
    this.erro = '';
  }
}
