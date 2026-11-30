import { ToastrService } from 'ngx-toastr';
import { Component, OnInit, ViewChild, ElementRef, HostListener } from '@angular/core';
import { EquipaService } from '../../services/equipa.service';
import { ActivatedRoute } from '@angular/router';
import { NgbAlertModule, NgbCollapseModule, NgbProgressbarModule, NgbDatepickerModule, NgbDateStruct, NgbDatepicker } from '@ng-bootstrap/ng-bootstrap';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { LoginServiceService } from '../../services/login-service.service';
import { FicheirosService } from '../../services/ficheiros.service';
import { EDITAR_FICHAS, PermissaoService } from '../../services/permissao.service';
import { RouterLink } from '@angular/router';
import { ReenviarConviteComponent } from '../administracao/reenviar-convite/reenviar-convite.component';
import { copiarTexto, linkAtivacao, mensagemErro } from '../administracao/convite-link';
import { AssociarStaffComponent, desassociarTexto } from '../administracao/associar-staff/associar-staff.component';


@Component({
  selector: 'ficha-staff',
  standalone: true,
  imports: [FormsModule, CommonModule, NgbAlertModule, NgbCollapseModule, NgbDatepickerModule, RouterLink, ReenviarConviteComponent, AssociarStaffComponent],
  templateUrl: './ficha-staff.component.html',
  styleUrl: './ficha-staff.component.css'
})

export class FichaStaffComponent implements OnInit {

  staff: staffData;
  public sbmSuccess: boolean = false;
  public sbmError: boolean = false;
  public faltas: FichaJogadorPresencasData[] = [];
  public hasFaltas: boolean = false;
  public spinner: boolean = false;
  public isCollapsed = false;
  public isUploadFoto: boolean = false;
  public isAvatar: boolean = false;
  public isFotoPrincipal: boolean = false;
  public isUploadFoto_avatar = false;
  isEditing = false;
  private staffBackup: any = {};
  fotoUrl: string = '';
  avatarUrl: string = '';

  // Cartão "Acesso de staff" (só ADMIN). O perfil (Treinador ou Staff) e as equipas vêm do plantel, no servidor.
  public isAdmin: boolean = false;
  public acessoStaff: any = null;
  public conviteUser: string = '';
  public conviteEmailOpcao: string = '';
  public conviteEmailOutro: string = '';
  // Notificação como em Administração › Perfis e permissões (toastr); não fica no ecrã
  get conviteErro(): string { return ''; }
  set conviteErro(m: string) { if (m) { this.toastr.error(m); } }
  // Notificação como em Administração › Perfis e permissões (toastr); não fica no ecrã
  get conviteSucesso(): string { return ''; }
  set conviteSucesso(m: string) { if (m) { this.toastr.success(m); } }
  public associarAberto = false;
  public conviteSpinner: boolean = false;
  public linkAtivacaoStaff: string = '';
  public linkCopiado: boolean = false;
  public conviteReenvio: { user: string; email: string; nome: string } | null = null;

  // ===== CROPPER DE IMAGEM (Foto Perfil 3:4 / Avatar 1:1) =====
  @ViewChild('fileInputPerfil') fileInputPerfil!: ElementRef<HTMLInputElement>;
  @ViewChild('fileInputAvatar') fileInputAvatar!: ElementRef<HTMLInputElement>;
  @ViewChild('cropImgEl') cropImgEl?: ElementRef<HTMLImageElement>;
  @ViewChild('cropCanvasEl') cropCanvasEl?: ElementRef<HTMLCanvasElement>;
  @ViewChild('dp') dp?: NgbDatepicker;

  public showCropModal: boolean = false;
  public cropTargetType: 'perfil' | 'avatar' = 'perfil';
  public cropImageSrc: string | null = null;
  public cropUploading: boolean = false;

  public cropViewportWidth: number = 225;
  public cropViewportHeight: number = 300;

  public cropNaturalWidth: number = 0;
  public cropNaturalHeight: number = 0;
  public cropBaseScale: number = 1;
  public cropUserScale: number = 1;
  public cropOffsetX: number = 0;
  public cropOffsetY: number = 0;

  private isDragging: boolean = false;
  private dragStartX: number = 0;
  private dragStartY: number = 0;
  private dragStartOffsetX: number = 0;
  private dragStartOffsetY: number = 0;
  private pinchStartDistance: number = 0;
  private pinchStartUserScale: number = 1;


  // Propriedade para a data de nascimento formatada (AAAA-MM-DD)
  public dataNascimentoDisplay: string = '';
  public dataNascimento: NgbDateStruct | null = null;
  public showDatepicker: boolean = false;

  /** "Editar" e as fotos só com a permissão "Editar fichas". */
  get podeEditar(): boolean {
    return this.permissaoService.tem(EDITAR_FICHAS);
  }

  constructor(private toastr: ToastrService, private route: ActivatedRoute, private equipaService: EquipaService, private loginservice: LoginServiceService, private ficheirosService: FicheirosService, private permissaoService: PermissaoService) {

    this.staff = {
      id: 0,
      nome: "",
      nome_completo: "",
      data_nascimento: 0,
      email: "",
      telemovel: "",
      morada: "",
      codigo_postal: "",
      id_jogador: 0,
      tipo: "",
      licenca: ""
    };
  }

  ngOnInit() {
    this.spinner = true;
    this.sbmError = false;
    this.sbmSuccess = false;
    const routeParams = this.route.snapshot.paramMap;
    const idStaff = Number(routeParams.get('id'));
    console.log('FichaStaffComponent | idStaff:', idStaff);
    this.loadStaffImages(idStaff);
    this.isAdmin = (this.loginservice.getLoginData()?.perfil ?? '').toUpperCase() === 'ADMIN';
    if (this.isAdmin) {
      this.carregarAcessoStaff(idStaff);
    }


    this.equipaService.loadStaffbyId(idStaff).subscribe(
      {
        next: data => {
          console.log("FichaStaffComponent | loadStaffbyId", data);
          if (data != null) {
            this.staff = data;
            this.conviteEmailOpcao = this.staff.email?.trim() ? this.staff.email.trim() : 'outro';

            // CONVERSÃO DO NÚMERO AAAAMMDD PARA STRING AAAA-MM-DD PARA EXIBIÇÃO NO INPUT
            if (this.staff.data_nascimento && this.staff.data_nascimento.toString().length === 8) {
              const dataStr = this.staff.data_nascimento.toString();
              const ano = dataStr.substring(0, 4);
              const mes = dataStr.substring(4, 6);
              const dia = dataStr.substring(6, 8);
              this.dataNascimentoDisplay = `${ano}-${mes}-${dia}`;
              // Converter para NgbDateStruct para o datepicker
              this.dataNascimento = { year: Number(ano), month: Number(mes), day: Number(dia) };
            } else {
              this.dataNascimentoDisplay = '';
              this.dataNascimento = null;
            }

            this.spinner = false;
          }
        },
        error: error => {
          console.log("FichaStaffComponent | Serviço loadStaffbyId Erro!!");
          this.toastr.error('Não foi possível carregar a ficha do staff.');
        }
      });

  }

  // ===== ACESSO DE STAFF (só ADMIN) =====
  carregarAcessoStaff(idStaff: number) {
    this.loginservice.getAcessoStaff(idStaff).subscribe({
      next: (data) => {
        this.acessoStaff = data;
        this.linkAtivacaoStaff = (data?.estado === 'PENDENTE' && data?.code) ? linkAtivacao(data.code) : '';
      },
      error: (error) => {
        console.error('FichaStaffComponent | getAcessoStaff | erro', error);
        this.acessoStaff = null;
      }
    });
  }

  associadoStaff(mensagem: string) {
    this.associarAberto = false;
    this.conviteErro = '';
    this.conviteSucesso = mensagem;
    this.carregarAcessoStaff(this.staff.id);
  }

  desassociarStaff() {
    const user = this.acessoStaff?.user;
    if (!this.acessoStaff?.idUtilizador || !confirm(desassociarTexto(user))) { return; }
    this.conviteErro = '';
    this.conviteSucesso = '';
    this.loginservice.desassociarContaStaff(this.acessoStaff.idUtilizador).subscribe({
      next: () => {
        this.conviteSucesso = `Conta ${user} desassociada desta ficha.`;
        this.carregarAcessoStaff(this.staff.id);
      },
      error: (error) => this.conviteErro = mensagemErro(error, `Não foi possível desassociar a conta ${user}.`)
    });
  }

  textoPerfil(perfil: string | null | undefined): string {
    switch ((perfil ?? '').toUpperCase()) {
      case 'TREINADOR': return 'Treinador';
      case 'STAFF': return 'Staff';
      case 'ADMIN': return 'Administrador';
      default: return perfil ?? '';
    }
  }

  convidarStaff() {
    const email = (this.conviteEmailOpcao === 'outro' ? this.conviteEmailOutro : this.conviteEmailOpcao)?.trim();
    const user = this.conviteUser.trim();
    this.conviteErro = '';
    this.conviteSucesso = '';
    if (!user || !email) {
      this.conviteErro = 'Preencha o utilizador e o email.';
      return;
    }
    if (/\s/.test(user) || user.length > 20) {
      this.conviteErro = 'O utilizador não pode ter espaços nem mais de 20 caracteres.';
      return;
    }
    this.conviteSpinner = true;
    this.loginservice.convidarStaff(this.staff.id, user, email).subscribe({
      next: (codigo) => {
        this.conviteSpinner = false;
        if (!codigo) {
          this.conviteErro = 'Não foi possível enviar o convite.';
        } else {
          this.conviteSucesso = `Convite enviado para ${email}.`;
        }
        this.carregarAcessoStaff(this.staff.id);
      },
      error: (error) => {
        this.conviteSpinner = false;
        this.conviteErro = mensagemErro(error, 'Não foi possível enviar o convite.');
      }
    });
  }

  copiarLinkStaff() {
    if (!this.linkAtivacaoStaff) { return; }
    const link = this.linkAtivacaoStaff;
    copiarTexto(link).then(ok => {
      if (ok) {
        this.linkCopiado = true;
        setTimeout(() => this.linkCopiado = false, 3000);
      } else {
        window.prompt('Não foi possível copiar automaticamente. Copie o link de ativação:', link);
      }
    });
  }

  abrirReenvioStaff() {
    if (!this.acessoStaff?.user) { return; }
    this.conviteReenvio = { user: this.acessoStaff.user, email: this.acessoStaff.email ?? '', nome: this.staff.nome };
  }

  reenvioStaffConcluido(mensagem: string) {
    this.conviteReenvio = null;
    this.conviteErro = '';
    this.conviteSucesso = mensagem;
    this.carregarAcessoStaff(this.staff.id);
  }

  cancelarConviteStaff() {
    const user = this.acessoStaff?.user;
    if (!user) { return; }
    if (!confirm(`Cancelar o convite de ${user} (${this.staff.nome})?\n\nO link de ativação deixa de funcionar.`)) { return; }
    this.conviteErro = '';
    this.conviteSucesso = '';
    this.loginservice.cancelarConvite(user).subscribe({
      next: () => {
        this.conviteSucesso = `Convite de ${user} cancelado.`;
        this.carregarAcessoStaff(this.staff.id);
      },
      error: (error) => {
        this.conviteErro = mensagemErro(error, `Não foi possível cancelar o convite de ${user}.`);
        this.carregarAcessoStaff(this.staff.id);
      }
    });
  }

  loadStaffImages(idStaff: number) {
    const timestamp = new Date().getTime();
    this.fotoUrl = `assets/img/jogadores/${idStaff}_staff.jpg?v=${timestamp}`;
    this.avatarUrl = `assets/img/jogadores/${idStaff}_avatar_staff.jpg?v=${timestamp}`;
  }

  startEditing() {
    this.isEditing = true;
    this.showDatepicker = false;
    this.staffBackup = JSON.parse(JSON.stringify(this.staff));
  }
  cancelEditing() {
    this.isEditing = false;
    this.showDatepicker = false;
    this.staff = JSON.parse(JSON.stringify(this.staffBackup));
    this.isUploadFoto_avatar = false;
    this.isUploadFoto = false;
  }

  toggleDatepicker() {
    this.showDatepicker = !this.showDatepicker;

    if (this.showDatepicker) {
      // Garante que o calendário abre sempre no mês/ano da data já preenchida
      // (ou no mês atual, caso ainda não exista data). É necessário aguardar
      // um ciclo, pois o *ngIf só cria o <ngb-datepicker> depois de showDatepicker mudar.
      setTimeout(() => {
        this.dp?.navigateTo(this.dataNascimento ?? undefined);
      });
    }
  }

  onDateChange(date: NgbDateStruct | null) {
    console.log("FichaStaffComponent | onDateChange | date:", date);
    if (date) {
      // Converter NgbDateStruct para string AAAA-MM-DD
      const year = date.year;
      const month = String(date.month).padStart(2, '0');
      const day = String(date.day).padStart(2, '0');
      this.dataNascimentoDisplay = `${year}-${month}-${day}`;
      console.log("FichaStaffComponent | onDateChange | dataNascimentoDisplay:", this.dataNascimentoDisplay);
    } else {
      this.dataNascimentoDisplay = '';
    }
    this.showDatepicker = false; // Fechar calendário após selecionar
  }

  gravarFichaStaff() {

    this.spinner = true;

    // CONVERSÃO DA STRING AAAA-MM-DD DE VOLTA PARA NÚMERO AAAAMMDD ANTES DE SALVAR
    console.log("Antes de dataNascimentoDisplay");
    if (this.dataNascimentoDisplay) {
      console.log("dataNascimentoDisplay:", this.dataNascimentoDisplay);
      // Remove os hífens para obter AAAAMMDD
      const dataNumericaStr = this.dataNascimentoDisplay.replace(/-/g, '');
      // Verifica se a string resultante tem 8 dígitos e é um número válido
      if (dataNumericaStr.length === 8 && !isNaN(Number(dataNumericaStr))) {
        this.staff.data_nascimento = Number(dataNumericaStr);
      } else {
        console.warn('Data de nascimento inválida para conversão AAAAMMDD:', this.dataNascimentoDisplay);
        this.staff.data_nascimento = 0; // Ou algum valor padrão para inválido
      }
    } else {
      this.staff.data_nascimento = 0; // Ou 0 se o campo estiver vazio
    }


    this.equipaService.updateStaff(this.loginservice.getLoginData().id, this.staff).subscribe(
      {
        next: data => {
          console.log("FichaStaffComponent | gravarFichaStaff", data);
          if (data != null) {
            this.spinner = false;
            this.isEditing = false;
            console.log("FichaStaffComponent | data:", data);
            if (data == false) {
              this.toastr.error('Não foi possível gravar a ficha do staff.');

            }
            if (data == true) {
              this.toastr.success('Ficha do staff gravada.');

            }
          } else {
          }
        },
        error: error => {
          console.log("FichaStaffComponent | Serviço gravarFichaStaff Erro!!");
          this.toastr.error('Não foi possível gravar a ficha do staff.');
        }
      });

  }

  /**
   * Abre o seletor de ficheiros nativo (input escondido) para o tipo de foto pretendido.
   * 'perfil' -> crop 3:4 | 'avatar' -> crop 1:1
   */
  triggerFileInput(tipo: 'perfil' | 'avatar') {
    this.cropTargetType = tipo;
    if (tipo === 'avatar') {
      this.isAvatar = true;
      this.isFotoPrincipal = false;
      this.fileInputAvatar.nativeElement.value = '';
      this.fileInputAvatar.nativeElement.click();
    } else {
      this.isFotoPrincipal = true;
      this.isAvatar = false;
      this.fileInputPerfil.nativeElement.value = '';
      this.fileInputPerfil.nativeElement.click();
    }
  }

  /**
   * Ficheiro escolhido pelo utilizador. Valida e abre o modal de crop manual.
   */
  onCropFileSelected(event: any) {
    const file: File = event?.target?.files?.[0];
    if (!file) {
      return;
    }

    if (!file.type.startsWith('image/')) {
      this.toastr.warning('Por favor selecione um ficheiro de imagem válido.');
      return;
    }

    if (file.size > 10 * 1024 * 1024) { // 10MB
      this.toastr.warning('Ficheiro demasiado grande. Máximo 10MB.');
      return;
    }

    // Configura as dimensões do "viewport" de crop consoante o tipo de foto
    if (this.cropTargetType === 'avatar') {
      this.cropViewportWidth = 300;
      this.cropViewportHeight = 300; // 1:1
    } else {
      this.cropViewportWidth = 225;
      this.cropViewportHeight = 300; // 3:4
    }

    this.cropUserScale = 1;
    this.cropOffsetX = 0;
    this.cropOffsetY = 0;

    const reader = new FileReader();
    reader.onload = (e: any) => {
      this.cropImageSrc = e.target.result;
      this.showCropModal = true;
    };
    reader.readAsDataURL(file);
  }

  /**
   * Chamado quando a imagem de preview termina de carregar dentro do modal.
   * Calcula a escala base ("cover") para preencher totalmente a zona de crop.
   */
  onCropImageLoad() {
    if (!this.cropImgEl) { return; }
    const imgEl = this.cropImgEl.nativeElement;
    this.cropNaturalWidth = imgEl.naturalWidth;
    this.cropNaturalHeight = imgEl.naturalHeight;
    this.cropBaseScale = Math.max(
      this.cropViewportWidth / this.cropNaturalWidth,
      this.cropViewportHeight / this.cropNaturalHeight
    );
    this.cropUserScale = 1;
    this.cropOffsetX = 0;
    this.cropOffsetY = 0;
  }

  get effectiveCropScale(): number {
    return this.cropBaseScale * this.cropUserScale;
  }

  get cropImgTransform(): string {
    return `translate(${this.cropOffsetX}px, ${this.cropOffsetY}px) scale(${this.effectiveCropScale})`;
  }

  private clampUserScale(value: number): number {
    return Math.min(4, Math.max(1, value));
  }

  /** Garante que a imagem cobre sempre a totalidade da zona de crop (sem áreas vazias) */
  private clampOffsets() {
    const scaledW = this.cropNaturalWidth * this.effectiveCropScale;
    const scaledH = this.cropNaturalHeight * this.effectiveCropScale;
    const maxOffsetX = Math.max(0, (scaledW - this.cropViewportWidth) / 2);
    const maxOffsetY = Math.max(0, (scaledH - this.cropViewportHeight) / 2);
    this.cropOffsetX = Math.min(maxOffsetX, Math.max(-maxOffsetX, this.cropOffsetX));
    this.cropOffsetY = Math.min(maxOffsetY, Math.max(-maxOffsetY, this.cropOffsetY));
  }

  // ----- Arrastar (mover a foto) com rato ou touch -----

  startDrag(event: MouseEvent | TouchEvent) {
    if (!this.cropImageSrc) { return; }
    event.preventDefault();

    if (this.isTouchEvent(event)) {
      if (event.touches.length === 2) {
        this.isDragging = false;
        this.pinchStartDistance = this.getTouchDistance(event.touches);
        this.pinchStartUserScale = this.cropUserScale;
        return;
      }
      if (event.touches.length === 1) {
        this.isDragging = true;
        this.dragStartX = event.touches[0].clientX;
        this.dragStartY = event.touches[0].clientY;
        this.dragStartOffsetX = this.cropOffsetX;
        this.dragStartOffsetY = this.cropOffsetY;
      }
    } else {
      this.isDragging = true;
      this.dragStartX = (event as MouseEvent).clientX;
      this.dragStartY = (event as MouseEvent).clientY;
      this.dragStartOffsetX = this.cropOffsetX;
      this.dragStartOffsetY = this.cropOffsetY;
    }
  }

  private isTouchEvent(event: MouseEvent | TouchEvent): event is TouchEvent {
    return typeof TouchEvent !== 'undefined' && event instanceof TouchEvent;
  }

  private getTouchDistance(touches: TouchList): number {
    const dx = touches[0].clientX - touches[1].clientX;
    const dy = touches[0].clientY - touches[1].clientY;
    return Math.sqrt(dx * dx + dy * dy);
  }

  private handleMove(clientX: number, clientY: number) {
    if (!this.isDragging) { return; }
    const dx = clientX - this.dragStartX;
    const dy = clientY - this.dragStartY;
    this.cropOffsetX = this.dragStartOffsetX + dx;
    this.cropOffsetY = this.dragStartOffsetY + dy;
    this.clampOffsets();
  }

  @HostListener('document:mousemove', ['$event'])
  onDocMouseMove(event: MouseEvent) {
    if (!this.showCropModal) { return; }
    this.handleMove(event.clientX, event.clientY);
  }

  @HostListener('document:mouseup')
  onDocMouseUp() {
    this.isDragging = false;
  }

  @HostListener('document:touchmove', ['$event'])
  onDocTouchMove(event: TouchEvent) {
    if (!this.showCropModal) { return; }

    if (event.touches.length === 2) {
      event.preventDefault();
      const dist = this.getTouchDistance(event.touches);
      if (this.pinchStartDistance > 0) {
        const ratio = dist / this.pinchStartDistance;
        this.cropUserScale = this.clampUserScale(this.pinchStartUserScale * ratio);
        this.clampOffsets();
      }
    } else if (event.touches.length === 1 && this.isDragging) {
      event.preventDefault();
      this.handleMove(event.touches[0].clientX, event.touches[0].clientY);
    }
  }

  @HostListener('document:touchend')
  onDocTouchEnd() {
    this.isDragging = false;
    this.pinchStartDistance = 0;
  }

  // ----- Zoom (roda do rato, botões e slider) -----

  onWheelZoom(event: WheelEvent) {
    if (!this.cropImageSrc) { return; }
    event.preventDefault();
    const delta = event.deltaY > 0 ? -0.1 : 0.1;
    this.cropUserScale = this.clampUserScale(this.cropUserScale + delta);
    this.clampOffsets();
  }

  zoomIn() {
    this.cropUserScale = this.clampUserScale(this.cropUserScale + 0.2);
    this.clampOffsets();
  }

  zoomOut() {
    this.cropUserScale = this.clampUserScale(this.cropUserScale - 0.2);
    this.clampOffsets();
  }

  onZoomSliderChange(value: string | number) {
    this.cropUserScale = this.clampUserScale(Number(value));
    this.clampOffsets();
  }

  // ----- Confirmar / Cancelar o crop -----

  cancelCrop() {
    this.closeCropModal();
  }

  private closeCropModal() {
    this.showCropModal = false;
    this.cropImageSrc = null;
    this.isUploadFoto = false;
    this.isUploadFoto_avatar = false;
    this.isAvatar = false;
    this.isFotoPrincipal = false;
    this.isDragging = false;
    this.pinchStartDistance = 0;
  }

  /**
   * Desenha, num canvas, exatamente a área visível na zona de crop (tendo em conta
   * a posição e o zoom atuais) e converte o resultado para um Blob JPEG que é enviado
   * para o serviço de upload.
   */
  confirmCrop() {
    if (!this.cropImgEl || !this.cropCanvasEl || !this.cropImageSrc) { return; }

    const imgEl = this.cropImgEl.nativeElement;
    const canvas = this.cropCanvasEl.nativeElement;
    const scale = this.effectiveCropScale;

    const scaledW = this.cropNaturalWidth * scale;
    const scaledH = this.cropNaturalHeight * scale;
    const imgLeft = this.cropViewportWidth / 2 - scaledW / 2 + this.cropOffsetX;
    const imgTop = this.cropViewportHeight / 2 - scaledH / 2 + this.cropOffsetY;

    // Retângulo (em pixels da imagem original) correspondente à zona visível
    const sx = Math.max(0, -imgLeft / scale);
    const sy = Math.max(0, -imgTop / scale);
    const sw = Math.min(this.cropNaturalWidth - sx, this.cropViewportWidth / scale);
    const sh = Math.min(this.cropNaturalHeight - sy, this.cropViewportHeight / scale);

    const isAvatarUpload = this.cropTargetType === 'avatar';
    const outputWidth = isAvatarUpload ? 500 : 600;
    const outputHeight = isAvatarUpload ? 500 : 800;

    canvas.width = outputWidth;
    canvas.height = outputHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) { return; }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.clearRect(0, 0, outputWidth, outputHeight);
    ctx.drawImage(imgEl, sx, sy, sw, sh, 0, 0, outputWidth, outputHeight);

    canvas.toBlob((blob) => {
      if (blob) {
        this.uploadCroppedBlob(blob);
      }
    }, 'image/jpeg', 0.92);
  }

  private uploadCroppedBlob(blob: Blob) {
    this.cropUploading = true;
    const isAvatarUpload = this.cropTargetType === 'avatar';
    const fileName = isAvatarUpload ? 'avatar.jpg' : 'foto.jpg';
    const file = new File([blob], fileName, { type: 'image/jpeg' });

    const formData = new FormData();
    formData.append('foto', file);
    const nomefoto = isAvatarUpload
      ? (this.staff.id.toString() + '_avatar_staff')
      : (this.staff.id.toString() + '_staff');

    this.spinner = true;
    this.ficheirosService.uploadFoto({ parmIDFoto: nomefoto, foto: formData }).subscribe({
      next: (resp) => {
        console.log('uploadCroppedBlob | Upload response:', resp);
        const timestamp = new Date().getTime();
        if (isAvatarUpload) {
          this.avatarUrl = `assets/img/jogadores/${this.staff.id}_avatar_staff.jpg?v=${timestamp}`;
        } else {
          this.fotoUrl = `assets/img/jogadores/${this.staff.id}_staff.jpg?v=${timestamp}`;
        }
        this.spinner = false;
        this.cropUploading = false;
        this.closeCropModal();
      },
      error: (error) => {
        console.log('uploadCroppedBlob | Serviço uploadFoto Erro!!', error);
        this.spinner = false;
        this.cropUploading = false;
        this.toastr.error('Ocorreu um erro ao enviar a foto. Tente novamente.');
      }
    });
  }


}
