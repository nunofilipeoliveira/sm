/** Passkey de uma conta (PasskeyData do backend). As datas vêm em milissegundos (epoch). */
export interface PasskeyData {
  id: number;
  nomeAparelho: string;
  dataCriacao: number | string;
  dataUltimoUso: number | string | null;
}
