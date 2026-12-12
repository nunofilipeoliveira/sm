import { ToastrService } from 'ngx-toastr';
// src/app/pages/gestao-clubes/gestao-clubes.component.ts
import { Component, ElementRef, OnInit, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { ClubeData } from './clubesData';
import { ClubeService } from '../../services/clube.service';
import { ClubeComponent } from '../clube/clube.component';
import { mensagemErroGravar, normalizar } from '../administracao/convite-link';
import { LoginServiceService } from '../../services/login-service.service';

// Nome comparável: sem acentos, minúsculas, sem pontuação nem espaços ("H.C. Maia" == "hc maia")
export function chaveClube(nome: string | null | undefined): string {
  return normalizar(nome).replace(/[^a-z0-9]/g, '');
}

// 'igual' bloqueia; 'parecido' (um nome contém o outro) pede confirmação; null = sem conflito
export function compararClubes(a: string, b: string): 'igual' | 'parecido' | null {
  const ka = chaveClube(a);
  const kb = chaveClube(b);
  if (!ka || !kb) { return null; }
  if (ka === kb) { return 'igual'; }
  // shortcut: só "um contém o outro" (mín. 3 letras); não apanha erros de escrita — usar distância de edição se for preciso
  const [curta, longa] = ka.length <= kb.length ? [ka, kb] : [kb, ka];
  return curta.length >= 3 && longa.includes(curta) ? 'parecido' : null;
}

@Component({
  selector: 'app-gestao-clubes',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './gestao-clubes.component.html',
  styleUrls: ['../administracao/admin-seccao.css', './gestao-clubes.component.css']
})
export class GestaoClubesComponent implements OnInit {

  @ViewChild('campoNome') campoNome?: ElementRef<HTMLInputElement>;

  clubes: ClubeData[] = [];
  filtrados: ClubeData[] = [];
  loading: boolean = true;
  errorMessage: string | null = null;

  pesquisa = '';
  // Notificação como em Administração › Perfis e permissões (toastr); não fica no ecrã
  get sucesso(): string { return ''; }
  set sucesso(m: string) { if (m) { this.toastr.success(m); } }
  // Notificação como em Administração › Perfis e permissões (toastr); não fica no ecrã
  get erro(): string { return ''; }
  set erro(m: string) { if (m) { this.toastr.error(m); } }

  formAberto = false;
  aGravar = false;
  novo: ClubeData = this.clubeVazio();
  iguais: ClubeData[] = [];
  parecidos: ClubeData[] = [];
  confirmarParecido = false;

  /** O atleta só consulta (o backend não o deixa gravar). */
  readonly podeEditar: boolean;

  constructor(private toastr: ToastrService, private modalService: NgbModal, private clubeService: ClubeService,
    loginService: LoginServiceService) {
    this.podeEditar = !loginService.isAtleta();
  }

  ngOnInit(): void {
    this.carregarClubes();
  }

  carregarClubes(): void {
    this.loading = true;
    this.errorMessage = null;

    this.clubeService.getAllClubes().subscribe({
      next: (data: ClubeData[]) => {
        this.clubes = (data || []).slice().sort((a, b) => (a.nome || '').localeCompare(b.nome || '', 'pt'));
        this.loading = false;
        this.aplicarPesquisa();
        this.verificarDuplicados();
      },
      error: (error) => {
        this.errorMessage = 'Não foi possível carregar os clubes.';
        this.loading = false;
        console.error('Erro ao carregar clubes:', error);
      }
    });
  }

  aplicarPesquisa(): void {
    const termo = normalizar(this.pesquisa.trim());
    this.filtrados = !termo ? this.clubes : this.clubes.filter(c =>
      normalizar(`${c.nome} ${c.pav_nome} ${c.pav_endereco}`).includes(termo));
  }

  limparPesquisa(): void {
    this.pesquisa = '';
    this.aplicarPesquisa();
  }

  verDetalhesClube(clube: ClubeData): void {
    const modalRef = this.modalService.open(ClubeComponent);
    modalRef.componentInstance.clube = clube;
    modalRef.componentInstance.podeEditar = this.podeEditar;
    // Reordena e refiltra se o nome tiver mudado
    modalRef.result.finally(() => { this.clubes.sort((a, b) => (a.nome || '').localeCompare(b.nome || '', 'pt')); this.aplicarPesquisa(); }).catch(() => {});
  }

  abrirFormulario(): void {
    this.formAberto = true;
    this.sucesso = '';
    this.erro = '';
    setTimeout(() => this.campoNome?.nativeElement.focus());
  }

  fecharFormulario(): void {
    this.formAberto = false;
    this.novo = this.clubeVazio();
    this.verificarDuplicados();
  }

  verificarDuplicados(): void {
    const nome = this.novo.nome || '';
    this.iguais = this.clubes.filter(c => compararClubes(nome, c.nome) === 'igual');
    this.parecidos = this.clubes.filter(c => compararClubes(nome, c.nome) === 'parecido');
    this.confirmarParecido = false;
  }

  get podeGravar(): boolean {
    return !this.aGravar && !!this.novo.nome?.trim() && this.iguais.length === 0
      && (this.parecidos.length === 0 || this.confirmarParecido);
  }

  adicionarNovoClube(): void {
    this.verificarDuplicados();
    if (!this.podeGravar) { return; }
    const nome = this.novo.nome.trim().replace(/\s+/g, ' ');
    const clube: ClubeData = {
      id: 0,
      nome,
      pav_nome: this.novo.pav_nome.trim(),
      pav_endereco: this.novo.pav_endereco.trim(),
      pav_link: this.novo.pav_link.trim()
    };
    this.aGravar = true;
    this.erro = '';
    this.clubeService.updateClube(clube).subscribe({
      next: (ok) => {
        this.aGravar = false;
        if (ok === false) {
          this.erro = 'Não foi possível adicionar o clube.';
          return;
        }
        this.sucesso = `Clube "${nome}" adicionado. Para carregar o logotipo, abra os detalhes do clube.`;
        this.fecharFormulario();
        this.carregarClubes();
      },
      error: (err) => {
        this.aGravar = false;
        this.erro = mensagemErroGravar(err, 'Não foi possível adicionar o clube.');
        console.error('Erro ao adicionar clube:', err);
      }
    });
  }

  private clubeVazio(): ClubeData {
    return { id: 0, nome: '', pav_nome: '', pav_endereco: '', pav_link: '' };
  }
}
