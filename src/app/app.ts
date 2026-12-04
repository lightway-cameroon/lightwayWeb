import { Component, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { SidebareComponent } from './layout/sidebare-component/sidebare-component';
import { HlmToaster } from '@spartan-ng/helm/sonner';

@Component({
  imports: [RouterOutlet,  HlmToaster],
  selector: 'app-root',
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App {
  protected readonly title = signal('lightway-web');
}
