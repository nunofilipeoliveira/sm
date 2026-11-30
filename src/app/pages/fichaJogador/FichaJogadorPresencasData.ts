interface FichaJogadorPresencasData {
  id_jogador: number;
  nome_jogador: string;
  id_equipa: number;
  nome_escalao: string;
  estado: string;
  motivo: string;
  data: number;
  hora: string;
  tipo?: string | null; // presenca-fisico: "FISICO" = falta ao físico
}
