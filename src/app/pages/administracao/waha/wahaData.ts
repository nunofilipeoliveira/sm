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

// ===== Notificações pela WAHA (T1–T5). O texto das mensagens e os números completos nunca vêm da API. =====

export type CanalWaha = 'WAHA' | 'META' | 'NENHUM';

/** ATLETAS: usam a lista de destinatários Atleta/Pai/Mãe; STAFF: contas TREINADOR/ADMIN. */
export type PublicoWaha = 'ATLETAS' | 'STAFF';

export type EstadoEnvioWaha = 'EM_FILA' | 'EM_ESPERA' | 'EM_ENVIO' | 'A_ENVIAR' | 'ENVIADO' | 'ENTREGUE' | 'LIDO' | 'FALHOU'
  | 'SEM_WHATSAPP' | 'SEM_NUMERO' | 'NUMERO_INVALIDO' | 'DUPLICADO' | 'INATIVO' | 'SEM_SESSAO' | 'SESSAO_NAO_LIGADA'
  | 'NAO_ENVIADA_REINICIO';

export type ContactoWaha = 'ATLETA' | 'PAI' | 'MAE' | 'STAFF' | 'TREINADOR' | 'ADMIN';

export interface WahaConfig {
  silencio: boolean;
  silencioInicio: string;          // "HH:MM", hora de Lisboa
  silencioFim: string;
  reenvioManual: boolean;
  emSilencioAgora?: boolean;       // só na resposta
  alteradoPor?: string | null;
  dataAlteracao?: string | null;   // "yyyy-MM-dd HH:mm"
}

export interface WahaTipo {
  tipo: string;
  rotulo: string;
  publico: PublicoWaha;
  canal: CanalWaha;
  permiteMeta: boolean;
  modelo: string | null;
  modeloSugerido: string;
  variaveis: string[];
  exemplos: Record<string, string>;
  staffTreinadores?: boolean;      // só com publico STAFF
  staffAdmins?: boolean;          // ADMIN do clube (todas as contas ADMIN ativas)
  escaloesTreinadores?: number[] | null; // só STAFF: escalões cujos avisos vão aos treinadores; [] = todas
  idSessao: number | null;
  sessaoNumero: string | null;
  sessaoEstado: string | null;
  sessaoRemovida: boolean;
  alteradoPor: string | null;
  dataAlteracao: string | null;
}

export interface WahaNotificacoes {
  config: WahaConfig;
  tipos: WahaTipo[];               // os 12, pela ordem do catálogo
  semDestinatarios: boolean;
  treinadoresSemNumero: number;     // contas TREINADOR ativas com equipa na época ativa sem número válido
  adminsSemNumero: number;         // contas ADMIN ativas do clube sem número válido
  clube: string | null;
  link: string | null;
  escaloes?: WahaEscalao[];        // ausente com o backend antigo
}

/** Escalão com equipa na época ativa (ativo) ou escolhido antes e sem equipa nesta época (ativo = false). */
export interface WahaEscalao {
  idEscalao: number;
  nome: string;
  ativo: boolean;
}

/** staffTreinadores/staffAdmins só nos tipos de staff; ausentes = mantêm-se. */
export interface PedidoWahaTipo {
  tipo: string;
  canal: CanalWaha;
  modelo: string | null;
  idSessao: number | null;
  staffTreinadores?: boolean;
  staffAdmins?: boolean;
  escaloesTreinadores?: number[];  // ausente = mantém; [] = todas
}

export interface WahaEnvio {
  id: number;
  idEvento: number;
  dataCriacao: string;
  tipo: string;
  evento: string | null;
  nome: string | null;
  contacto: ContactoWaha | null;
  numeroMascarado: string | null;
  sessao: string | null;
  estado: EstadoEnvioWaha;
  erro: string | null;
  dataEnvio: string | null;
  dataEnviado: string | null;
  dataEntregue: string | null;
  dataLido: string | null;
  tamanhoTexto: number | null;
  reenvios: number;
  reenviavel: boolean;
}

export const CANAL_TEXTO: Record<CanalWaha, string> = { WAHA: 'WAHA', META: 'Meta', NENHUM: 'Não enviar' };

export const ESTADO_ENVIO_TEXTO: Record<EstadoEnvioWaha, string> = {
  EM_FILA: 'Em fila',
  EM_ESPERA: 'Em espera (silêncio)',
  EM_ENVIO: 'A enviar',
  A_ENVIAR: 'A enviar',
  ENVIADO: 'Enviado (um visto)',
  ENTREGUE: 'Entregue (dois vistos)',
  LIDO: 'Lido',
  FALHOU: 'Falhou',
  SEM_WHATSAPP: 'Sem WhatsApp',
  SEM_NUMERO: 'Sem número',
  NUMERO_INVALIDO: 'Número inválido',
  DUPLICADO: 'Duplicado',
  INATIVO: 'Inativo',
  SEM_SESSAO: 'Sem sessão',
  SESSAO_NAO_LIGADA: 'Sessão não ligada',
  NAO_ENVIADA_REINICIO: 'Não enviada (reinício)'
};

export const CONTACTO_TEXTO: Record<ContactoWaha, string> = {
  ATLETA: 'Atleta', PAI: 'Pai', MAE: 'Mãe', STAFF: 'Staff', TREINADOR: 'Treinador', ADMIN: 'ADMIN'
};
