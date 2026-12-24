// Notificações por WhatsApp (WhatsappWS). Os números completos só vêm em WhatsappFicha (lista de destinatários,
// membros das equipas, edição); o registo de envios continua mascarado ("9******78").
// Nunca guardar números em localStorage/sessionStorage nem escrevê-los na consola.

export type TipoDestinatario = 'JOGADOR' | 'STAFF' | 'EQUIPA';

export type EstadoEnvio = 'ENVIADO' | 'FALHOU' | 'SEM_NUMERO' | 'NUMERO_INVALIDO' | 'DUPLICADO' | 'INATIVO' | 'NAO_CONFIGURADO';

export type ContactoEnvio = 'ATLETA' | 'PAI' | 'MAE' | 'STAFF';

export type EstadoNumero = 'VALIDO' | 'INVALIDO' | 'VAZIO';

/** Campos de número editáveis (chaves do pedido de setWhatsappTelemovel). */
export type CampoTelemovel = 'telemovel' | 'paiTelemovel' | 'maeTelemovel';

/** Ficha com os números completos, tal como guardados. pai* e mae* são null no staff. */
export interface WhatsappFicha {
  tipo: 'JOGADOR' | 'STAFF';
  id: number;
  nome: string;
  inativo: boolean;
  editavel: boolean;
  daFichaAtleta: boolean;          // staff ligado a um jogador: o número é o da ficha de atleta
  telemovel: string | null;
  estadoTelemovel: EstadoNumero;
  paiNome: string | null;
  paiTelemovel: string | null;
  estadoPaiTelemovel: EstadoNumero | null;
  maeNome: string | null;
  maeTelemovel: string | null;
  estadoMaeTelemovel: EstadoNumero | null;
  // Só nos membros jogadores de uma equipa (A9/A11/A12): opções efetivas (as próprias ou as da equipa)
  contactoAtleta?: boolean | null;
  contactoPai?: boolean | null;
  contactoMae?: boolean | null;
  escolhaPropria?: boolean | null; // true = escolha própria; false = segue a equipa
}

/** null/ausente = não mexe; '' = apaga. */
export interface PedidoTelemovel {
  tipo: 'JOGADOR' | 'STAFF';
  id: number;
  telemovel?: string;
  paiTelemovel?: string;
  maeTelemovel?: string;
}

export interface WhatsappConfig {
  ativo: boolean;
  servidorConfigurado: boolean;
  clube: string;
  link: string;
  alteradoPor: string | null;
  dataAlteracao: string | null;   // "yyyy-MM-dd HH:mm"
}

export interface WhatsappDestinatario {
  id: number;
  tipo: TipoDestinatario;
  idReferencia: number;
  nome: string;
  numeroMascarado: string | null;
  numeroValido: boolean;
  inativo: boolean;
  epocaAnterior: boolean;
  removido: boolean;
  membros: number | null;          // só equipa
  membrosSemNumero: number | null; // só equipa
  contactoAtleta: boolean | null;  // null em STAFF
  contactoPai: boolean | null;
  contactoMae: boolean | null;
  contactosSemNumero: number | null; // só equipa
  alteradoPor: string | null;      // última alteração das opções; null se nunca
  dataAlteracao: string | null;    // "yyyy-MM-dd HH:mm"
  ficha: WhatsappFicha | null;     // JOGADOR/STAFF não removidos
}

export interface WhatsappEnvio {
  id: number;
  dataEnvio: string;               // "yyyy-MM-dd HH:mm"
  origem: 'PUBLICACAO' | 'TESTE';
  idMicroCiclo: number | null;
  semana: string | null;
  tipoPessoa: TipoDestinatario | null;
  idPessoa: number | null;
  nome: string | null;
  tipoEntrada: TipoDestinatario | null;
  nomeEntrada: string | null;
  numeroMascarado: string | null;
  contacto: ContactoEnvio | null;  // null no teste
  estado: EstadoEnvio;
  erro: string | null;
  utilizador: string | null;
}

export const ESTADO_ENVIO_TEXTO: Record<EstadoEnvio, string> = {
  ENVIADO: 'Enviado',
  FALHOU: 'Falhou',
  SEM_NUMERO: 'Sem número',
  NUMERO_INVALIDO: 'Número inválido',
  DUPLICADO: 'Ignorado – duplicado',
  INATIVO: 'Ignorado – inativo',
  NAO_CONFIGURADO: 'Não configurado'
};

export const TIPO_DESTINATARIO_TEXTO: Record<TipoDestinatario, string> = {
  JOGADOR: 'Atleta',
  STAFF: 'Staff',
  EQUIPA: 'Equipa'
};

export const CONTACTO_TEXTO: Record<ContactoEnvio, string> = {
  ATLETA: 'Atleta',
  PAI: 'Pai',
  MAE: 'Mãe',
  STAFF: 'Staff'
};

export const ESTADO_NUMERO_TEXTO: Record<EstadoNumero, string> = {
  VALIDO: 'válido',
  INVALIDO: 'inválido',
  VAZIO: 'vazio'
};

/**
 * Cópia de WhatsappFormato.paraGravar (só para avisar antes de gravar; o servidor decide):
 * '' se vazio, os 9 dígitos se for um telemóvel português válido, null se inválido.
 * Aceita espaços, -, ., (, ), / e os prefixos +351, 00351 ou 351.
 */
export function paraGravarTelemovel(valor: string | null | undefined): string | null {
  let n = (valor ?? '').replace(/[\s\u00A0\u2007\u202F\-.()/]/g, '');
  if (n === '') { return ''; }
  for (const prefixo of ['+351', '00351', '351']) {
    if (n.startsWith(prefixo) && n.length - prefixo.length === 9) {
      n = n.substring(prefixo.length);
      break;
    }
  }
  return /^9[0-9]{8}$/.test(n) ? n : null;
}
