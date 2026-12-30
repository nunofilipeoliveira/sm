// WhatsApp pela WAHA (WahaWS). O QR e o código de emparelhamento dão acesso à conta WhatsApp: só em variáveis do
// componente, nunca em localStorage/sessionStorage nem na consola. Os números dos destinatários vêm mascarados.

export type ServidorWaha = 'LIGADA' | 'NAO_CONFIGURADA' | 'SEM_RESPOSTA' | 'CHAVE_RECUSADA' | 'ERRO';

export type EstadoTeste = 'A_ENVIAR' | 'ENVIADO' | 'ENTREGUE' | 'LIDO' | 'FALHOU' | 'SEM_WHATSAPP';

export type AcaoWaha = 'PARAR' | 'INICIAR' | 'REINICIAR' | 'RECRIAR' | 'REMOVER';

export interface WahaSessao {
  id: number;
  nomeSessao: string;
  numero: string;                 // 9 dígitos: ligado ?? indicado
  numeroIndicado: string;
  nomeLigado: string | null;
  avisoNumero: boolean;           // ligado conhecido e diferente do indicado
  estado: string | null;          // real (WAHA) ou NAO_EXISTE; null se a WAHA não respondeu
  ultimoEstado: string | null;
  dataEstado: string | null;      // "yyyy-MM-dd HH:mm"
  criadoPor: string | null;
  dataCriacao: string | null;
  qr: string | null;              // só getWahaEmparelhamento: "data:image/png;base64,..."
  codigo: string | null;          // só pedirWahaCodigo
}

export interface WahaEstado {
  servidor: ServidorWaha;
  erro: string | null;
  versao: string | null;
  motor: string | null;
  tier: string | null;
  confirmacaoRececao: boolean;
  sessoes: WahaSessao[];
}

export interface WahaTeste {
  id: number;
  dataEnvio: string;
  sessao: string | null;
  numeroMascarado: string;
  utilizador: string | null;
  estado: EstadoTeste;
  dataEnviado: string | null;
  dataEntregue: string | null;
  dataLido: string | null;
  erro: string | null;
  tamanhoTexto: number;
  inicioTexto: string | null;
}

export const ESTADO_SESSAO_TEXTO: Record<string, string> = {
  STARTING: 'A iniciar',
  SCAN_QR_CODE: 'À espera do QR code',
  WORKING: 'Ligada',
  FAILED: 'Falhou',
  STOPPED: 'Parada',
  NAO_EXISTE: 'Não existe no servidor WAHA'
};

export const ESTADO_TESTE_TEXTO: Record<EstadoTeste, string> = {
  A_ENVIAR: 'A enviar',
  ENVIADO: 'Enviado (um visto)',
  ENTREGUE: 'Entregue no telemóvel (dois vistos)',
  LIDO: 'Lido',
  FALHOU: 'Falhou',
  SEM_WHATSAPP: 'Sem WhatsApp'
};

export const SERVIDOR_TEXTO: Record<ServidorWaha, string> = {
  LIGADA: 'Ligada',
  NAO_CONFIGURADA: 'WAHA não configurada no servidor',
  SEM_RESPOSTA: 'Sem resposta',
  CHAVE_RECUSADA: 'Chave API recusada',
  ERRO: 'Erro do servidor WAHA'
};

/** Estado da sessão em português; outro código fica como vem. */
export function estadoSessaoTexto(e: string | null): string {
  return e ? ESTADO_SESSAO_TEXTO[e] ?? e : '';
}
