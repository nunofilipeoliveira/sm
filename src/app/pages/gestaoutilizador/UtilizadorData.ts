// Adicione esta interface se não existir em outro lugar
export interface UtilizadorData {
  id: number;
  nome: string;
  user: string;
  perfil: string;
  email: string;
  estado: string; // '1' ativo, '0' inativo, '2' aguarda password (depois de resetPWD)
  idJogador?: number | null;    // só nas contas ATLETA (getAllUser)
  idStaff?: number | null;      // conta ligada a uma ficha de staff (convite de staff); null nas contas soltas
  ultimoAcesso?: number | null; // milissegundos (getAllUser)
}
