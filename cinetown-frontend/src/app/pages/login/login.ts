import { Component, DestroyRef, inject, signal } from '@angular/core';
import {
  FormBuilder,
  Validators,
  ReactiveFormsModule
} from '@angular/forms';
import { CommonModule } from '@angular/common';
import {Router, ActivatedRoute, RouterLink} from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AuthService } from '../../services/authService';
import { Notificaciones } from '../../services/notificaciones';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    RouterLink
  ],
  templateUrl: './login.html',
  styleUrl: '../../shared/auth/auth-form.scss'
})
export class Login {

  private fb = inject(FormBuilder);
  private authService = inject(AuthService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private readonly avisos = inject(Notificaciones);
  private readonly destroyRef = inject(DestroyRef);

  enviando = signal(false);

  // Formulario
  formulario = this.fb.nonNullable.group({
    nombreUsuario: [
      '',
      [
        Validators.required,
        Validators.maxLength(50)
      ]
    ],
    password: [
      '',
      [
        Validators.required
      ]
    ]
  });

  iniciarSesion(): void {
    if (this.formulario.invalid) {
      this.formulario.markAllAsTouched();
      return;
    }

    this.enviando.set(true);
    this.avisos.cerrar('login');
    this.authService.login(this.formulario.getRawValue()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {

        this.enviando.set(false);

        // Volver a la página que intentaba visitar el usuario
        const returnUrl = this.route.snapshot
          .queryParamMap.get('returnUrl');

        const destino =
          returnUrl?.startsWith('/') &&
          !returnUrl.startsWith('//')
            ? returnUrl
            : '/';

        this.avisos.mostrar('login', 'exito', 'Has iniciado sesión.');
        this.router.navigateByUrl(destino);

      },

      error: (error: HttpErrorResponse) => {
        this.enviando.set(false);

        this.avisos.mostrar('login', 'error', error.status === 401
          ? 'Nombre de usuario o contraseña incorrectos.'
          : 'No se pudo iniciar sesión. Inténtalo de nuevo.');
      }
    });

  }

}
