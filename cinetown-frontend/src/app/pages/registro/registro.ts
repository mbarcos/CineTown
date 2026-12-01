import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../services/authService';
import { Notificaciones } from '../../services/notificaciones';
import { passwordsIguales } from '../../shared/validadores/passwords-iguales.validator';

@Component({
  selector: 'app-registro',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './registro.html',
  styleUrl: '../../shared/auth/auth-form.scss',
})
export class RegistroComponent {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly avisos = inject(Notificaciones);
  private readonly destroyRef = inject(DestroyRef);

  readonly enviando = signal(false);

  // Mismas restricciones que RegistroRequest del backend
  readonly formulario = this.fb.nonNullable.group(
    {
      nombreUsuario: ['', [Validators.required, Validators.maxLength(50)]],
      password: ['', [Validators.required, Validators.minLength(8)]],
      confirmarPassword: ['', Validators.required],
    },
    { validators: passwordsIguales('password', 'confirmarPassword') },
  );

  registrarse(): void {
    if (this.formulario.invalid) {
      this.formulario.markAllAsTouched();
      return;
    }

    this.enviando.set(true);
    this.avisos.cerrar('registro');

    // confirmarPassword es solo de interfaz: no se envía al backend
    const { nombreUsuario, password } = this.formulario.getRawValue();

    this.authService.registrar({ nombreUsuario, password }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.avisos.mostrar('registro', 'exito', 'Tu cuenta se ha creado.');
        void this.router.navigate(['/']);
      },
      error: (err: HttpErrorResponse) => {
        this.avisos.mostrar('registro', 'error', this.extraerMensaje(err));
        this.enviando.set(false);
      },
    });
  }

  private extraerMensaje(err: HttpErrorResponse): string {
    const mensaje: unknown = err.error?.error;
    return typeof mensaje === 'string' && mensaje.trim()
      ? mensaje
      : 'No se pudo completar el registro. Inténtalo de nuevo.';
  }
}
