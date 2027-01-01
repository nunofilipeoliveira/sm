// Campos da importação (desenho importar-csv §6 F2): códigos iguais aos do backend (§4.1),
// rótulos de ecrã e sinónimos para a sugestão automática de colunas (R17).
import { normalizar } from '../convite-link';

export type TipoImportacao = 'JOGADOR' | 'STAFF';

export interface CampoImportacao {
  codigo: string;
  rotulo: string;
  sinonimos: string[];
}

export const FUNCOES_STAFF = ['Treinador', 'T-adjunto', 'Seccionista'];

/** Sinónimos de pai/mãe nas duas ordens ("telefone mae", "mae telefone", "telefone da mae"). */
function sinonimosFamiliar(quem: 'pai' | 'mae', palavras: string[]): string[] {
  const de = quem === 'pai' ? 'do' : 'da';
  const s: string[] = [];
  for (const p of palavras) { s.push(`${p} ${quem}`, `${quem} ${p}`, `${p} ${de} ${quem}`); }
  return s;
}

const NOME_FAM = ['nome'];
const EMAIL_FAM = ['email', 'e-mail', 'mail'];
const TLM_FAM = ['telemovel', 'telefone', 'tlm', 'contacto'];

const NOME: CampoImportacao = { codigo: 'nome', rotulo: 'Nome', sinonimos: ['nome', 'nome curto', 'nome desportivo'] };
const NOME_COMPLETO: CampoImportacao = { codigo: 'nome_completo', rotulo: 'Nome completo', sinonimos: ['nome completo'] };
const DATA: CampoImportacao = {
  codigo: 'data_nascimento', rotulo: 'Data de nascimento',
  sinonimos: ['data nascimento', 'data de nascimento', 'dt nasc', 'dt nascimento', 'data nasc', 'nascimento']
};
const LICENCA: CampoImportacao = {
  codigo: 'licenca', rotulo: 'Licença', sinonimos: ['licenca', 'n licenca', 'licenca federativa', 'n federado']
};
const EMAIL: CampoImportacao = { codigo: 'email', rotulo: 'Email', sinonimos: EMAIL_FAM };
const TELEMOVEL: CampoImportacao = { codigo: 'telemovel', rotulo: 'Telemóvel', sinonimos: TLM_FAM };
const MORADA: CampoImportacao = { codigo: 'morada', rotulo: 'Morada', sinonimos: ['morada', 'endereco'] };
const CODIGO_POSTAL: CampoImportacao = {
  codigo: 'codigo_postal', rotulo: 'Código postal', sinonimos: ['codigo postal', 'cp', 'cod postal']
};

export const CAMPOS_JOGADOR: CampoImportacao[] = [
  NOME, NOME_COMPLETO, DATA,
  { codigo: 'nif', rotulo: 'NIF', sinonimos: ['nif', 'contribuinte', 'n contribuinte'] },
  { codigo: 'cc', rotulo: 'CC', sinonimos: ['cc', 'cartao cidadao', 'cartao de cidadao', 'bi'] },
  LICENCA,
  { codigo: 'numero', rotulo: 'Número', sinonimos: ['numero', 'n camisola', 'camisola'] },
  { codigo: 'guarda_redes', rotulo: 'Guarda-redes', sinonimos: ['gr', 'guarda redes', 'guarda-redes', 'posicao'] },
  EMAIL, TELEMOVEL, MORADA,
  { codigo: 'cidade', rotulo: 'Cidade', sinonimos: ['cidade', 'localidade'] },
  CODIGO_POSTAL,
  { codigo: 'pai_nome', rotulo: 'Pai – nome', sinonimos: sinonimosFamiliar('pai', NOME_FAM) },
  { codigo: 'pai_email', rotulo: 'Pai – email', sinonimos: sinonimosFamiliar('pai', EMAIL_FAM) },
  { codigo: 'pai_telemovel', rotulo: 'Pai – telemóvel', sinonimos: sinonimosFamiliar('pai', TLM_FAM) },
  { codigo: 'mae_nome', rotulo: 'Mãe – nome', sinonimos: sinonimosFamiliar('mae', NOME_FAM) },
  { codigo: 'mae_email', rotulo: 'Mãe – email', sinonimos: sinonimosFamiliar('mae', EMAIL_FAM) },
  { codigo: 'mae_telemovel', rotulo: 'Mãe – telemóvel', sinonimos: sinonimosFamiliar('mae', TLM_FAM) },
  { codigo: 'observacoes', rotulo: 'Observações', sinonimos: ['observacoes', 'obs', 'notas'] }
];

export const CAMPOS_STAFF: CampoImportacao[] = [
  NOME, NOME_COMPLETO, TELEMOVEL, EMAIL, MORADA, CODIGO_POSTAL, DATA, LICENCA,
  { codigo: 'funcao', rotulo: 'Função', sinonimos: ['funcao', 'cargo', 'tipo'] }
];

export function camposDe(tipo: TipoImportacao): CampoImportacao[] {
  return tipo === 'STAFF' ? CAMPOS_STAFF : CAMPOS_JOGADOR;
}

/** Minúsculas, sem acentos e só [a-z0-9] ("Nº Licença" → "nlicenca"). */
export function normalizaCabecalho(s: string): string {
  return normalizar(s).replace(/[^a-z0-9]/g, '');
}

/**
 * R17/R18: um campo por coluna (ou null = Ignorar); a primeira coluna que corresponde ganha o campo.
 * Com uma coluna "nome curto"/"nome desportivo", a coluna "nome" vai para Nome completo.
 */
export function sugereMapeamento(cabecalhos: string[], tipo: TipoImportacao): (string | null)[] {
  const porSinonimo: { [s: string]: string } = {};
  for (const c of camposDe(tipo)) {
    for (const s of [c.codigo, c.rotulo, ...c.sinonimos]) {
      const n = normalizaCabecalho(s);
      if (!(n in porSinonimo)) { porSinonimo[n] = c.codigo; }
    }
  }
  const normais = cabecalhos.map(normalizaCabecalho);
  const temNomeCurto = normais.some(n => n === 'nomecurto' || n === 'nomedesportivo');
  const usados: { [codigo: string]: boolean } = {};
  return normais.map(n => {
    const codigo = temNomeCurto && n === 'nome' ? 'nome_completo' : porSinonimo[n];
    if (!codigo || usados[codigo]) { return null; }
    usados[codigo] = true;
    return codigo;
  });
}
