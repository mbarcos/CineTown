import { Component } from '@angular/core';
import { HeaderComponent } from './components/header/header';
import { Toasts } from './components/toasts/toasts';
import {RouterOutlet} from '@angular/router';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, HeaderComponent, Toasts],
  template: `
    <app-header />
    <router-outlet />
    <app-toasts />
  `,
})
export class App {}
