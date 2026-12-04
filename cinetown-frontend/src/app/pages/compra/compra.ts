import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  linkedSignal,
  viewChild,
} from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormField, email, form, readonly, required, submit } from '@angular/forms/signals';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { LucideArrowLeft, LucideCalendarDays, LucideCheck } from '@lucide/angular';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { catchError, distinctUntilChanged, firstValueFrom, map, of, startWith, switchMap } from 'rxjs';
import { SesionConButacas } from '../../models/sesion.model';
import { CompraResponse, CompraService } from '../../services/compraService';
import { Notificaciones } from '../../services/notificaciones';
import { SesionService } from '../../services/sesionService';
import { EntradaMotion } from '../../shared/entrada-motion';

const MAX_ENTRADAS_POR_COMPRA = 10;

@Component({
  selector: 'app-compra',
  imports: [FormField, RouterLink, LucideArrowLeft, LucideCalendarDays, LucideCheck, EntradaMotion],
  templateUrl: './compra.html',
  styleUrl: './compra.scss',
})
export class Compra {
  private readonly route = inject(ActivatedRoute);
  private readonly sesionService = inject(SesionService);
  private readonly compraService = inject(CompraService);
  private readonly avisos = inject(Notificaciones);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly tituloCompra = viewChild.required<ElementRef<HTMLHeadingElement>>('tituloCompra');
  private readonly formatoPrecio = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });
  private readonly formatoFecha = new Intl.DateTimeFormat('es-ES', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  private readonly idSesion = this.route.paramMap.pipe(
    map((params) => Number(params.get('id'))),
    distinctUntilChanged(),
  );

  private readonly sesionConsultada = toSignal(
    this.idSesion.pipe(
      switchMap((id) => {
        if (!Number.isInteger(id) || id < 1) return of(null);
        return this.sesionService.consultarSesionPorId(id).pipe(
          startWith(undefined),
          catchError(() => of(null)),
        );
      }),
    ),
  );

  private readonly sesionActualizada = linkedSignal({
    source: this.sesionConsultada,
    computation: (): SesionConButacas | undefined => undefined,
  });
  protected readonly sesion = computed(() => this.sesionActualizada() ?? this.sesionConsultada());
  protected readonly cargandoSesion = computed(() => this.sesion() === undefined);
  protected readonly actualizacionButacas = linkedSignal({
    source: this.sesionConsultada,
    computation: (): 'completa' | 'cargando' | 'error' => 'completa',
  });
  protected readonly maxEntradas = computed(() =>
    Math.max(0, Math.min(MAX_ENTRADAS_POR_COMPRA, this.sesion()?.asientosLibres ?? 0)),
  );
  protected readonly limiteEntradas = computed(() => {
    const plazas = this.maxEntradas();
    return plazas === 1 ? 'Elige la butaca disponible.' : `Elige hasta ${plazas} butacas.`;
  });

  protected readonly numerosButacas = computed(() =>
    Array.from({ length: this.sesion()?.capacidad ?? 0 }, (_, indice) => indice + 1),
  );
  protected readonly ocupadas = computed(() => new Set(this.sesion()?.butacasOcupadas));
  protected readonly butacasElegidas = linkedSignal({
    source: this.sesion,
    computation: (sesion, anterior): number[] => {
      if (!sesion || anterior?.source?.id !== sesion.id) return [];
      const ocupadas = new Set(sesion.butacasOcupadas);
      return anterior.value
        .filter((numero) => numero <= sesion.capacidad && !ocupadas.has(numero))
        .slice(0, sesion.asientosLibres);
    },
  });
  protected readonly cantidad = computed(() => this.butacasElegidas().length);
  protected readonly compraRealizada = linkedSignal({
    source: this.sesionConsultada,
    computation: (): CompraResponse | null => null,
  });
  protected readonly correoConfirmacion = linkedSignal({ source: this.sesionConsultada, computation: () => '' });

  private readonly datos = linkedSignal({ source: this.sesionConsultada, computation: () => ({ email: '' }) });
  protected readonly formulario = form(this.datos, (campos) => {
    required(campos.email, { message: 'Introduce tu correo electrónico.' });
    email(campos.email, { message: 'Introduce un correo electrónico válido.' });
    readonly(campos.email, { when: () => this.enviando() });
  });
  protected readonly enviando = computed(() => this.formulario().submitting());
  protected readonly puedeConfirmar = computed(() =>
    this.cantidad() > 0 && !this.enviando() && this.actualizacionButacas() === 'completa',
  );
  protected readonly errorCorreo = computed(() => {
    const correo = this.formulario.email();
    return correo.touched() ? correo.errors()[0]?.message : undefined;
  });

  private readonly precio = computed(() => {
    const sesion = this.sesion();
    return sesion?.precioEntrada ?? sesion?.precioBase ?? 0;
  });
  protected readonly precioUnitario = computed(() => this.formatearPrecio(this.precio()));
  protected readonly totalLegible = computed(() => this.formatearPrecio(this.precio() * this.cantidad()));
  protected readonly fechaLegible = computed(() => {
    const inicio = this.sesion()?.fechaHoraInicio;
    if (!inicio) return '';
    const fecha = this.formatoFecha.format(new Date(inicio));
    return `${fecha.charAt(0).toLocaleUpperCase('es-ES')}${fecha.slice(1)} a las ${inicio.slice(11, 16)}`;
  });

  protected formatearPrecio(total: number): string {
    return this.formatoPrecio.format(total);
  }

  protected alternarButaca(numero: number): void {
    if (this.enviando() || this.actualizacionButacas() !== 'completa' || this.ocupadas().has(numero)) return;
    const elegidas = this.butacasElegidas();
    if (elegidas.includes(numero)) {
      this.butacasElegidas.set(elegidas.filter((elegida) => elegida !== numero));
    } else if (elegidas.length < this.maxEntradas()) {
      this.butacasElegidas.set([...elegidas, numero].sort((a, b) => a - b));
    }
  }

  protected async actualizarButacas(): Promise<void> {
    const sesion = this.sesionConsultada();
    if (!sesion || this.actualizacionButacas() === 'cargando') return;

    this.actualizacionButacas.set('cargando');
    try {
      const actualizada = await firstValueFrom(
        this.sesionService.consultarSesionPorId(sesion.id).pipe(takeUntilDestroyed(this.destroyRef)),
      );
      if (this.sesionConsultada() !== sesion) return;
      this.sesionActualizada.set(actualizada);
      this.actualizacionButacas.set('completa');
    } catch {
      if (!this.destroyRef.destroyed && this.sesionConsultada() === sesion) {
        this.actualizacionButacas.set('error');
      }
    }
  }

  protected async confirmarCompra(evento: Event, correo: HTMLInputElement): Promise<void> {
    evento.preventDefault();
    const sesion = this.sesion();
    const sesionConsultada = this.sesionConsultada();
    if (!sesion || !this.puedeConfirmar() || this.compraRealizada()) return;

    await submit(this.formulario, async () => {
      const claveAviso = `compra-${sesion.id}`;
      const butacas = this.butacasElegidas();
      const email = this.datos().email.trim();
      this.avisos.cerrar(claveAviso);
      try {
        const compra = await firstValueFrom(
          this.compraService.comprarEntradas({
            sesionId: sesion.id,
            numEntradas: butacas.length,
            email,
            butacas,
          }).pipe(takeUntilDestroyed(this.destroyRef)),
        );

        if (this.sesionConsultada() !== sesionConsultada) return;
        this.correoConfirmacion.set(email);
        this.compraRealizada.set(compra);
        afterNextRender({ write: () => this.tituloCompra().nativeElement.focus() }, { injector: this.injector });
      } catch (error) {
        if (this.destroyRef.destroyed || this.sesionConsultada() !== sesionConsultada) return;
        const detalle: unknown = error instanceof HttpErrorResponse ? error.error?.detail : undefined;
        this.avisos.mostrar(claveAviso, 'error',
          typeof detalle === 'string' && detalle
            ? detalle
            : 'No se pudo completar la compra. Inténtalo de nuevo.',
        );
        if (error instanceof HttpErrorResponse && (error.status === 409 || error.status === 422)) {
          await this.actualizarButacas();
        }
      }
    });

    if (correo.isConnected && this.errorCorreo()) correo.focus();
  }
}
