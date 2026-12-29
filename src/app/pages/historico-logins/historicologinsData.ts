interface historicologinsdata {
  nome: string;
  nomeUtilizador?: string; // nome da pessoa (ausente com o backend antigo ou se a conta já não existir)
  dataHistorico: string;
  tenant_name: string;
  metodo?: string; // PALAVRA_PASSE ou PASSKEY (ausente com o backend antigo)
}
