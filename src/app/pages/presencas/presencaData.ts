interface PresencaData {
  id: number;
  data: number;
  hora: string;
  id_escalao: number;
  escalao_descricao: string;
  data_criacao:string;
  id_utilizador_criacao: number;
  user_criacao: string;
  jogadoresPresenca: jogadorPresencaData[];
  staffPresenca: staffPresencaData[];
  fisicos?: PresencaFisicoData[]; // presenca-fisico: físicos ligados ao treino da presença (getPresencaById)
}


interface jogadorPresencaData {
  id_jogador: number;
  nome_jogador:string;
  estado: string;
  motivo: string;
  estilo_estado: string;
  apagar: boolean;
  // Classificação de desempenho no treino (1 a 5 estrelas). Null/undefined se ainda não avaliado.
  classificacao?: number | null;
  gr?: boolean | null; // guarda-redes na ficha (só leitura)
  fisicos?: jogadorFisicoData[]; // presenca-fisico: estado em cada físico ligado (ausente = não mexer)
}

interface staffPresencaData {
  id_staff: number;
  nome_staff:string;
  estado: string;
  motivo: string;
  estilo_estado: string;
}




// presenca-fisico: físico ligado ao treino principal e quem o faz
interface PresencaFisicoData {
  idFisico: number;
  horaInicio?: string;
  horas: string;
  posicao: 'ANTES' | 'DURANTE' | 'DEPOIS' | null;
  participantes: number[];
  excluidos?: number[];
}

// presenca-fisico: estado de um jogador num físico (hora só nas respostas)
interface jogadorFisicoData {
  idFisico: number;
  estado: string;
  motivo: string;
  hora?: string;
}
