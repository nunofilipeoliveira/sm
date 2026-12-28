import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ToastrService } from 'ngx-toastr';
import { PasskeyService } from '../../services/passkey.service';
import { ConfirmacaoService } from '../../services/confirmacao.service';
import { PasskeyData } from './passkeyData';

/** "Os meus aparelhos": passkeys da conta da sessão (R11). Todos os perfis. O backend só lista e remove as da conta do token. */
@Component({
  selector: 'app-meus-aparelhos',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './meus-aparelhos.component.html',
  styleUrls: ['../administracao/admin-seccao.css', './meus-aparelhos.component.css']
})
export class MeusAparelhosComponent implements OnInit {
  lista: PasskeyData[] = [];
  carregado = false;
  erro = '';
  disponivel = false;
  telemovel = false;
  idLocal: number | null = null;
  aAtivar = false;
  erroAtivar = '';
  aRemover = 0;

  constructor(private passkeyService: PasskeyService, private confirmacao: ConfirmacaoService, private toastr: ToastrService) { }

  ngOnInit(): void {
    this.telemovel = this.passkeyService.ehTelemovel();
    this.passkeyService.disponivel().subscribe(v => this.disponivel = v);
    this.carregar();
  }

  carregar(): void {
    this.erro = '';
    this.passkeyService.getMinhas().subscribe({
      next: lista => this.mostrar(lista),
      error: () => {
        this.carregado = true;
        this.erro = 'Não foi possível carregar os aparelhos.';
      }
    });
  }

  private mostrar(lista: PasskeyData[]): void {
    this.lista = lista ?? [];
    this.idLocal = this.passkeyService.idLocal();
    this.carregado = true;
  }

  // Ignora o "Não voltar a perguntar" (R4); esconde-se se este aparelho já está na lista
  get podeAtivar(): boolean {
    return this.disponivel && this.carregado && !this.erro && !this.lista.some(p => p.id === this.idLocal);
  }

  ativar(): void {
    this.aAtivar = true;
    this.erroAtivar = '';
    this.passkeyService.ativar().subscribe({
      next: () => {
        this.aAtivar = false;
        this.toastr.success('Entrada com impressão digital ativada neste aparelho.');
        this.carregar();
      },
      error: err => {
        this.aAtivar = false;
        this.erroAtivar = this.passkeyService.mensagemErroAtivar(err);
      }
    });
  }

  async remover(p: PasskeyData): Promise<void> {
    const ok = await this.confirmacao.confirmar({
      titulo: `Remover ${p.nomeAparelho}?`,
      texto: 'Este aparelho deixa de poder entrar com impressão digital. A palavra-passe continua a funcionar.',
      botaoConfirmar: 'Remover aparelho',
      perigo: true
    });
    if (!ok) { return; }
    this.aRemover = p.id;
    this.passkeyService.removerMinha(p.id).subscribe({
      next: lista => {
        this.aRemover = 0;
        this.mostrar(lista);
        this.toastr.success(`${p.nomeAparelho} removido.`);
      },
      error: err => {
        this.aRemover = 0;
        this.toastr.error(err?.error?.message || 'Não foi possível remover o aparelho.');
      }
    });
  }
}
