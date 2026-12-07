import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { UiService } from './ui.service';
import { ApplicationForm } from './components/application-form';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, ApplicationForm],
  templateUrl: './app.html',
})
export class App {
  protected ui = inject(UiService);
}
