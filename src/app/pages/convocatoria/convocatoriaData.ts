export interface ConvocatoriaData {
  id_jogador: number;
  nome_jogador: string;
  selecionado: boolean;
  obs: string;
  gr?: boolean; // GR mostrado no ecrã (jogo ou ficha)
  licenca: string;// Observações sobre o jogador na convocatória
  // Adicione outros campos relevantes para o jogador na convocatória, se necessário
}

export interface ConvocatoriaDataWS {
  id: number;
  jogadoresConvocatoria: JogadorConvocado[];
}


export interface JogadorConvocado {
  id_jogador: number;
  nome: string;
  estado: string; // Ex: "Convocado", "Lesionado", "Suspenso"
  obs: string; // Observações adicionais sobre o jogador na convocatória
  licenca: string;
  // Indisponibilidades (Z10): só nas respostas de getConvocatoriaByJogoId; null sem indisponibilidade
  indisponivelDe?: number | null;  // yyyymmdd
  indisponivelAte?: number | null;
  automatica?: boolean | null;
  gr?: boolean | null;           // GR neste jogo (jogo_jogador.gr)
  guarda_redes?: boolean | null; // GR na ficha
}
