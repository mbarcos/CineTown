import { Component, inject } from '@angular/core';
import { LucideMoon, LucideSun } from '@lucide/angular';
import { AuthService } from '../../services/authService';
import { Tema } from '../../services/tema';
import { RouterLink, RouterLinkActive } from '@angular/router';

@Component({
  selector: 'app-header',
  standalone: true,
  templateUrl: './header.html',
  imports: [RouterLink, RouterLinkActive, LucideMoon, LucideSun],
  styleUrl: './header.scss',
})
export class HeaderComponent {
  authService = inject(AuthService);
  protected readonly tema = inject(Tema);
}
