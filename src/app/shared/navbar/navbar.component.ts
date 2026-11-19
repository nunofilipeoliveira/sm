
import { Component, OnInit, OnDestroy, Renderer2, ViewChild, ElementRef, HostListener } from '@angular/core';
import { ROUTES, MICRO_CICLO_MENU } from '../../sidebar/sidebar.component';
import { Router } from '@angular/router';
import { Location} from '@angular/common';
import { PoppupEscalaoComponent } from '../../pages/poppup-escalao/poppup-escalao.component';
import { MatDialog } from '@angular/material/dialog';
import { LoginServiceService } from '../../services/login-service.service';
import { EquipaService } from '../../services/equipa.service';
import { FuncionalidadeService, MICRO_CICLO } from '../../services/funcionalidade.service';
import { Subscription } from 'rxjs';


@Component({
    selector: 'navbar-cmp',
    templateUrl: 'navbar.component.html'
})

export class NavbarComponent implements OnInit, OnDestroy{
    private listTitles: any[]= [];
    location: Location;
    private nativeElement: Node;
    escalao_descritivo:string|null ='';
    sidebarVisible: boolean;
    isAtleta: boolean = false; // o atleta não tem escalão para escolher
    microCicloAtivo = false;   // sino das notificações só com o Micro Ciclo ligado
    private funcionalidadesSub?: Subscription;

    public isCollapsed = true;


    constructor(location:Location, private renderer : Renderer2, private element : ElementRef, private router: Router, private dialog: MatDialog, private loginws: LoginServiceService, private equipaWS: EquipaService, private funcionalidadeService: FuncionalidadeService) {
        this.location = location;
        this.nativeElement = element.nativeElement;
        this.sidebarVisible = false;
    }

   ngOnChanges() {
       this.escalao_descritivo = localStorage.getItem("descritivo_escalao");
   }

    ngOnInit(){
        this.isAtleta = this.loginws.isAtleta();
        this.listTitles = [...ROUTES, MICRO_CICLO_MENU];
        var navbar : HTMLElement = this.element.nativeElement;
        //this.toggleButton = navbar.getElementsByClassName('navbar-toggle')[0];
        this.router.events.subscribe((event) => {
          this.sidebarClose();
       });
       this.escalao_descritivo=localStorage.getItem("descritivo_escalao");
       // v5 (R149): também o atleta tem o sino, com o Micro Ciclo ligado
       this.funcionalidadesSub = this.funcionalidadeService.estado$.subscribe(() => this.microCicloAtivo = this.funcionalidadeService.ativa(MICRO_CICLO));
       this.funcionalidadeService.garantir().subscribe();
    }
    ngOnDestroy(): void {
        this.funcionalidadesSub?.unsubscribe();
    }
    getTitle(){
      var titlee = this.location.prepareExternalUrl(this.location.path()).split('?')[0];
      if(titlee.charAt(0) === '#'){
          titlee = titlee.slice( 1 );
      }
      for(var item = 0; item < this.listTitles.length; item++){
          if(this.listTitles[item].path === titlee){
              return this.listTitles[item].title;
          }
      }
      return '';
    }
    @HostListener('document:keydown.escape')
    onEscape() {
        if (this.sidebarVisible) { this.sidebarClose(); }
    }

    sidebarToggle() {
        if (this.sidebarVisible === false) {
            this.sidebarOpen();
        } else {
            this.sidebarClose();
        }
      }
      // Em mobile, a classe nav-open no <html> abre o menu como painel lateral (ver _sm-theme.scss)
      sidebarOpen() {
          const html = document.getElementsByTagName('html')[0];
          html.classList.add('nav-open');
          this.sidebarVisible = true;
      };
      sidebarClose() {
          const html = document.getElementsByTagName('html')[0];
          this.sidebarVisible = false;
          html.classList.remove('nav-open');
      };
      collapse(){
        this.isCollapsed = !this.isCollapsed;
        const navbar = document.getElementsByTagName('nav')[0];
        console.log(navbar);
        if (!this.isCollapsed) {
          navbar.classList.remove('navbar-transparent');
          navbar.classList.add('bg-white');
        }else{
          navbar.classList.add('navbar-transparent');
          navbar.classList.remove('bg-white');
        }

      }

      showPopEscaloes() {
        if (this.isAtleta) { return; }
        console.log("Mostrar Pop Escalões");

        const longids = this.loginws.getLoginData();

        
        
        //guarda o idescalao e descritivo em variaveis locais
        const tmpIdEscalao = localStorage.getItem("idequipa_escalao");
        const tmpDescritivoEscalao = localStorage.getItem("descritivo_escalao");
        console.log('NavbarComponent | showPopEscaloes | tmpIdEscalao', tmpIdEscalao);
        console.log('NavbarComponent | showPopEscaloes | tmpDescritivoEscalao', tmpDescritivoEscalao);
       

        this.loginws.clearEquipa();
        console.log('NavbarComponent | showPopEscaloes | clearEquipa');
        this.equipaWS.clear();
        console.log('NavbarComponent | showPopEscaloes | clearEquipa | after clear');

        this.dialog.open(PoppupEscalaoComponent, {
                width: '250px',
                height: '200px',
                data:longids.escalaoEpoca
              });

        if(localStorage.getItem("idequipa_escalao") == null || localStorage.getItem("descritivo_escalao") == null){
          //repor os valores que estavam guardados antes de abrir o popup
          localStorage.setItem("idequipa_escalao", tmpIdEscalao!);
          localStorage.setItem("descritivo_escalao", tmpDescritivoEscalao!);
          console.log('NavbarComponent | showPopEscaloes | after setItem tmpIdEscalao', tmpIdEscalao);
          console.log('NavbarComponent | showPopEscaloes | after setItem tmpDescritivoEscalao', tmpDescritivoEscalao);
        }
            
      }

}
