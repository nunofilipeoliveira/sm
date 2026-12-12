// Interfaces da importação: iguais aos DTOs PedidoImportacaoData e ResultadoImportacaoData (desenho §4).
import { TipoImportacao } from './importacao-campos';

export type AcaoImportacao = 'CRIAR' | 'ATUALIZAR';

/** validar: CRIAR | ATUALIZAR | SEM_ALTERACOES | POSSIVEL_DUPLICADO | ERRO; gravar: CRIADO | ATUALIZADO | SEM_ALTERACOES | ERRO | MUDOU */
export type EstadoImportacao =
  'CRIAR' | 'ATUALIZAR' | 'SEM_ALTERACOES' | 'POSSIVEL_DUPLICADO' | 'ERRO' | 'CRIADO' | 'ATUALIZADO' | 'MUDOU';

export interface LinhaPedido {
  linha: number;
  /** valores[i] corresponde a campos[i] do pedido. */
  valores: string[];
  // só na gravação
  acao?: AcaoImportacao;
  idExistente?: number;
  idsVistos?: number[];
  atualizar?: string[];
  /** Associação manual: idExistente escolhido pelo admin (também na validação). */
  manual?: boolean;
}

export interface PedidoImportacao {
  tipo: TipoImportacao;
  /** 0 = sem equipa */
  idEquipa: number;
  /** staff com equipa: valor fixo; '' se vier da coluna "funcao" */
  funcao: string;
  campos: string[];
  linhas: LinhaPedido[];
}

export interface MensagemCampo {
  campo: string;
  mensagem: string;
}

export interface PessoaImportacao {
  id: number;
  nome: string;
  nomeCompleto: string;
  /** AAAAMMDD, 0 = sem data */
  dataNascimento: number;
  inativo: boolean;
  ligadoJogador: boolean;
}

export interface DiferencaImportacao {
  campo: string;
  rotulo: string;
  atual: string;
  novo: string;
  editavel: boolean;
}

export interface LinhaResultado {
  linha: number;
  estado: EstadoImportacao;
  mensagem: string;
  erros: MensagemCampo[];
  avisos: MensagemCampo[];
  idExistente: number;
  candidatos: PessoaImportacao[];
  diferencas: DiferencaImportacao[];
  jaNaEquipa: boolean;
  /** só na gravação */
  associadoEquipa?: boolean;
  /** só na gravação */
  idCriado?: number;
}

export interface ResultadoImportacao {
  linhas: LinhaResultado[];
}
