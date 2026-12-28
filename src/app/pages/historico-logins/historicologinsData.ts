interface historicologinsdata {
  nome: string;
  dataHistorico: string;
  tenant_name: string;
  metodo?: string; // PALAVRA_PASSE ou PASSKEY (ausente com o backend antigo)
}
