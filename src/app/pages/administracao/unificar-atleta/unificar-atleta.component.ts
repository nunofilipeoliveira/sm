import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LoginServiceService } from '../../../services/login-service.service';
import { mensagemErro, normalizar } from '../convite-link';
import { FichaAtletaAdmin, UnificacaoPreview, UnificacaoResultado } from './unificacaoData';

/** yyyymmdd -> dd/mm/aaaa ('' se vazio) */
export function dataFicha(v: number | string | null | undefined): string {
  const s = String(v ?? '');
  return s.length === 8 ? `${s.substring(6)}/${s.substring(4, 6)}/${s.substring(0, 4)}` : '';
}

const ORIGEM: { [o: string]: string } = { AMBOS: 'Os dois', PRINCIPAL: 'Já estava', SECUNDARIO: 'Vem do outro' };

/**
 * Unificar duas fichas de atleta (só ADMIN): escolher o outro atleta, qual fica,
 * e na pré-visualização do servidor os dados campo a campo e a conta que fica.
 */
@Component({
  selector: 'app-unificar-atleta',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './unificar-atleta.component.html',
  styleUrls: ['../associar-staff/associar-staff.component.css', './unificar-atleta.component.css']
})
export class UnificarAtletaComponent {
  @Input() origem!: FichaAtletaAdmin;
  @Input() linhas: FichaAtletaAdmin[] = [];
  @Output() concluido = new EventEmitter<string>();
  @Output() fechar = new EventEmitter<void>();

  readonly dataFicha = dataFicha;

  pesquisa = '';
  outro: FichaAtletaAdmin | null = null;
  idFica = 0;
  preview: UnificacaoPreview | null = null;
  escolhas: { [campo: string]: string } = {};
  contaFica: 'P' | 'S' = 'P';
  confirmo = false;
  aCarregar = false;
  aGravar = false;
  erro = '';

  constructor(private loginService: LoginServiceService) { }

  textoOrigem(o: string): string { return ORIGEM[o] ?? o; }

  // Passo 1: possíveis duplicados primeiro; sem a origem nem fichas já unificadas
  get candidatos(): FichaAtletaAdmin[] {
    const termo = normalizar(this.pesquisa).trim();
    const dup = new Set(this.origem?.duplicados ?? []);
    return this.linhas
      .filter(l => l.idJogador !== this.origem.idJogador && !l.idUnificadoEm)
      .filter(l => !termo || normalizar(`${l.nome} ${l.nomeCompleto ?? ''} ${l.licenca || ''} ${l.nif || ''} ${dataFicha(l.dataNascimento)}`).includes(termo))
      .sort((a, b) => Number(dup.has(b.idJogador)) - Number(dup.has(a.idJogador)))
      .slice(0, 50);
  }

  duplicado(l: FichaAtletaAdmin): boolean {
    return (this.origem?.duplicados ?? []).includes(l.idJogador);
  }

  detalhe(l: FichaAtletaAdmin): string {
    return [l.nomeCompleto, dataFicha(l.dataNascimento), l.licenca ? `Licença ${l.licenca}` : '', l.nif ? `NIF ${l.nif}` : '',
      l.estadoFicha === '1' ? 'Ativo' : 'Inativo'].filter(Boolean).join(' · ');
  }

  // Passo 2: por omissão fica o ativo; com o mesmo estado, a origem
  escolher(l: FichaAtletaAdmin): void {
    this.outro = l;
    this.idFica = l.estadoFicha === '1' && this.origem.estadoFicha !== '1' ? l.idJogador : this.origem.idJogador;
    this.erro = '';
  }

  get fichasEscolha(): FichaAtletaAdmin[] { return this.outro ? [this.origem, this.outro] : [this.origem]; }
  get principal(): FichaAtletaAdmin { return this.idFica === this.origem.idJogador ? this.origem : this.outro!; }
  get secundario(): FichaAtletaAdmin { return this.idFica === this.origem.idJogador ? this.outro! : this.origem; }

  previsualizar(): void {
    this.erro = '';
    this.aCarregar = true;
    this.loginService.previewUnificarJogadores(this.principal.idJogador, this.secundario.idJogador).subscribe({
      next: (p: UnificacaoPreview) => {
        this.aCarregar = false;
        if (!p) { this.erro = 'Não foi possível pré-visualizar a unificação.'; return; }
        this.preview = p;
        this.escolhas = {};
        for (const c of p.campos) { this.escolhas[c.campo] = c.sugestao; }
        this.contaFica = 'P';
        this.confirmo = false;
      },
      error: (err) => { this.aCarregar = false; this.erro = mensagemErro(err, 'Não é possível unificar estes atletas.'); }
    });
  }

  trocar(): void {
    this.idFica = this.secundario.idJogador;
    this.preview = null;
    this.previsualizar();
  }

  get contagensVisiveis() {
    return (this.preview?.contagens ?? []).filter(c => c.mover || c.descartar);
  }

  get podeUnificar(): boolean {
    return !!this.preview && this.confirmo && !this.preview.bloqueios.length && !this.aGravar;
  }

  unificar(): void {
    if (!this.podeUnificar || !this.preview) { return; }
    const p = this.preview;
    this.erro = '';
    this.aGravar = true;
    this.loginService.unificarJogadores(p.principal.id, p.secundario.id,
      { campos: this.escolhas, contaFica: this.contaFica, confirmacao: true }).subscribe({
        next: (r: UnificacaoResultado) => {
          this.aGravar = false;
          if (!r) { this.erro = 'A unificação falhou e nada foi gravado.'; return; }
          this.concluido.emit(`${p.principal.nome} e ${p.secundario.nome} unificados. Fica a ficha de ${p.principal.nome} (${p.principal.id}).`
            + (r.avisoFoto ? ' ' + r.avisoFoto : ''));
        },
        error: (err) => {
          this.aGravar = false;
          // sem resposta ou 5xx: a unificação pode ter ficado gravada (p.ex. a cópia da foto demorou e o proxy cortou)
          this.erro = (!err?.status || err.status >= 500)
            ? 'Não foi possível confirmar se a unificação foi gravada. Feche e recarregue a lista antes de tentar de novo.'
            : mensagemErro(err, 'A unificação falhou e nada foi gravado.');
        }
      });
  }
}
