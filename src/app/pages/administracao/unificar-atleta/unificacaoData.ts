// Espelho dos DTOs do backend (atletas-ativar-unificar, desenho §4.2)

/** Linha de getAtletasAdmin: estado de acesso + ficha. */
export interface FichaAtletaAdmin {
  idJogador: number;
  estado: string;   // acesso: SEM_CONTA, PENDENTE, ATIVA, DESATIVADA, AGUARDA_PASSWORD
  idUtilizador: number | null;
  user: string | null;
  email: string | null;
  code: string | null;
  nome: string;
  nomeCompleto: string | null;
  dataNascimento: number;   // yyyymmdd, 0 = vazio
  nif: number;
  licenca: number;
  estadoFicha: string;      // '1' ativo, '0' inativo
  idUnificadoEm: number | null;
  nomeUnificadoEm: string | null;
  equipas: number[];        // escalao_epoca da época atual
  duplicados: number[];     // ids de possíveis duplicados
}

export interface UnificacaoContagem { tabela: string; rotulo: string; mover: number; descartar: number; }

export interface UnificacaoCampo {
  campo: string;
  rotulo: string;
  principal: string;
  secundario: string;
  sugestao: 'P' | 'S';
  juntar: boolean;
}

export interface UnificacaoConta { idUtilizador: number; user: string; estado: string; }

export interface UnificacaoPreview {
  principal: { id: number; nome: string; estado: string; temStaff: boolean };
  secundario: { id: number; nome: string; estado: string; temStaff: boolean };
  equipas: { idEquipa: number; nome: string; epoca: string; epocaAtual: boolean; origem: 'AMBOS' | 'PRINCIPAL' | 'SECUNDARIO' }[];
  contagens: UnificacaoContagem[];
  conflitos: { tipo: string; id: number; descricao: string }[];
  campos: UnificacaoCampo[];
  contaPrincipal: UnificacaoConta | null;
  contaSecundario: UnificacaoConta | null;
  convitesSecundario: number;
  avisos: string[];
  bloqueios: string[];
}

export interface UnificacaoResultado {
  idPrincipal: number;
  idSecundario: number;
  contagens: UnificacaoContagem[];
  avisoFoto: string | null;
}
