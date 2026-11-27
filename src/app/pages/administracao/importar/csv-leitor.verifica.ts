// Self-check do leitor de CSV e da sugestão de colunas (sem Karma). Não é importado pela aplicação: não entra no bundle.
// Correr em sm-front/:
//   npx ts-node -O "{\"module\":\"commonjs\"}" -e "require('./src/app/pages/administracao/importar/csv-leitor.verifica').verificaCsvLeitor()"
import { descodifica, detetaSeparador, leCsv } from './csv-leitor';
import { sugereMapeamento } from './importacao-campos';

function igual(real: unknown, esperado: unknown, caso: string): void {
  const a = JSON.stringify(real);
  const b = JSON.stringify(esperado);
  if (a !== b) { throw new Error(`${caso}: esperado ${b}, veio ${a}`); }
}

export function verificaCsvLeitor(): void {
  // R7: separador fora de aspas; empate → ;
  igual(detetaSeparador('"a;b";c,d,e\n1'), ',', 'separador fora de aspas');
  igual(detetaSeparador('\n\na\tb\tc'), '\t', 'tabulação depois de linhas vazias');
  igual(detetaSeparador('a;b,c'), ';', 'empate');

  // CA3: aspas, "" e quebra de linha dentro de aspas; ' antes de = removido; linha do registo seguinte
  const l = leCsv('Nome;Obs\r\n"a;b";"diz ""olá"""\r\n"x\r\ny";\'=1\r\n;;\r\nz;\'abc\r\n', ';');
  igual(l.cabecalhos, ['Nome', 'Obs'], 'cabeçalho');
  igual(l.linhas.map(x => x.celulas), [['a;b', 'diz "olá"'], ['x\ny', '=1'], ['z', "'abc"]], 'células');
  igual(l.linhas.map(x => x.linha), [2, 3, 6], 'números de linha (a quebra conta, ";;" ignorada)');

  // R9/R10: cabeçalhos vazios/repetidos, células a mais (aviso) e a menos (vazias)
  const r = leCsv('Email;;email\n1;2;3;4\n1\n', ';');
  igual(r.cabecalhos, ['Email', 'Coluna 2', 'email (2)'], 'cabeçalhos');
  igual(r.linhas[0].aviso !== '', true, 'aviso de células a mais');
  igual(r.linhas[1].celulas, ['1', '', ''], 'células em falta');
  igual(leCsv('\n\n', ';').cabecalhos, [], 'ficheiro vazio');
  igual(leCsv('a;b', ';').linhas.length, 0, 'só cabeçalho');

  // R6: BOM → UTF-8; UTF-8 inválido → Windows-1252
  igual(descodifica(new Uint8Array([0xEF, 0xBB, 0xBF, 0x61]).buffer), { texto: 'a', encoding: 'utf-8' }, 'BOM');
  igual(descodifica(new Uint8Array([0x4A, 0x6F, 0xE3, 0x6F]).buffer), { texto: 'João', encoding: 'windows-1252' }, 'cp1252');
  igual(descodifica(new Uint8Array([0x4A, 0x6F, 0xC3, 0xA3, 0x6F]).buffer).encoding, 'utf-8', 'UTF-8 sem BOM');

  // CA5 e R17
  igual(sugereMapeamento(['Nome', 'Data de Nascimento', 'Contribuinte', 'Nº Licença', 'E-mail', 'Telefone Mãe', 'Sapatos', 'NIF'], 'JOGADOR'),
    ['nome', 'data_nascimento', 'nif', 'licenca', 'email', 'mae_telemovel', null, null], 'CA5');
  igual(sugereMapeamento(['Nome', 'Nome curto'], 'JOGADOR'), ['nome_completo', 'nome'], 'nome com nome curto');
  igual(sugereMapeamento(['Função', 'Cargo'], 'STAFF'), ['funcao', null], 'função de staff');
  igual(sugereMapeamento(['Função'], 'JOGADOR'), [null], 'função não existe no jogador');

  console.log('csv-leitor: verificação OK');
}
