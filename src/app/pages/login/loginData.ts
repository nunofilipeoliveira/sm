interface loginData {
  id: number;
  nome: string;
  user: string;
  escalaoEpoca: escalao_epoca[];
  token?: string; // Adicionar esta linha para incluir o token
  perfil: string;
  idJogador?: number | null; // Só preenchido no perfil ATLETA
  superUtilizador?: boolean; // Indicado pelo servidor no login; o servidor volta a verificar em cada pedido
}

interface escalao_epoca {
  id_escalao_epoca: number;
  descritivo_escalao: string;
}
