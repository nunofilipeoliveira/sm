import { ToastrService } from 'ngx-toastr';
import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { EquipaService } from '../../services/equipa.service';
import { JogoService } from '../../services/jogo.service';
import { NgbAlertModule, NgbCollapseModule, NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { JogadorSeleccaoComponent } from '../jogador-seleccao/jogador-seleccao.component';
import { environment } from '../../../environments/environment';
import html2canvas from 'html2canvas'; // Import da html2canvas
import { JogoData } from '../lista-jogos/jogoData';
import { EquipaData } from '../equipa/equipaData';
import { ConvocatoriaData, ConvocatoriaDataWS, JogadorConvocado } from './convocatoriaData';
import { ConfirmacaoService } from '../../services/confirmacao.service';
import { NomeGrPipe } from '../../shared/nome-gr';




@Component({
  selector: 'app-convocatoria',
  standalone: true,
  imports: [CommonModule, FormsModule, NgbAlertModule, NgbCollapseModule, NomeGrPipe],
  templateUrl: './convocatoria.component.html',
  styleUrls: ['./convocatoria.component.css']
})
export class ConvocatoriaComponent implements OnInit {
  idJogo: number = 0;
  jogo: JogoData = {
    id: 0,
    epoca_id: 0,
    equipa_id: 0,
    tipoEquipa: '',
    data: new Date(),
    hora: '',
    local: '',
    golos_equipa: 0,
    equipa_adv_id: 0,
    equipa_adv_nome: '',
    tipoEquipa_adv: '',
    golos_equipa_adv: 0,
    tipo_local: '',
    competicao_id: 0,
    competicao_nome: '',
    competicao_outro_descritivo: '',
    arbitro_1: 0,
    arbitro_2: 0,
    estado: '',
    hora_concentracao: '',
    obs: '',
    numeroJogo:'',
    jogadores: []
  }
  atletasDisponiveis: ConvocatoriaData[] = [];
  atletasIndisponiveis: ConvocatoriaData[] = [];
  equipaAtual: EquipaData | undefined;
  nomeEscalao: string = '';
  loading: boolean = true;
  errorMessage: string | null = null;
  sbmSuccess: boolean = false;
  sbmError: boolean = false;
  meuClubeid: number = environment.clube_id
  isModoVisualizacao: boolean = false; // Novo flag para modo de visualização
  today = new Date();


    mostrarModalIndisponivel: boolean = false;
  jogadorSelecionadoIndisponivel: ConvocatoriaData | null = null;
  obsIndisponivel: string = '';
  /** Indisponibilidades (R25, R26): os atletas com uma indisponibilidade que cobre o jogo (yyyymmdd). Sobrevive à edição. */
  indisponibilidades = new Map<number, { de: number; ate: number }>();
  /** GR de algum convocado gravado difere do GR da ficha (alterado no jogo). */
  grAlterado: boolean = false;
  /** GR da ficha dos atletas da convocatória gravada (para o modo de edição, D-F). */
  private grFicha = new Map<number, boolean>();

  constructor(private toastr: ToastrService, 
    private route: ActivatedRoute,
    private router: Router,
    private equipaService: EquipaService,
    private jogoService: JogoService,
    private modalService: NgbModal,
    private confirmacao: ConfirmacaoService
  ) { }

  /** Guarda as indisponibilidades que o servidor anotou (ausentes no backend antigo: o mapa fica vazio). */
  private lerIndisponibilidades(data: ConvocatoriaDataWS | null | undefined): void {
    this.indisponibilidades = new Map();
    for (const j of data?.jogadoresConvocatoria ?? []) {
      if (j.indisponivelDe && j.indisponivelAte) { this.indisponibilidades.set(j.id_jogador, { de: j.indisponivelDe, ate: j.indisponivelAte }); }
    }
  }

  /** "dd/mm a dd/mm" da indisponibilidade do atleta, ou null. */
  indisponivelTexto(atleta: ConvocatoriaData): string | null {
    const i = this.indisponibilidades.get(atleta.id_jogador);
    if (!i) { return null; }
    const dm = (n: number) => `${String(n % 100).padStart(2, '0')}/${String(Math.floor(n / 100) % 100).padStart(2, '0')}`;
    return i.de === i.ate ? dm(i.de) : `${dm(i.de)} a ${dm(i.ate)}`;
  }

  /** R26: o treinador passa a indisponível um atleta convocado que indicou indisponibilidade. */
  passarAIndisponivel(atleta: ConvocatoriaData): void {
    this.jogadorSelecionadoIndisponivel = atleta;
    this.obsIndisponivel = 'Indisponível (indicado pelo atleta)';
    this.confirmarIndisponivel();
    this.obsIndisponivel = '';
    this.jogadorSelecionadoIndisponivel = null;
  }

  ngOnInit(): void {
    this.loading = true;
    const routeParams = this.route.snapshot.paramMap;
    this.idJogo = Number(routeParams.get('id'));
    this.nomeEscalao= localStorage.getItem("descritivo_escalao") || '';

    if (this.idJogo) {

      //verifica se tem a convocatoria na sessão
      const convocatoriaSessao = localStorage.getItem("convocatoria_jogo");
      const idJogoSessao = localStorage.getItem("convocatoria_jogo_id");
      if (convocatoriaSessao != undefined && convocatoriaSessao != null && idJogoSessao == String(this.idJogo)) {
        this.atletasDisponiveis = JSON.parse(convocatoriaSessao);
        console.log('Convocatória | Convocatória carregada da sessão:', this.atletasDisponiveis);
        this.loading = false;
        localStorage.removeItem("convocatoria_jogo");
        localStorage.removeItem("convocatoria_jogo_id");
        // Indisponibilidades: a lista vem da sessão, as datas vêm do servidor (sem elas não há alerta nem confirmação)
        this.jogoService.getConvocatoriaByJogoId(this.idJogo).subscribe({
          next: (data: ConvocatoriaDataWS) => this.lerIndisponibilidades(data),
          error: (err) => console.error('Convocatória | indisponibilidades | erro', err)
        });
      } else {
        localStorage.removeItem("convocatoria_jogo");
        localStorage.removeItem("convocatoria_jogo_id");
        this.carregarConvocatoria();
      }
      this.carregarDetalhesJogo(this.idJogo);
    } else {
      this.errorMessage = 'ID do jogo não fornecido.';
      this.loading = false;
    }

  }



  carregarConvocatoria(): void {
    // Lógica para carregar a convocatória existente, se necessário
    this.atletasDisponiveis = []; // Limpa a lista antes de carregar
    this.atletasIndisponiveis=[];
    this.jogoService.getConvocatoriaByJogoId(this.idJogo).subscribe({
      next: (data: ConvocatoriaDataWS) => {
        console.log('Convocatória | Convocatória carregada:', data);
        this.lerIndisponibilidades(data);
        this.grAlterado = (data?.jogadoresConvocatoria ?? []).some(a => a.estado === 'CONVOCADO' && !!a.gr !== !!a.guarda_redes);
        this.grFicha = new Map((data?.jogadoresConvocatoria ?? []).map(a => [a.id_jogador, !!a.guarda_redes]));
        if (data && data.jogadoresConvocatoria && data.jogadoresConvocatoria.length > 0) {
          for (let atleta of data.jogadoresConvocatoria) {


            if(atleta.estado==='CONVOCADO'){
                this.atletasDisponiveis.push({
                  id_jogador: atleta.id_jogador,
                  nome_jogador: atleta.nome,
                  selecionado: true,
                  obs: atleta.obs || '',
                  licenca:atleta.licenca,
                  gr: !!atleta.gr
                });
            } else {
                this.atletasIndisponiveis.push({
                  id_jogador: atleta.id_jogador,
                  nome_jogador: atleta.nome,
                  selecionado: false,
                  obs: atleta.obs || '',
                  licenca:atleta.licenca,
                  gr: !!atleta.guarda_redes
                });
            }


            this.equipaAtual = this.equipaService.getEquipa();
            this.equipaAtual = this.equipaService.getEquipa();
            if (!this.equipaAtual || this.equipaAtual.id === 0) {
              // Se a equipa não estiver carregada no serviço, tenta carregar do localStorage
              const idEquipa = localStorage.getItem("idequipa_escalao");
              if (idEquipa) {
                this.equipaService.getEquipabyIDLight(idEquipa).subscribe({
                  next: (equipa) => {
                    this.equipaAtual = equipa;
                  }
                })
              }
            }
          }

          // Se houver pelo menos um convocado (CONVOCADO), abre em modo de visualização.
          // Se a convocatória só tiver indisponíveis (sem convocados), abre automaticamente em modo de edição.
          if (this.atletasDisponiveis.length > 0) {
            this.isModoVisualizacao = true;
            this.loading = false;
          } else {
            this.isModoVisualizacao = false;
            // Carrega todos os atletas da equipa como disponíveis (os indisponíveis são excluídos)
            this.carregarAtletasDisponiveis();
          }
        } else {
          // Convocatória vazia: abre em modo de edição com todos os atletas da equipa
          this.carregarAtletasDisponiveis();
        }
        console.log('Convocatória | Atletas após carregar convocatória:', this.atletasDisponiveis);
        console.log('Convocatória | modo Visualização', this.isModoVisualizacao);
      },
      error: (err) => {
        console.error('Erro ao carregar convocatória:', err);
        this.errorMessage = 'Não foi possível carregar a convocatória.';
      }
    });
  }

  editarConvocatoria(): void {
    this.isModoVisualizacao = false;
    localStorage.setItem("jogadores_selecionados", JSON.stringify(this.atletasDisponiveis));
    this.carregarAtletasDisponiveis();
    const tmpAtletasDisponiveis = localStorage.getItem("jogadores_selecionados");
    let atletasDisponiveis_antes: ConvocatoriaData[] = tmpAtletasDisponiveis
      ? JSON.parse(tmpAtletasDisponiveis)
      : [];

    // Cria um Set só com os IDs que estavam no localStorage
    const idsSelecionados = new Set(atletasDisponiveis_antes.map(a => a.id_jogador));

    // Atualiza a lista principal, marcando o campo selecionado
    this.atletasDisponiveis = this.atletasDisponiveis.map(atleta => ({
      ...atleta,
      selecionado: idsSelecionados.has(atleta.id_jogador)
    }));

    // Adiciona os que estavam no localStorage mas não vieram da API (incluindo jogadores de outros escalões)
    // Cria um Set com os IDs da lista que veio da API
    const idsAPI = new Set(this.atletasDisponiveis.map(a => a.id_jogador));
    let extras: ConvocatoriaData[] = atletasDisponiveis_antes.filter(a => !idsAPI.has(a.id_jogador))
      .map(a => ({ ...a, gr: this.grFicha.get(a.id_jogador) ?? a.gr }));
    this.atletasDisponiveis.push(...extras);


  }

  carregarDetalhesJogo(id: number): void {
    this.jogoService.getJogoById(id).subscribe({
      next: (data: JogoData) => {
        this.jogo = data;
        // Você pode querer carregar a convocatória existente aqui, se houver
        // Ex: this.jogoService.getConvocatoriaByJogo(id).subscribe(...)

      },
      error: (err) => {
        console.error('Erro ao carregar detalhes do jogo:', err);
        this.errorMessage = 'Não foi possível carregar os detalhes do jogo.';
      }
    });
  }

  carregarAtletasDisponiveis(): void {
    this.equipaAtual = this.equipaService.getEquipa();
    if (!this.equipaAtual || this.equipaAtual.id === 0) {
      // Se a equipa não estiver carregada no serviço, tenta carregar do localStorage
      const idEquipa = localStorage.getItem("idequipa_escalao");
      if (idEquipa) {
        this.equipaService.getEquipabyIDLight(idEquipa).subscribe({
          next: (equipa) => {
            this.equipaAtual = equipa;
            this.processarAtletas();

          },
          error: (err) => {
            console.error('Erro ao carregar equipa:', err);
            this.errorMessage = 'Não foi possível carregar a equipa.';
            this.loading = false;
          }
        });
      } else {
        this.errorMessage = 'ID da equipa não encontrado.';
        this.loading = false;
      }
    } else {
      this.processarAtletas();
    }
  }

  getConvocados(): ConvocatoriaData[] {
    return this.atletasDisponiveis.filter(atleta => atleta.selecionado);
  }

  // **Implementação do método partilharConvocatoria() - Copia como Markdown para WhatsApp**
  async partilharTexto(): Promise<void> {
    if (!this.jogo || this.atletasDisponiveis.length === 0) {
      this.toastr.warning('Não há convocatória para partilhar ou detalhes do jogo incompletos.');
      return;
    }

    const convocados = this.getConvocados();
    if (convocados.length === 0) {
      this.toastr.warning('Nenhum atleta selecionado para a convocatória.');
      return;
    }

    // Gera o texto formatado em Markdown otimizado para WhatsApp
    const textoMarkdown = this.gerarMarkdownParaWhatsApp();

    try {
      // Verifica se a API Clipboard está disponível e se é HTTPS
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(textoMarkdown);
        console.log('Texto Markdown copiado para clipboard.');
      } else {
        // Fallback manual
        this.copiarFallbackManual(textoMarkdown);
      }

      // Mensagem de sucesso com dica para WhatsApp
      this.toastr.success('Convocatória copiada para a área de transferência! Abra o WhatsApp, crie uma nova mensagem e cole (Ctrl+V). A formatação será aplicada automaticamente.');

      // Opcional: Abre o WhatsApp Web para facilitar (remova se não quiser)
      // window.open('https://web.whatsapp.com/', '_blank');

    } catch (error) {
      console.error('Erro ao copiar para clipboard:', error);
      this.copiarFallbackManual(textoMarkdown);
    }
  }

  // **Método auxiliar: Gera texto em Markdown otimizado para WhatsApp**
  private gerarMarkdownParaWhatsApp(): string {
    const dataJogo = this.jogo?.data ? new Date(this.jogo.data).toLocaleDateString('pt-PT') : 'Indefinida';
    const horaJogo = this.jogo?.hora || 'Indefinida';
    const localJogo = this.jogo?.local || 'Indefinido';
    const adversario = this.jogo?.equipa_adv_nome || 'Indefinido';
    const competicao = this.jogo?.competicao_nome || 'Indefinida';
    const escalao = this.equipaAtual?.escalao || 'Equipa';

    let markdown = `*Convocatória Oficial*\n\n`;
    markdown += `*Equipa:* ${escalao}\n\n`;
    markdown += `*DETALHES DO JOGO*\n`;
    markdown += `*Adversário:* ${adversario}\n`;
    markdown += `*Data:* ${dataJogo} às ${horaJogo}\n`;
    markdown += `*Local:* ${localJogo}\n`;
    markdown += `*Competição:* ${competicao}\n\n`;
    markdown += `*ATLETAS CONVOCADOS* (${this.selecionadosCount} de ${this.totalAtletas})\n`;

    if (this.selecionadosCount > 0) {
      // Lista numerada simples (WhatsApp converte para numerada)
      this.getConvocados().forEach((atleta, index) => {
        markdown += `${index + 1}. ${atleta.nome_jogador}\n`;
      });
    } else {
      markdown += `Nenhum atleta convocado.\n`;
    }

    markdown += `\n_Por favor, confirme a sua presença o mais breve possível._\n`;
    markdown += `\n*Gerado por Sports Manager* - ${this.today.toLocaleString('pt-PT', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })}`;

    return markdown;
  }

  // **Fallback manual para navegadores antigos**
  private copiarFallbackManual(texto: string): void {
    const textarea = document.createElement('textarea');
    textarea.value = texto;
    textarea.style.position = 'fixed';
    textarea.style.left = '-999999px';
    textarea.style.top = '-999999px';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();

    try {
      const successful = document.execCommand('copy');
      if (successful) {
        this.toastr.success('Copiado (modo compatibilidade)! Cole no WhatsApp.');
      } else {
        alert('Falha ao copiar. Copie o texto abaixo manualmente:\n\n' + texto);
      }
    } catch (err) {
      console.error('Fallback falhou:', err);
      alert('Erro ao copiar. Copie este texto manualmente:\n\n' + texto);
    } finally {
      document.body.removeChild(textarea);
    }
  }

  // **Novo método: Gera imagem PNG com avatares e baixa/compartilha**
  async gerarImagemComFotos(): Promise<void> {


    if (!this.jogo || this.atletasDisponiveis.length === 0) {
      this.toastr.warning('Não há convocatória para gerar imagem ou detalhes do jogo incompletos.');
      return;
    }

    const convocados = this.getConvocados();
    if (convocados.length === 0) {
      this.toastr.warning('Nenhum atleta selecionado para a convocatória.');
      return;
    }

    const elementoImagem = document.getElementById('convocatoria-imagem');
    if (!elementoImagem) {
      this.toastr.error('Erro ao preparar imagem da convocatória.');
      return;
    }

    // Torna o div visível temporariamente
    elementoImagem.style.display = 'block';

    // Aguarda renderização (para bindings e imagens carregarem)
    await new Promise(resolve => setTimeout(resolve, 200)); // Aumentei para 200ms por causa das imagens

    try {
      // Captura com html2canvas (alta qualidade, suporte a imagens)
      const canvas = await html2canvas(elementoImagem, {
        scale: 2, // Resolução alta
        useCORS: true, // Para imagens de outros domínios (se aplicável)
        allowTaint: true, // Permite imagens mistas
        backgroundColor: '#ffffff',
        width: 600,
        height: elementoImagem.scrollHeight,
        logging: false // Menos logs no console
      });

      // Converte para blob PNG
      canvas.toBlob(async (blob) => {
        if (blob) {
          const nomeArquivo = `convocatoria_${this.jogo?.equipa_adv_nome?.replace(/\s+/g, '_') || 'jogo'}_${new Date().getTime()}.png`;

          // Tenta compartilhar nativamente (funciona em mobile para WhatsApp)
          if (navigator.share && navigator.canShare && navigator.canShare({ files: [new File([blob], nomeArquivo, { type: 'image/png' })] })) {
            try {
              await navigator.share({
                files: [new File([blob], nomeArquivo, { type: 'image/png' })],
                title: 'Convocatória Oficial',
                text: 'Partilhe esta convocatória com fotos dos atletas!'
              });
              console.log('Imagem compartilhada nativamente (ex: WhatsApp).');
            } catch (shareError) {
              console.log('Falha no share nativo, usando download.');
              this.baixarImagem(blob, nomeArquivo);
            }
          } else {
            // Fallback: Baixa a imagem
            this.baixarImagem(blob, nomeArquivo);
          }


        }
      }, 'image/png');

    } catch (error) {
      console.error('Erro ao gerar imagem:', error);
      this.toastr.error('Erro ao gerar a imagem. Verifique se as fotos dos atletas existem em assets/img/jogadores/.');
    } finally {
      // Esconde o div
      elementoImagem.style.display = 'none';
    }
  }

  // **Método auxiliar: Baixa a imagem como arquivo**
  private baixarImagem(blob: Blob, nomeArquivo: string): void {
    const link = document.createElement('a');
    link.download = nomeArquivo;
    link.href = URL.createObjectURL(blob);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(link.href);
  }

  processarAtletas(): void {
    if (this.equipaAtual && this.equipaAtual.jogadores) {
      // Exclui os jogadores que já estão marcados como indisponíveis, para não
      // voltarem a aparecer na lista de disponíveis ao reabrir a edição.
      const idsIndisponiveis = new Set(this.atletasIndisponiveis.map(a => a.id_jogador));
      this.atletasDisponiveis = this.equipaAtual.jogadores
        .filter(jogador => !idsIndisponiveis.has(jogador.id))
        .map(jogador => ({
          id_jogador: jogador.id,
          nome_jogador: jogador.nome,
          selecionado: false,
          obs: '', // Observações sobre o jogador na convocatória
          licenca: jogador.licenca.toString(),
          gr: !!jogador.guarda_redes
        }));
      this.loading = false;
    } else {
      this.errorMessage = 'Nenhum jogador encontrado para a equipa atual.';
      this.loading = false;
    }
  }

  // NOVO MÉTODO: Toggle seleção ao clicar na linha
  toggleSelecao(atleta: ConvocatoriaData): void {
    if (this.isModoVisualizacao) return; // Não permite seleção em modo visualização
    atleta.selecionado = !atleta.selecionado;
  }

  // Getter para contar selecionados (usado no HTML)
  get selecionadosCount(): number {
    return this.atletasDisponiveis.filter(atleta => atleta.selecionado).length;
  }

  get totalAtletas(): number {
    return this.atletasDisponiveis.length;
  }

  /** D-G: o jogo já tem registo (GR alterado, golos, capitão, 5 inicial ou estatísticas), que a gravação repõe/apaga. */
  get jogoComRegisto(): boolean {
    const soma = (j: any) => ['golos_p', 'golos_ld', 'golos_pp', 'golos_up', 'golos_normal', 'golos_s_p', 'golos_s_ld',
      'golos_s_up', 'golos_s_pp', 'golos_s_normal', 'amarelo', 'azul', 'vermelho', 'assistencias', 'recuperacoes_bola',
      'perdas_bola', 'remates', 'faltas', 'penalty_defesa', 'ld_defesa', 'penalty_falhado', 'ld_falhado']
      .reduce((t, c) => t + (Number(j[c]) || 0), 0);
    return this.grAlterado || ((this.jogo?.golos_equipa || 0) + (this.jogo?.golos_equipa_adv || 0) > 0) ||
      !!this.jogo?.jogadores?.some(j => j.estado === 'CONVOCADO' && (j.capitao || j.titular || soma(j) > 0));
  }

  /** Q7: aviso não bloqueante. */
  get semGRConvocado(): boolean {
    return this.selecionadosCount > 0 && !this.getConvocados().some(a => a.gr);
  }

  async salvarConvocatoria(): Promise<void> {
    if (this.jogoComRegisto && !(await this.confirmacao.confirmar({
      titulo: 'Confirmar a convocatória?',
      texto: 'Este jogo já tem registo. Ao gravar, o guarda-redes de cada convocado volta ao da ficha e o capitão, o 5 inicial e as estatísticas do jogo são apagados.',
      botaoConfirmar: 'Confirmar convocatória'
    }))) { return; }
    this.loading = true;
    this.sbmSuccess = false;
    this.sbmError = false;

    const jogadoresConvocados: JogadorConvocado[] = this.atletasDisponiveis
      .filter(atleta => atleta.selecionado)
      .map(atleta => ({
        id_jogador: atleta.id_jogador,
        nome: atleta.nome_jogador,
        estado: 'CONVOCADO',
        obs: '',
        licenca:atleta.licenca
      }));

      jogadoresConvocados.push(...this.atletasIndisponiveis
      .map(atleta => ({
        id_jogador: atleta.id_jogador,
        nome: atleta.nome_jogador,
        estado: 'INDISPONÍVEL',
        obs: atleta.obs || '',
        licenca: atleta.licenca
      })));


    if (this.idJogo && jogadoresConvocados.length > 0) {
      this.jogoService.salvarConvocatoria(this.idJogo, jogadoresConvocados).subscribe({
        next: (response) => {
          console.log('Convocatória salva com sucesso:', response);

          localStorage.removeItem("convocatoria_jogo");
          localStorage.removeItem("convocatoria_jogo_id");

          this.jogo.jogadores = [];
          this.jogo.golos_equipa=0;
          this.jogo.golos_equipa_adv=0;
          this.jogo.estado='INICIADO';

          this.jogoService.updateJogo(this.jogo).subscribe({
            next: (resp) => {
              console.log('Detalhes do jogo atualizados com sucesso:', resp);
            },
            error: (err) => {
              console.error('Erro ao atualizar detalhes do jogo:', err);
            }
          });

          this.toastr.success('Convocatória gravada.');

          this.isModoVisualizacao = true; // Volta para o modo de visualização após salvar
          this.carregarConvocatoria(); // Recarrega a convocatória para refletir as mudanças
          this.loading = false;


        },
        error: (err) => {
          console.error('Erro ao salvar convocatória:', err);
          this.errorMessage = 'Erro ao salvar a convocatória. Tente novamente.';
          this.toastr.error(this.errorMessage);
          this.loading = false;
        }
      });
    } else if (jogadoresConvocados.length === 0) {
      this.errorMessage = 'Selecione pelo menos um atleta para a convocatória.';
      this.toastr.error(this.errorMessage);
      this.loading = false;
    } else {
      this.errorMessage = 'ID do jogo não disponível.';
      this.toastr.error(this.errorMessage);
      this.loading = false;
    }
  }

  voltar(): void {
    localStorage.removeItem("convocatoria_jogo");
    localStorage.removeItem("convocatoria_jogo_id");
    this.router.navigate(['/listajogos']);
  }

  adicionarJogador(): void {
    // Lógica para adicionar jogadores à convocatória
    if (this.atletasDisponiveis.length > 0) {
      //adicionar à sessão a convocatória
      const data = JSON.stringify(this.atletasDisponiveis);
      localStorage.removeItem("convocatoria_jogo");
      localStorage.removeItem("convocatoria_jogo_id");
      localStorage.setItem("convocatoria_jogo", data);
      localStorage.setItem("convocatoria_jogo_id", this.idJogo.toString());
      const modalRef = this.modalService.open(JogadorSeleccaoComponent, { size: 'lg' });
      modalRef.componentInstance.idEscalao = Number(localStorage.getItem("idequipa_escalao"));
      modalRef.componentInstance.idjogo = this.idJogo;
      modalRef.componentInstance.origem_gestao_equipa = false;
      modalRef.result.then(
        (result) => {
          console.log('Modal closed with result:', result);
          if (result.action === 'presenca_multiple' && result.data) {
            // Handle multiple selected players
            for (const jogador of result.data) {
              const jaExiste = this.atletasDisponiveis.some(a => a.id_jogador === jogador.id_jogador);
              if (!jaExiste) {
                this.atletasDisponiveis.push({
                  id_jogador: jogador.id_jogador,
                  nome_jogador: jogador.nome_jogador,
                  selecionado: true,
                  obs: '',
                  licenca: jogador.licenca ? jogador.licenca.toString() : '',
                  gr: !!jogador.gr
                });
              }
            }
          } else if (result.action === 'select' && result.data) {
            // Handle single selected player (legacy support)
            this.atletasDisponiveis.push({
              id_jogador: result.data.id,
              nome_jogador: result.data.nome,
              selecionado: true,
              obs: '',
              licenca: result.data.licenca.toString()
            });
          }
        },
        (reason) => {
          console.log('Modal dismissed with reason:', reason);
        }
      );
    } else {
      this.errorMessage = 'Equipa atual não está definida.';
    }
  }



// Novo método: Adicionar Indisponibilidade
  adicionarIndisponibilidade(): void {
    if (this.atletasDisponiveis.length === 0) {
      this.toastr.warning('Não há jogadores disponíveis para adicionar como indisponível.');
      return;
    }
    // Abra o modal (o template será passado no HTML)
    this.mostrarModalIndisponivel = true;  // Use *ngIf para mostrar o modal
    this.jogadorSelecionadoIndisponivel = null;
    this.obsIndisponivel = '';
  }
  // Método para confirmar a adição de indisponível
  confirmarIndisponivel(): void {
    if (!this.jogadorSelecionadoIndisponivel) {
      this.toastr.warning('Selecione um jogador.');
      return;
    }
    // Encontra e remove o jogador de atletasDisponiveis
    const indexDisponivel = this.atletasDisponiveis.findIndex(a => a.id_jogador === this.jogadorSelecionadoIndisponivel!.id_jogador);
    if (indexDisponivel !== -1) {
      const jogadorMovido = { ...this.atletasDisponiveis[indexDisponivel] };
      this.atletasDisponiveis.splice(indexDisponivel, 1);
      // Adiciona a indisponíveis com obs e selecionado: false (indisponível não é selecionado por padrão)
      jogadorMovido.selecionado = false;
      jogadorMovido.obs = this.obsIndisponivel || '';  // Adiciona observação se fornecida
      this.atletasIndisponiveis.push(jogadorMovido);
      // Fecha o modal
      this.mostrarModalIndisponivel = false;
      // Grava a convocatória (convocados + indisponíveis), mantendo o modo de edição ativo
      this.gravarConvocatoriaSemSairEdicao();

    }
  }
  // Método para cancelar o modal
  cancelarIndisponivel(): void {
    this.mostrarModalIndisponivel = false;
    this.jogadorSelecionadoIndisponivel = null;
    this.obsIndisponivel = '';
  }
  // Atualize o getter getIndisponiveis() para retornar a lista com obs
  getIndisponiveis(): ConvocatoriaData[] {
    return this.atletasIndisponiveis;
  }


  // No TS, adicione este método
async removerIndisponivel(atleta: ConvocatoriaData): Promise<void> {

    // Indisponibilidades (R25, CA18): o atleta indicou que está indisponível; tirá-lo daqui é convocá-lo
    const datas = this.indisponivelTexto(atleta);
    if (datas && !(await this.confirmacao.confirmar({
      titulo: `Convocar ${atleta.nome_jogador}?`,
      texto: `Este atleta indicou que está indisponível ${datas.includes(' a ') ? 'de ' : 'a '}${datas}. Convocar mesmo assim?`,
      botaoConfirmar: 'Convocar mesmo assim'
    }))) { return; }

    const indexIndisponivel = this.atletasIndisponiveis.findIndex(a => a.id_jogador === atleta.id_jogador);
    if (indexIndisponivel !== -1) {
      // Remove obs ao voltar para disponíveis
      const jogadorRemovido = { ...this.atletasIndisponiveis[indexIndisponivel] };

      // Com indisponibilidade fica convocado (o servidor marca a ligação como libertada); sem ela, não selecionado como antes
      jogadorRemovido.selecionado = !!datas;
      jogadorRemovido.obs = '';  // Limpa a observação ao voltar a estar disponível
      this.atletasIndisponiveis.splice(indexIndisponivel, 1);
      this.atletasDisponiveis.push(jogadorRemovido);
      // Grava a convocatória (convocados + indisponíveis), mantendo o modo de edição ativo
      this.gravarConvocatoriaSemSairEdicao();

    }

}

// Grava a convocatória completa (convocados + indisponíveis), mantendo o utilizador em modo de edição.
// É chamada sempre que se adiciona ou remove um indisponível, para persistir a alteração de imediato
// sem sair do modo de edição (não muda isModoVisualizacao nem recarrega a convocatória a partir do servidor).
gravarConvocatoriaSemSairEdicao(): void {
  this.sbmError = false;

  const jogadoresConvocados: JogadorConvocado[] = this.atletasDisponiveis
    .filter(atleta => atleta.selecionado)
    .map(atleta => ({
      id_jogador: atleta.id_jogador,
      nome: atleta.nome_jogador,
      estado: 'CONVOCADO',
      obs: '',
      licenca: atleta.licenca
    }));

  jogadoresConvocados.push(...this.atletasIndisponiveis
    .map(atleta => ({
      id_jogador: atleta.id_jogador,
      nome: atleta.nome_jogador,
      estado: 'INDISPONÍVEL',
      obs: atleta.obs || '',
      licenca: atleta.licenca
    })));

  if (!this.idJogo) {
    this.errorMessage = 'ID do jogo não disponível.';
    this.toastr.error(this.errorMessage);
    return;
  }

  this.jogoService.salvarConvocatoria(this.idJogo, jogadoresConvocados).subscribe({
    next: (response) => {
      console.log('Convocatória | Convocatória gravada em modo de edição:', response);
    },
    error: (err) => {
      console.error('Convocatória | Erro ao gravar a convocatória:', err);
      this.errorMessage = 'Erro ao gravar a convocatória. Tente novamente.';
      this.toastr.error(this.errorMessage);
    }
  });
}


}
