import { Pipe, PipeTransform  } from '@angular/core';
@Pipe({
  name: 'filtroJogadorPipe',
  standalone: true,
})
export class FiltroJogadorPipe implements PipeTransform {
  transform(values: JogadorSeleccao[], nameFilter: string, equipeFilter: string): JogadorSeleccao[] {
    let filtered = values;

    // Filter by name
    if (nameFilter && nameFilter.length > 0) {
      // ignora maiúsculas e acentos ("joao" encontra "João"); null conta como vazio
      const norm = (s: string | null | undefined) => (s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
      const f = norm(nameFilter);
      filtered = filtered.filter((value: JogadorSeleccao) => norm(value.nome_Jogador).includes(f) || norm(value.escalao).includes(f));
    }

    // Filter by equipe
    if (equipeFilter && equipeFilter !== 'todas') {
      filtered = filtered.filter((value: JogadorSeleccao) => value.escalao === equipeFilter);
    }

    return filtered;
  }
}
