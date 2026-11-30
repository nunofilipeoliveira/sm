// presenca-fisico: funções partilhadas por marcar presença, detalhe, quadro e PDF

export const ESTADOS_FISICO = ['Presente', 'Ausente (Avisou)', 'Ausente (Não Avisou)', 'Lesão'];

const POSICAO: { [p: string]: string } = { ANTES: 'antes', DURANTE: 'durante', DEPOIS: 'depois' };

export function horaFisico(f: { horaInicio?: string; horas?: string; hora?: string }): string {
  return f.horaInicio || f.hora || (f.horas ?? '').split(/[–-]/)[0].replace('a partir das ', '').trim();
}

export function rotuloFisico(f: PresencaFisicoData): string {
  const pos = f.posicao ? ` (${POSICAO[f.posicao] ?? ''})` : '';
  return `Físico ${horaFisico(f)}${pos}`;
}

/** Falta ao físico: estados "Ausente…" (Lesão não conta). */
export function faltouFisico(estado: string | null | undefined): boolean {
  return (estado ?? '').startsWith('Ausente');
}

export function estadoNoFisico(j: jogadorPresencaData, idFisico: number): jogadorFisicoData | undefined {
  return j.fisicos?.find(f => f.idFisico === idFisico);
}

/** "Físico 17:00: Ausente (Não Avisou) – trabalho; …" (dicas e aria-labels). */
export function textoFisicos(j: jogadorPresencaData): string {
  return (j.fisicos ?? []).map(f => `Físico ${horaFisico(f)}: ${f.estado}${f.motivo ? ' – ' + f.motivo : ''}`).join('; ');
}

/** Estado da pista copiado para o físico ('' quando não se aplica). */
export function estadoDaPista(estado: string | null | undefined): string {
  return ESTADOS_FISICO.includes(estado ?? '') ? estado! : '';
}

/** Cópia para enviar: só os físicos com estado. undefined = não mexer nos gravados. */
export function fisicosParaEnviar(j: jogadorPresencaData): { idFisico: number; estado: string; motivo: string }[] | undefined {
  return j.fisicos?.filter(f => f.estado).map(f => ({ idFisico: f.idFisico, estado: f.estado, motivo: f.motivo ?? '' }));
}
