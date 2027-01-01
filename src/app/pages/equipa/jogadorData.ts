interface jogadorData {
  id: number;
  nome: string;
  nome_completo: string;
  data_nascimento: number;
  email: string;
  telemovel: string;
  pai_nome: string;
  pai_email: string;
  pai_telemovel: string;
  mae_nome: string;
  mae_email: string;
  mae_telemovel: string;
  morada: string;
  cidade: string;
  codigo_postal: string;
  observacoes: string;
  numero: string;
  cc: string;
  nif: number;
  licenca:number;
  tenant_id:number;
  estado?: string;
  idUnificadoEm?: number | null;
  nomeUnificadoEm?: string | null;
  guarda_redes?: boolean | null; // guarda-redes habitual (ficha)

}
