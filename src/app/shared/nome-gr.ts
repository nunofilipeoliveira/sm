import { Pipe, PipeTransform } from '@angular/core';

/** Único sítio do formato "Nome (GR)". O sufixo só se mostra: nunca se grava no objeto. */
export function nomeComGR(nome: string | null | undefined, gr: boolean | null | undefined): string {
  return (nome ?? '') + (gr ? ' (GR)' : '');
}

@Pipe({ name: 'nomeGR', standalone: true })
export class NomeGrPipe implements PipeTransform {
  transform(nome: string | null | undefined, gr: boolean | null | undefined): string {
    return nomeComGR(nome, gr);
  }
}
