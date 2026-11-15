import { environment } from '../../../environments/environment';

// Link de ativação de um convite pendente (o mesmo formato usado até agora na Administração)
export function linkAtivacao(code: string): string {
  const url = new URL(window.location.href);
  return `${url.protocol}//${url.host}/${environment.root}/#/ativeuser?code=${code}`;
}

// Copia texto para a área de transferência. Clipboard API (HTTPS/localhost) com fallback execCommand (HTTP).
export function copiarTexto(texto: string): Promise<boolean> {
  if (navigator.clipboard && window.isSecureContext) {
    return navigator.clipboard.writeText(texto).then(() => true, () => copiarFallback(texto));
  }
  return Promise.resolve(copiarFallback(texto));
}

function copiarFallback(texto: string): boolean {
  const textArea = document.createElement('textarea');
  textArea.value = texto;
  // Evitar scroll indesejado na página
  textArea.style.position = 'fixed';
  textArea.style.top = '0';
  textArea.style.left = '0';
  textArea.style.opacity = '0';
  document.body.appendChild(textArea);
  textArea.focus();
  textArea.select();
  try {
    return document.execCommand('copy');
  } catch (err) {
    console.error('Erro ao copiar (fallback): ', err);
    return false;
  } finally {
    document.body.removeChild(textArea);
  }
}

// Texto para pesquisa: minúsculas e sem acentos
export function normalizar(texto: string | null | undefined): string {
  return (texto ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

// Mensagem do servidor (GlobalExceptionHandler devolve { message }) ou texto por omissão
export function mensagemErro(err: any, omissao: string): string {
  return err?.error?.message || omissao;
}

// Erros ao gravar: 401 é sessão expirada; senão a mensagem do servidor ou o texto por omissão
export function mensagemErroGravar(err: any, omissao: string): string {
  return err?.status === 401 ? 'Sessão expirada, entre novamente.' : mensagemErro(err, omissao);
}

// Campo numérico opcional (NIF, licença): tira os espaços. Devolve '' se vazio, os dígitos se válido,
// ou null se tiver outros caracteres ou passar de max (limite da coluna/DTO no backend).
export function limpaNumero(valor: unknown, max: number): string | null {
  const limpo = String(valor ?? '').replace(/\s+/g, '');
  return limpo === '' || (/^\d+$/.test(limpo) && Number(limpo) <= max) ? limpo : null;
}

// Erros ao carregar uma lista (R12 de adicionar-jogador). O 401 não passa por aqui: quem chama trata-o.
export function mensagemErroLista(err: any, semPermissao: string, omissao: string): string {
  const status = err?.status;
  if (status === 403) { return semPermissao; }
  if (status === 429) { return 'Demasiados pedidos. Aguarde um momento e tente novamente.'; }
  if (status === 0 || status >= 500) { return omissao; }
  return mensagemErro(err, omissao);
}
