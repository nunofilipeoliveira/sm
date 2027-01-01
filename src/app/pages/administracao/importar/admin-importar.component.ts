import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { from } from 'rxjs';
import { concatMap } from 'rxjs/operators';
import { EquipaService } from '../../../services/equipa.service';
import { ImportacaoService } from '../../../services/importacao.service';
import { ConfirmacaoService } from '../../../services/confirmacao.service';
import { LoginServiceService } from '../../../services/login-service.service';
import { mensagemErroLista, normalizar } from '../convite-link';
import { EncodingCsv, LeituraCsv, LinhaCsv, SeparadorCsv, descarregaCsv, descodifica, detetaSeparador, leCsv } from './csv-leitor';
import { CampoImportacao, FUNCOES_STAFF, TipoImportacao, camposDe, sugereMapeamento } from './importacao-campos';
import { EstadoImportacao, LinhaPedido, LinhaResultado, PedidoImportacao } from './importacaoData';

const MAX_BYTES = 1048576;
const MAX_LINHAS = 1000;
const TAMANHO_LOTE = 200;
const POR_PAGINA = 50;

type Passo = 1 | 2 | 3 | 4 | 5;
type Escolha = '' | 'MESMA' | 'OUTRA';
type Categoria = 'criado' | 'atualizado' | 'sem' | 'ignorado' | 'erro';

/** Linha da pré-visualização: resultado do servidor + escolhas do admin. */
interface LinhaVista {
  r: LinhaResultado;
  /** Nome no ficheiro, só para reconhecer a linha no ecrã. */
  nome: string;
  avisoLeitura: string;
  escolha: Escolha;
  marcados: { [campo: string]: boolean };
  /** Associada à mão a um registo existente (o resultado original fica para "Desfazer"). */
  manual: boolean;
  original: LinhaResultado | null;
  aAssociar: boolean;
  pesquisa: string;
  erroAssociar: string;
}

/** Registo existente que se pode escolher na associação manual. */
interface PessoaEscolha {
  id: number;
  nome: string;
  detalhe: string;
  pesquisa: string;
}

/** Linha do relatório final (R44): sem valores das células. */
interface LinhaFinal {
  linha: number;
  nome: string;
  resultado: string;
  motivo: string;
  equipa: string;
  categoria: Categoria;
}

const TEXTO_ESTADO: { [e: string]: string } = {
  CRIAR: 'Criar', ATUALIZAR: 'Atualizar', SEM_ALTERACOES: 'Sem alterações', POSSIVEL_DUPLICADO: 'Possível duplicado', ERRO: 'Erro'
};
const CLASSE_ESTADO: { [e: string]: string } = {
  CRIAR: 'badge-soft-success', ATUALIZAR: 'badge-soft-info', SEM_ALTERACOES: 'badge-soft-secondary',
  POSSIVEL_DUPLICADO: 'badge-soft-warning', ERRO: 'badge-soft-danger'
};
const CLASSE_CATEGORIA: { [c: string]: string } = {
  criado: 'badge-soft-success', atualizado: 'badge-soft-info', sem: 'badge-soft-secondary', ignorado: 'badge-soft-warning',
  erro: 'badge-soft-danger'
};

// Importar jogadores ou staff de um CSV (desenho importar-csv §6 F5). Assistente em 5 passos; o ficheiro fica só
// em memória do componente. Só o ADMIN vê a Administração, mas é o backend que recusa (403) e valida tudo.
@Component({
  selector: 'app-admin-importar',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './admin-importar.component.html',
  styleUrls: ['../admin-seccao.css', './admin-importar.component.css']
})
export class AdminImportarComponent implements OnInit {
  readonly PASSOS: { n: Passo; texto: string }[] = [
    { n: 1, texto: 'Ficheiro' }, { n: 2, texto: 'Tipo e equipa' }, { n: 3, texto: 'Colunas' },
    { n: 4, texto: 'Pré-visualização' }, { n: 5, texto: 'Resultado' }
  ];
  readonly FUNCOES = FUNCOES_STAFF;
  readonly SEPARADORES: SeparadorCsv[] = [';', ',', '\t'];
  readonly ESTADOS_VALIDAR: EstadoImportacao[] = ['CRIAR', 'ATUALIZAR', 'SEM_ALTERACOES', 'POSSIVEL_DUPLICADO', 'ERRO'];

  passo: Passo = 1;

  // Passo 1
  nomeFicheiro = '';
  private buffer: ArrayBuffer | null = null;
  encoding: EncodingCsv = 'utf-8';
  encodingDetetado: EncodingCsv = 'utf-8';
  separador: SeparadorCsv = ';';
  separadorDetetado: SeparadorCsv = ';';
  leitura: LeituraCsv | null = null;
  erroFicheiro = '';
  aLer = false;

  // Passo 2
  tipo: TipoImportacao = 'JOGADOR';
  idEquipa = 0;
  funcaoFixa = '';
  equipas: { id: number; escalao: string }[] = [];
  erroEquipas = '';

  // Passo 3
  mapa: (string | null)[] = [];
  private mapaTipo: TipoImportacao | null = null;
  tambemNomeCompleto = false;

  // Passo 4
  aValidar = false;
  erroValidar = '';
  vistas: LinhaVista[] = [];
  filtro: '' | EstadoImportacao = '';
  pagina = 1;
  massaCampo = '';
  /** Pedido da última validação (tipo, equipa, função, campos e colunas): a gravação usa o mesmo. */
  private validado: { pedido: PedidoImportacao; colunas: number[] } | null = null;
  avisoGravar = '';
  /** Associações manuais por linha do ficheiro: sobrevivem a "Voltar a validar". */
  private manuais = new Map<number, number>();
  /** Registos do clube para a associação manual, carregados na primeira vez (por tipo). */
  private pessoas: { tipo: TipoImportacao; lista: PessoaEscolha[] } | null = null;
  aCarregarPessoas = false;

  // Passo 5
  aGravar = false;
  gravados = 0;
  aEnviar = 0;
  erroGravar = '';
  finais: LinhaFinal[] = [];
  paginaFinal = 1;

  // Só para o ecrã: a importação é só de super-utilizadores, mas quem recusa é o backend (403)
  readonly superUtilizador: boolean;

  constructor(private equipaService: EquipaService, private importacaoService: ImportacaoService,
    private confirmacao: ConfirmacaoService, private loginService: LoginServiceService) {
    this.superUtilizador = loginService.isSuperUtilizador();
  }

  ngOnInit(): void {
    if (!this.superUtilizador) { return; }
    this.equipaService.getEquipasPorEpoca().subscribe({
      next: (lista) => { this.equipas = Array.isArray(lista) ? lista : []; },
      error: () => { this.erroEquipas = 'Não foi possível carregar as equipas da época atual. Pode importar sem equipa.'; }
    });
  }

  // ===== Navegação =====
  podeAbrir(n: Passo): boolean {
    // só para trás; depois de gravar, a pré-visualização antiga não volta (usar "Voltar a validar")
    return !this.aGravar && !this.aValidar && n < this.passo && !(this.passo === 5 && n === 4);
  }

  abrir(n: Passo): void {
    if (!this.podeAbrir(n)) { return; }
    this.passo = n;
  }

  irParaTipo(): void {
    if (this.leitura) { this.passo = 2; }
  }

  irParaColunas(): void {
    if (this.mapaTipo !== this.tipo || this.mapa.length !== this.cabecalhos.length) {
      this.mapa = sugereMapeamento(this.cabecalhos, this.tipo);
      if (this.mapaTipo !== this.tipo) { this.manuais.clear(); }
      this.mapaTipo = this.tipo;
      this.tambemNomeCompleto = false;
    }
    this.passo = 3;
  }

  novaImportacao(): void {
    this.nomeFicheiro = '';
    this.buffer = null;
    this.leitura = null;
    this.erroFicheiro = '';
    this.mapa = [];
    this.mapaTipo = null;
    this.manuais.clear();
    this.limparValidacao();
    this.finais = [];
    this.erroGravar = '';
    this.passo = 1;
  }

  private limparValidacao(): void {
    this.vistas = [];
    this.validado = null;
    this.erroValidar = '';
    this.avisoGravar = '';
    this.filtro = '';
    this.pagina = 1;
    this.massaCampo = '';
  }

  // ===== Passo 1: ficheiro =====
  async escolherFicheiro(ev: Event): Promise<void> {
    const input = ev.target as HTMLInputElement;
    const f = input.files && input.files.length > 0 ? input.files[0] : null;
    input.value = ''; // permite escolher o mesmo ficheiro outra vez
    if (!f) { return; }
    this.novaImportacao();
    this.nomeFicheiro = f.name;
    if (f.size > MAX_BYTES) {
      this.erroFicheiro = 'O ficheiro tem mais de 1 MB. Divida-o em ficheiros mais pequenos e importe um de cada vez.';
      return;
    }
    this.aLer = true;
    try {
      this.buffer = await f.arrayBuffer();
    } catch {
      this.aLer = false;
      this.erroFicheiro = 'Não foi possível ler o ficheiro. Confirme que é um CSV e tente de novo.';
      return;
    }
    this.aLer = false;
    const d = descodifica(this.buffer);
    this.encoding = this.encodingDetetado = d.encoding;
    this.separador = this.separadorDetetado = detetaSeparador(d.texto);
    this.ler(d.texto);
  }

  /** R6/R7: trocar o encoding ou o separador refaz a leitura. */
  lerDeNovo(): void {
    if (!this.buffer) { return; }
    this.ler(descodifica(this.buffer, this.encoding).texto);
  }

  private ler(texto: string): void {
    this.manuais.clear();
    this.mapa = [];
    this.mapaTipo = null;
    this.limparValidacao();
    this.erroFicheiro = '';
    const l = leCsv(texto, this.separador);
    if (l.cabecalhos.length === 0 || l.linhas.length === 0) {
      this.leitura = null;
      this.erroFicheiro = 'O ficheiro não tem linhas de dados. A primeira linha tem de ser o cabeçalho com os nomes das colunas.';
      return;
    }
    if (l.linhas.length > MAX_LINHAS) {
      this.leitura = null;
      this.erroFicheiro = `O ficheiro tem ${l.linhas.length} linhas de dados e o máximo é ${MAX_LINHAS}. ` +
        'Divida-o em ficheiros mais pequenos e importe um de cada vez.';
      return;
    }
    this.leitura = l;
  }

  get temFicheiro(): boolean {
    return this.buffer !== null;
  }

  get cabecalhos(): string[] {
    return this.leitura ? this.leitura.cabecalhos : [];
  }

  textoSeparador(s: SeparadorCsv): string {
    return s === ';' ? 'Ponto e vírgula (;)' : s === ',' ? 'Vírgula (,)' : 'Tabulação';
  }

  textoEncoding(e: EncodingCsv): string {
    return e === 'utf-8' ? 'UTF-8' : 'Windows-1252 (Excel)';
  }

  // ===== Passo 2: tipo e equipa =====
  get campos(): CampoImportacao[] {
    return camposDe(this.tipo);
  }

  get nomeEquipa(): string {
    const e = this.equipas.find(x => x.id === this.idEquipa);
    return e ? e.escalao : '';
  }

  /** Q13: CSV só com os cabeçalhos do tipo escolhido (reconhecidos pela sugestão automática). */
  descarregarModelo(): void {
    descarregaCsv(this.tipo === 'STAFF' ? 'modelo-staff.csv' : 'modelo-jogadores.csv', [this.campos.map(c => c.rotulo)]);
  }

  // ===== Passo 3: colunas =====
  exemplos(coluna: number): string[] {
    return (this.leitura ? this.leitura.linhas.slice(0, 3) : []).map(l => l.celulas[coluna]);
  }

  private mapeado(codigo: string): boolean {
    return this.mapa.indexOf(codigo) >= 0;
  }

  /** R18: um campo só numa coluna. */
  usadoNoutra(codigo: string, coluna: number): boolean {
    if (this.mapa.some((m, i) => m === codigo && i !== coluna)) { return true; }
    return codigo === 'nome_completo' && this.usaTambemNomeCompleto && this.mapa[coluna] !== 'nome';
  }

  /** V2: a coluna de Nome também vai para Nome completo (só se Nome completo não estiver noutra coluna). */
  get podeTambemNomeCompleto(): boolean {
    return this.mapeado('nome') && !this.mapeado('nome_completo');
  }

  get usaTambemNomeCompleto(): boolean {
    return this.tambemNomeCompleto && this.podeTambemNomeCompleto;
  }

  get temNome(): boolean {
    return this.mapeado('nome');
  }

  get faltaFuncao(): boolean {
    return this.tipo === 'STAFF' && this.idEquipa > 0 && !this.funcaoFixa && !this.mapeado('funcao');
  }

  get semIdentificacao(): boolean {
    return this.tipo === 'JOGADOR' && !this.mapeado('licenca') && !this.mapeado('nif') && !this.mapeado('data_nascimento');
  }

  get podeValidar(): boolean {
    return !!this.leitura && this.temNome && !this.faltaFuncao && !this.aValidar;
  }

  /** Campos e colunas do pedido, pela ordem das colunas (só as mapeadas). */
  private colunasPedido(): { campos: string[]; colunas: number[] } {
    const campos: string[] = [];
    const colunas: number[] = [];
    this.mapa.forEach((m, i) => { if (m) { campos.push(m); colunas.push(i); } });
    if (this.usaTambemNomeCompleto) {
      campos.push('nome_completo');
      colunas.push(this.mapa.indexOf('nome'));
    }
    return { campos, colunas };
  }

  // ===== Passo 4: pré-visualização =====
  validar(): void {
    if (!this.superUtilizador || !this.podeValidar || !this.leitura) { return; }
    const { campos, colunas } = this.colunasPedido();
    const pedido: PedidoImportacao = {
      tipo: this.tipo,
      idEquipa: this.idEquipa,
      funcao: this.tipo === 'STAFF' && this.idEquipa > 0 ? this.funcaoFixa : '',
      campos,
      linhas: this.leitura.linhas.map(l => ({ linha: l.linha, valores: colunas.map(c => l.celulas[c]), ...this.manualDe(l.linha) }))
    };
    this.limparValidacao();
    this.finais = [];
    this.erroGravar = '';
    this.passo = 4;
    if (new Blob([JSON.stringify(pedido)]).size > MAX_BYTES) {
      this.erroValidar = 'O ficheiro é demasiado grande para enviar; divida-o em ficheiros mais pequenos.';
      return;
    }
    this.aValidar = true;
    this.importacaoService.validar(pedido).subscribe({
      next: (r) => {
        this.aValidar = false;
        if (!r || !Array.isArray(r.linhas)) {
          this.erroValidar = 'O servidor devolveu uma resposta inesperada. Tente de novo.';
          return;
        }
        this.validado = { pedido: { ...pedido, linhas: [] }, colunas };
        const porLinha = this.linhasPorNumero();
        const iNome = colunas[campos.indexOf('nome')];
        this.vistas = r.linhas.map(res => {
          const local = porLinha.get(res.linha);
          return {
            r: this.normalizaResultado(res),
            nome: local ? local.celulas[iNome] : '',
            avisoLeitura: local ? local.aviso : '',
            escolha: '' as Escolha,
            marcados: this.marcadosDe(res),
            manual: this.manuais.has(res.linha) && res.estado !== 'ERRO',
            original: null, aAssociar: false, pesquisa: '', erroAssociar: ''
          };
        });
      },
      error: (err) => {
        this.aValidar = false;
        this.erroValidar = this.mensagemHttp(err, 'Não foi possível validar o ficheiro. Tente de novo.');
      }
    });
  }

  private normalizaResultado(res: LinhaResultado): LinhaResultado {
    return { ...res, erros: res.erros ?? [], avisos: res.avisos ?? [], candidatos: res.candidatos ?? [], diferencas: res.diferencas ?? [] };
  }

  /** Q15/R34: marcada só quando a ficha está vazia. */
  private marcadosDe(res: LinhaResultado): { [campo: string]: boolean } {
    const marcados: { [campo: string]: boolean } = {};
    for (const d of res.diferencas ?? []) { if (d.editavel) { marcados[d.campo] = this.vazio(d.atual); } }
    return marcados;
  }

  private manualDe(linha: number): { idExistente?: number; manual?: boolean } {
    const id = this.manuais.get(linha);
    return id ? { idExistente: id, manual: true } : {};
  }

  // ===== Associação manual a um registo existente =====
  /** Linhas sem registo certo (Criar ou possível duplicado) podem ser associadas à mão. */
  podeAssociar(v: LinhaVista): boolean {
    return !v.manual && (v.r.estado === 'CRIAR' || v.r.estado === 'POSSIVEL_DUPLICADO');
  }

  get textoRegisto(): string {
    return (this.validado ? this.validado.pedido.tipo : this.tipo) === 'STAFF' ? 'elemento do staff' : 'atleta';
  }

  abrirAssociar(v: LinhaVista): void {
    v.aAssociar = true;
    v.pesquisa = v.nome ?? '';
    v.erroAssociar = '';
    const tipo = this.validado ? this.validado.pedido.tipo : this.tipo;
    if (this.pessoas?.tipo === tipo || this.aCarregarPessoas) { return; }
    this.aCarregarPessoas = true;
    const pedido = tipo === 'STAFF' ? this.equipaService.getAllStaff() : this.loginService.getAtletasAdmin();
    pedido.subscribe({
      next: (lista: any) => {
        this.aCarregarPessoas = false;
        const itens: any[] = Array.isArray(lista) ? lista : [];
        // getAllStaff devolve ElementoSeleccao (id em id_Jogador, nome em nome_Jogador); getAtletasAdmin, FichaAtletaAdmin
        const listaPessoas = tipo === 'STAFF'
          ? itens.map(s => this.pessoaEscolha(Number(s.id_Jogador), s.nome_Jogador ?? '', '', 0, false))
          : itens.filter(a => !a.idUnificadoEm)
            .map(a => this.pessoaEscolha(Number(a.idJogador), a.nome ?? '', a.nomeCompleto ?? '', Number(a.dataNascimento) || 0, a.estadoFicha === '0'));
        this.pessoas = { tipo, lista: listaPessoas.sort((a, b) => a.nome.localeCompare(b.nome, 'pt', { sensitivity: 'base' })) };
      },
      error: (err: any) => {
        this.aCarregarPessoas = false;
        v.erroAssociar = this.mensagemHttp(err, 'Não foi possível carregar a lista. Tente de novo.');
      }
    });
  }

  private pessoaEscolha(id: number, nome: string, nomeCompleto: string, data: number, inativo: boolean): PessoaEscolha {
    const partes = [nomeCompleto && nomeCompleto !== nome ? nomeCompleto : '', this.dataTexto(data), inativo ? 'inativo' : '', `id ${id}`];
    return { id, nome, detalhe: partes.filter(p => p).join(' · '), pesquisa: normalizar(`${nome} ${nomeCompleto} ${this.dataTexto(data)} ${id}`) };
  }

  /** Até 8 registos que contêm todas as palavras pesquisadas; fora os já usados noutra linha. */
  sugestoes(v: LinhaVista): PessoaEscolha[] {
    if (!this.pessoas) { return []; }
    const termos = normalizar(v.pesquisa).split(/\s+/).filter(t => t);
    const usados = new Set(this.vistas.filter(o => o !== v && o.r.idExistente > 0 && o.r.estado !== 'CRIAR').map(o => o.r.idExistente));
    return this.pessoas.lista.filter(p => !usados.has(p.id) && termos.every(t => p.pesquisa.includes(t))).slice(0, 8);
  }

  /** Revalida só esta linha com o registo escolhido; o servidor devolve as diferenças a atualizar. */
  associar(v: LinhaVista, p: PessoaEscolha): void {
    if (!this.validado || !this.leitura) { return; }
    const csv = this.linhasPorNumero().get(v.r.linha);
    const valores = this.validado.colunas.map(c => (csv ? csv.celulas[c] : ''));
    v.erroAssociar = '';
    this.importacaoService.validar({ ...this.validado.pedido, linhas: [{ linha: v.r.linha, valores, idExistente: p.id, manual: true }] }).subscribe({
      next: (r) => {
        const res = r && Array.isArray(r.linhas) ? r.linhas[0] : null;
        if (!res) { v.erroAssociar = 'O servidor devolveu uma resposta inesperada. Tente de novo.'; return; }
        if (res.estado === 'ERRO') { v.erroAssociar = this.motivo(this.normalizaResultado(res)) || 'Não foi possível associar.'; return; }
        v.original = v.original ?? v.r;
        v.r = this.normalizaResultado(res);
        v.marcados = this.marcadosDe(res);
        v.manual = true;
        v.aAssociar = false;
        v.escolha = '';
        this.manuais.set(v.r.linha, p.id);
      },
      error: (err) => { v.erroAssociar = this.mensagemHttp(err, 'Não foi possível associar. Tente de novo.'); }
    });
  }

  /** Volta ao resultado da validação (Criar ou possível duplicado). */
  desfazerAssociar(v: LinhaVista): void {
    this.manuais.delete(v.r.linha);
    v.manual = false;
    if (v.original) {
      v.r = v.original;
      v.marcados = this.marcadosDe(v.original);
      v.original = null;
    } else {
      // associação vinda de "Voltar a validar": sem o resultado original, valida outra vez
      this.validar();
    }
  }

  private linhasPorNumero(): Map<number, LinhaCsv> {
    const m = new Map<number, LinhaCsv>();
    for (const l of this.leitura ? this.leitura.linhas : []) { m.set(l.linha, l); }
    return m;
  }

  private mensagemHttp(err: any, omissao: string): string {
    const status = err?.status;
    if (status === 401) { return 'Sessão expirada, entre novamente.'; }
    if (status === 413) { return 'O pedido é demasiado grande para enviar; divida o ficheiro.'; }
    if (status === 404) { return 'A importação ainda não está disponível neste servidor.'; }
    return mensagemErroLista(err, 'Sem permissão para importar.', omissao);
  }

  vazio(v: string | null | undefined): boolean {
    const s = (v ?? '').trim();
    return s === '' || s === '0';
  }

  textoEstado(e: string): string { return TEXTO_ESTADO[e] ?? e; }
  classeEstado(e: string): string { return CLASSE_ESTADO[e] ?? 'badge-soft-secondary'; }
  classeCategoria(c: Categoria): string { return CLASSE_CATEGORIA[c]; }

  rotuloCampo(codigo: string): string {
    const c = camposDe(this.validado ? this.validado.pedido.tipo : this.tipo).find(x => x.codigo === codigo);
    return c ? c.rotulo : codigo;
  }

  dataTexto(n: number | string): string {
    const s = String(n ?? '').trim();
    if (s === '' || s === '0') { return ''; }
    return s.length === 8 ? `${s.substring(6, 8)}/${s.substring(4, 6)}/${s.substring(0, 4)}` : s;
  }

  /** As datas vêm do servidor em AAAAMMDD (texto); mostram-se dd/mm/aaaa. */
  valorTexto(campo: string, v: string): string {
    if (campo === 'guarda_redes') { return v === '1' ? 'Sim' : v === '0' ? 'Não' : v; }
    return campo === 'data_nascimento' ? this.dataTexto(v) : v;
  }

  get contadores(): { estado: EstadoImportacao; texto: string; n: number }[] {
    return this.ESTADOS_VALIDAR
      .map(e => ({ estado: e, texto: TEXTO_ESTADO[e], n: this.vistas.filter(v => v.r.estado === e).length }))
      .filter(c => c.n > 0);
  }

  filtrar(e: '' | EstadoImportacao): void {
    this.filtro = e;
    this.pagina = 1;
    this.massaCampo = '';
  }

  get filtradas(): LinhaVista[] {
    return this.filtro ? this.vistas.filter(v => v.r.estado === this.filtro) : this.vistas;
  }

  get paginaVistas(): LinhaVista[] {
    return this.filtradas.slice((this.pagina - 1) * POR_PAGINA, this.pagina * POR_PAGINA);
  }

  get totalPaginas(): number {
    return Math.max(1, Math.ceil(this.filtradas.length / POR_PAGINA));
  }

  irPagina(p: number): void {
    this.pagina = Math.min(Math.max(1, p), this.totalPaginas);
  }

  get primeiraLinha(): number { return this.filtradas.length === 0 ? 0 : (this.pagina - 1) * POR_PAGINA + 1; }
  get ultimaLinha(): number { return Math.min(this.pagina * POR_PAGINA, this.filtradas.length); }

  /** R33: as diferenças mostram-se em Atualizar e no duplicado confirmado como a mesma pessoa. */
  mostraDiferencas(v: LinhaVista): boolean {
    return v.r.estado === 'ATUALIZAR' || (v.r.estado === 'POSSIVEL_DUPLICADO' && v.escolha === 'MESMA');
  }

  temNaoEditaveis(v: LinhaVista): boolean {
    return v.r.diferencas.some(d => !d.editavel);
  }

  /** R35/D12: campos que se podem marcar em massa nas linhas do filtro atual. */
  get camposEmMassa(): { campo: string; rotulo: string }[] {
    const vistos: { [c: string]: boolean } = {};
    const lista: { campo: string; rotulo: string }[] = [];
    for (const v of this.filtradas) {
      if (!this.mostraDiferencas(v)) { continue; }
      for (const d of v.r.diferencas) {
        if (d.editavel && !vistos[d.campo]) { vistos[d.campo] = true; lista.push({ campo: d.campo, rotulo: d.rotulo || this.rotuloCampo(d.campo) }); }
      }
    }
    return lista;
  }

  /** Marca/desmarca um campo (ou todos, campo '') em todas as linhas do filtro atual, não só na página. */
  marcarEmMassa(campo: string, valor: boolean): void {
    for (const v of this.filtradas) {
      if (!this.mostraDiferencas(v)) { continue; }
      for (const d of v.r.diferencas) {
        if (d.editavel && (campo === '' || d.campo === campo)) { v.marcados[d.campo] = valor; }
      }
    }
  }

  trackVista(_: number, v: LinhaVista): number { return v.r.linha; }
  trackFinal(_: number, f: LinhaFinal): number { return f.linha; }

  // ===== Passo 5: gravar e resultado =====
  /** Ações por linha (§6 F5 passo 5): o que se envia e o que fica decidido no browser. */
  private plano(): { envios: { l: LinhaPedido; jaNaEquipa: boolean }[]; locais: LinhaFinal[] } {
    const envios: { l: LinhaPedido; jaNaEquipa: boolean }[] = [];
    const locais: LinhaFinal[] = [];
    const comEquipa = !!this.validado && this.validado.pedido.idEquipa > 0;
    const local = (v: LinhaVista, categoria: Categoria, resultado: string, motivo: string) =>
      locais.push({ linha: v.r.linha, nome: v.nome, resultado, motivo, equipa: v.r.jaNaEquipa ? 'Já na equipa' : '', categoria });
    const atualizar = (v: LinhaVista, idExistente: number) => {
      const marcados = v.r.diferencas.filter(d => d.editavel && v.marcados[d.campo]).map(d => d.campo);
      if (marcados.length === 0 && (!comEquipa || v.r.jaNaEquipa)) {
        // V3: sem caixas e sem equipa → Ignorada (R36); já na equipa → nada a fazer
        if (v.r.estado === 'SEM_ALTERACOES' || v.r.jaNaEquipa) { local(v, 'sem', 'Sem alterações', ''); }
        else { local(v, 'ignorado', 'Ignorado', 'Nenhum campo marcado para atualizar.'); }
        return;
      }
      envios.push({
        l: { linha: v.r.linha, valores: [], acao: 'ATUALIZAR', idExistente, idsVistos: [], atualizar: marcados, manual: v.manual },
        jaNaEquipa: v.r.jaNaEquipa
      });
    };
    for (const v of this.vistas) {
      switch (v.r.estado) {
        case 'CRIAR':
          envios.push({ l: { linha: v.r.linha, valores: [], acao: 'CRIAR', idExistente: 0, idsVistos: [], atualizar: [] }, jaNaEquipa: false });
          break;
        case 'ATUALIZAR':
        case 'SEM_ALTERACOES':
          atualizar(v, v.r.idExistente);
          break;
        case 'POSSIVEL_DUPLICADO':
          if (v.escolha === 'OUTRA') {
            envios.push({
              l: { linha: v.r.linha, valores: [], acao: 'CRIAR', idExistente: 0, idsVistos: v.r.candidatos.map(c => c.id), atualizar: [] },
              jaNaEquipa: false
            });
          } else if (v.escolha === 'MESMA' && v.r.candidatos.length > 0) {
            atualizar(v, v.r.candidatos[0].id);
          } else {
            local(v, 'ignorado', 'Ignorado', 'Possível duplicado sem escolha.');
          }
          break;
        default:
          local(v, 'erro', 'Erro', this.motivo(v.r));
      }
    }
    return { envios, locais };
  }

  private motivo(r: LinhaResultado): string {
    const partes = r.mensagem ? [r.mensagem] : [];
    for (const e of r.erros ?? []) { partes.push(e.campo ? `${this.rotuloCampo(e.campo)}: ${e.mensagem}` : e.mensagem); }
    return partes.join(' ');
  }

  async gravar(): Promise<void> {
    if (!this.superUtilizador || !this.validado || this.aGravar || !this.leitura) { return; }
    this.avisoGravar = '';
    const { envios, locais } = this.plano();
    if (envios.length === 0) {
      this.avisoGravar = 'Não há linhas para gravar: escolha o que fazer nos possíveis duplicados ou marque campos a atualizar.';
      return;
    }
    const pedidoBase = this.validado.pedido;
    const comEquipa = pedidoBase.idEquipa > 0;
    const criar = envios.filter(e => e.l.acao === 'CRIAR').length;
    const atualizar = envios.filter(e => e.l.acao === 'ATUALIZAR' && (e.l.atualizar ?? []).length > 0).length;
    const associar = comEquipa ? envios.filter(e => !e.jaNaEquipa).length : 0;
    const texto = `Vai criar ${criar}, atualizar ${atualizar}` +
      (comEquipa ? `, associar ${associar} à equipa ${this.nomeEquipaDe(pedidoBase.idEquipa)}` : '') + '. Continuar?';
    const ok = await this.confirmacao.confirmar({ titulo: 'Gravar a importação?', texto, botaoConfirmar: 'Gravar importação' });
    if (!ok) { return; }

    // os valores vão outra vez (o servidor não guarda nada entre validar e gravar)
    const porLinha = this.linhasPorNumero();
    const colunas = this.validado.colunas;
    const linhas = envios.map(e => {
      const csv = porLinha.get(e.l.linha);
      return { ...e.l, valores: colunas.map(c => (csv ? csv.celulas[c] : '')) };
    });
    const nomes = new Map<number, string>(this.vistas.map(v => [v.r.linha, v.nome] as [number, string]));
    const lotes: LinhaPedido[][] = [];
    for (let i = 0; i < linhas.length; i += TAMANHO_LOTE) { lotes.push(linhas.slice(i, i + TAMANHO_LOTE)); }

    const recebidos = new Map<number, LinhaFinal>();
    this.passo = 5;
    this.aGravar = true;
    this.gravados = 0;
    this.aEnviar = linhas.length;
    this.erroGravar = '';
    this.finais = [];
    this.paginaFinal = 1;
    const fecha = () => {
      this.aGravar = false;
      for (const l of linhas) {
        if (!recebidos.has(l.linha)) {
          recebidos.set(l.linha, {
            linha: l.linha, nome: nomes.get(l.linha) ?? '', resultado: 'Não gravada', motivo: 'Erro de comunicação.', equipa: '', categoria: 'erro'
          });
        }
      }
      const todas: LinhaFinal[] = [...locais];
      recebidos.forEach(f => todas.push(f));
      this.finais = todas.sort((a, b) => a.linha - b.linha);
    };
    from(lotes).pipe(concatMap(lote => this.importacaoService.gravar({ ...pedidoBase, linhas: lote }))).subscribe({
      next: (r) => {
        for (const res of (r && Array.isArray(r.linhas) ? r.linhas : [])) {
          recebidos.set(res.linha, this.linhaFinal(res, nomes.get(res.linha) ?? ''));
        }
        this.gravados = Math.min(this.aEnviar, this.gravados + TAMANHO_LOTE);
      },
      error: (err) => {
        this.erroGravar = this.mensagemHttp(err, 'A gravação parou por um erro no servidor.') +
          ' As linhas já gravadas ficam gravadas; volte a validar para continuar.';
        fecha();
      },
      complete: () => fecha()
    });
  }

  private nomeEquipaDe(id: number): string {
    const e = this.equipas.find(x => x.id === id);
    return e ? e.escalao : '';
  }

  private linhaFinal(r: LinhaResultado, nome: string): LinhaFinal {
    const equipa = r.associadoEquipa ? 'Associado' : r.jaNaEquipa ? 'Já na equipa' : '';
    const base = { linha: r.linha, nome, equipa, motivo: '' };
    switch (r.estado) {
      case 'CRIADO': return { ...base, resultado: 'Criado', categoria: 'criado' };
      case 'ATUALIZADO': return { ...base, resultado: 'Atualizado', categoria: 'atualizado' };
      case 'SEM_ALTERACOES': return { ...base, resultado: 'Sem alterações', categoria: 'sem' };
      case 'MUDOU': return { ...base, resultado: 'Mudou', motivo: this.motivo(r) || 'Mudou desde a pré-visualização.', categoria: 'erro' };
      default: return { ...base, resultado: 'Erro', motivo: this.motivo(r) || 'Não foi possível gravar a linha.', categoria: 'erro' };
    }
  }

  get totais(): { texto: string; n: number }[] {
    const conta = (c: Categoria) => this.finais.filter(f => f.categoria === c).length;
    return [
      { texto: 'Criados', n: conta('criado') },
      { texto: 'Atualizados', n: conta('atualizado') },
      { texto: 'Sem alterações', n: conta('sem') },
      { texto: 'Ignorados', n: conta('ignorado') },
      { texto: 'Erros', n: conta('erro') },
      { texto: 'Associados à equipa', n: this.finais.filter(f => f.equipa === 'Associado').length }
    ];
  }

  get temMudou(): boolean {
    return this.finais.some(f => f.resultado === 'Mudou' || f.resultado === 'Não gravada');
  }

  get paginaFinais(): LinhaFinal[] {
    return this.finais.slice((this.paginaFinal - 1) * POR_PAGINA, this.paginaFinal * POR_PAGINA);
  }

  get totalPaginasFinais(): number {
    return Math.max(1, Math.ceil(this.finais.length / POR_PAGINA));
  }

  irPaginaFinal(p: number): void {
    this.paginaFinal = Math.min(Math.max(1, p), this.totalPaginasFinais);
  }

  /** R44: relatório só com a linha, o resultado, o motivo e a equipa (sem valores das células). */
  descarregarRelatorio(): void {
    descarregaCsv('importacao-relatorio.csv', [
      ['Linha', 'Resultado', 'Motivo', 'Equipa'],
      ...this.finais.map(f => [String(f.linha), f.resultado, f.motivo, f.equipa])
    ]);
  }
}
