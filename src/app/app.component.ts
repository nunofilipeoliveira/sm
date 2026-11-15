import { Component} from '@angular/core';
import { ClubConfigService } from './services/club-config.service';


@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.css']
})

export class AppComponent{

  constructor(clubConfigService: ClubConfigService) {
    // Cores do clube (tenant) aplicadas como variáveis CSS; o tema em assets/scss/_sm-theme.scss só usa estas variáveis
    const config = clubConfigService.getCurrentClubConfig();
    const root = document.documentElement.style;
    root.setProperty('--sm-primary', config.primaryColor);
    root.setProperty('--sm-primary-rgb', AppComponent.rgb(config.primaryColor).join(','));
    root.setProperty('--sm-primary-contrast', AppComponent.contraste(config.primaryColor));
    root.setProperty('--sm-accent', config.accentColor);
    root.setProperty('--sm-accent-contrast', AppComponent.contraste(config.accentColor));
  }

  private static rgb(hex: string): number[] {
    const h = hex.replace('#', '');
    return [0, 2, 4].map(i => parseInt(h.substring(i, i + 2), 16));
  }

  /** Texto escuro sobre cores claras (ex.: amarelo da Super Patins), branco nas restantes. */
  private static contraste(hex: string): string {
    const [r, g, b] = AppComponent.rgb(hex);
    return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? '#1a2233' : '#ffffff';
  }

}
