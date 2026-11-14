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
