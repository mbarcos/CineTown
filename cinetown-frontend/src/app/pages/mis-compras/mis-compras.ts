import { afterNextRender, Component, computed, DestroyRef, ElementRef, inject, Injector, signal, viewChild, viewChildren } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { LucideArrowLeft, LucideArrowRight, LucideSearch } from '@lucide/angular';
import { firstValueFrom, Subscription, switchMap, timer } from 'rxjs';
import { AuthService } from '../../services/authService';
import { CompraResumen, CompraService, FiltrosCompras } from '../../services/compraService';
import { Notificaciones } from '../../services/notificaciones';

import { TablaRegistros } from '../../components/tabla-registros/tabla-registros';
import { Selector } from '../../components/selector/selector';

const SIN_FILTROS: FiltrosCompras = { codigo: '', fecha: '', estado: null };

@Component({
  selector: 'app-mis-compras', standalone: true,
  imports: [TablaRegistros, Selector, LucideArrowLeft, LucideArrowRight, LucideSearch],
  templateUrl: './mis-compras.html', styleUrl: './mis-compras.scss',
})
export class MisCompras {
  private readonly comprasApi = inject(CompraService);
  private readonly avisos = inject(Notificaciones);
  private readonly destroyRef = inject(DestroyRef);
  private readonly auth = inject(AuthService);
  private readonly injector = inject(Injector);
  private readonly encabezado = viewChild.required<ElementRef<HTMLHeadingElement>>('encabezado');
  private readonly conservar = viewChild<ElementRef<HTMLButtonElement>>('conservar');
  private readonly titulosCompras = viewChildren<ElementRef<HTMLHeadingElement>>('tituloCompra');
  private readonly tamanoPagina = 10;
  private readonly formatoFecha = new Intl.DateTimeFormat('es-ES', {
    weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
  });
  private readonly formatoPrecio = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });
  private origenCancelacion: HTMLButtonElement | undefined;
  private consulta?: Subscription;
  readonly filtros = signal<FiltrosCompras>(SIN_FILTROS);
  readonly hayFiltros = computed(() => {
    const { codigo, fecha, estado } = this.filtros();
    return !!codigo.trim() || !!fecha || estado !== null;
  });
  readonly compras = signal<CompraResumen[]>([]);
  readonly pagina = signal(0);
  readonly totalPaginas = signal(0);
  readonly totalCompras = signal(0);
  readonly cargando = signal(true);
  readonly error = signal('');
  readonly compraPendiente = signal<string | null>(null);
  readonly compraCancelando = signal<string | null>(null);
  readonly puedeCancelar = computed(() => this.auth.tieneAlgunRol(['CLIENTE', 'ADMIN', 'TAQUILLA']));
  readonly titulo = computed(() => this.auth.tieneAlgunRol(['ADMIN', 'TAQUILLA']) ? 'Compras' : 'Mis compras');
  readonly esPersonal = computed(() => this.auth.tieneAlgunRol(['ADMIN', 'TAQUILLA']));

  constructor() {
    this.destroyRef.onDestroy(() => this.consulta?.unsubscribe());
    this.cargarCompras();
  }

  cargarCompras(mostrarCarga = true, demorarBusqueda = false): void {
    this.consulta?.unsubscribe();
    if (mostrarCarga) this.cargando.set(true);
    this.error.set('');
    const buscar = () => this.comprasApi.consultarCompras(this.pagina(), this.tamanoPagina, this.filtros());
    const peticion = demorarBusqueda ? timer(250).pipe(switchMap(buscar)) : buscar();
    this.consulta = peticion.subscribe({
      next: resultado => {
        const ultimaPagina = Math.max(0, resultado.totalPages - 1);
        if (this.pagina() > ultimaPagina) {
          this.pagina.set(ultimaPagina);
          this.cargarCompras();
          return;
        }
        this.compras.set(resultado.content);
        this.totalPaginas.set(resultado.totalPages);
        this.totalCompras.set(resultado.totalElements);
        this.cargando.set(false);
      },
      error: error => {
        if (mostrarCarga) this.compras.set([]);
        this.error.set(this.mensajeDeError(error));
        this.cargando.set(false);
      },
    });
  }

  actualizarFiltros(cambios: Partial<FiltrosCompras>, demorarBusqueda = false): void {
    this.filtros.update(filtros => ({ ...filtros, ...cambios }));
    this.pagina.set(0);
    this.limpiarConfirmacion();
    this.cargarCompras(true, demorarBusqueda);
  }

  limpiarFiltros(): void {
    this.actualizarFiltros(SIN_FILTROS);
  }

  cambiarPagina(delta: number): void {
    const nuevaPagina = this.pagina() + delta;
    if (this.cargando() || this.compraCancelando() || nuevaPagina < 0 || nuevaPagina >= this.totalPaginas()) return;
    this.pagina.set(nuevaPagina);
    this.limpiarConfirmacion();
    this.encabezado().nativeElement.focus({ preventScroll: true });
    this.cargarCompras();
  }

  reintentarCarga(): void {
    this.encabezado().nativeElement.focus({ preventScroll: true });
    this.cargarCompras();
  }

  pedirCancelacion(codigo: string, origen: HTMLButtonElement): void {
    if (this.compraCancelando()) return;
    if (this.compraPendiente() === codigo) {
      this.conservarCompra();
      return;
    }
    this.limpiarConfirmacion();
    this.origenCancelacion = origen;
    this.compraPendiente.set(codigo);
    afterNextRender(() => this.conservar()?.nativeElement.focus(), { injector: this.injector });
  }

  conservarCompra(): void {
    if (this.compraCancelando()) return;
    const origen = this.origenCancelacion;
    this.limpiarConfirmacion();
    if (origen?.isConnected) origen.focus();
    else this.encabezado().nativeElement.focus();
  }

  private limpiarConfirmacion(): void {
    const codigo = this.compraPendiente();
    if (codigo !== null) this.avisos.cerrar(`cancelar-compra-${codigo}`);
    this.compraPendiente.set(null);
    this.origenCancelacion = undefined;
  }

  async cancelarCompra(compra: CompraResumen): Promise<void> {
    if (this.compraCancelando() || this.compraPendiente() !== compra.codCompra) return;
    const claveAviso = `cancelar-compra-${compra.codCompra}`;
    if (!this.esCancelable(compra)) {
      this.avisos.mostrar(claveAviso, 'error', 'Esta compra ya no se puede cancelar.');
      return;
    }
    this.compraCancelando.set(compra.codCompra);
    this.avisos.cerrar(claveAviso);
    try {
      await firstValueFrom(this.comprasApi.cancelarCompra(compra.codCompra).pipe(takeUntilDestroyed(this.destroyRef)));
      if (this.destroyRef.destroyed) return;
      this.limpiarConfirmacion();
      this.compras.update(compras => this.filtros().estado === true
        ? compras.filter(actual => actual.codCompra !== compra.codCompra)
        : compras.map(actual => actual.codCompra === compra.codCompra ? { ...actual, estado: false } : actual));
      this.avisos.mostrar(claveAviso, 'exito', `La compra ${compra.codCompra} se ha cancelado.`);
      afterNextRender(() => {
        const titulo = this.titulosCompras().find(({ nativeElement }) => nativeElement.dataset['compra'] === compra.codCompra);
        (titulo ?? this.encabezado()).nativeElement.focus();
      }, { injector: this.injector });
      this.cargarCompras(false);
    } catch (error) {
      if (!this.destroyRef.destroyed) {
        this.avisos.mostrar(claveAviso, 'error', this.mensajeDeError(error, 'No se pudo cancelar la compra. Inténtalo de nuevo.'));
      }
    } finally { this.compraCancelando.set(null); }
  }

  esCancelable(compra: CompraResumen): boolean {
    const fechaInicio = this.parsearFechaLocal(compra.fechaHoraInicio);
    return this.puedeCancelar() && compra.estado && fechaInicio.getTime() - Date.now() > 60 * 60 * 1000;
  }

  fechaLegible(valor: string): string {
    return this.formatoFecha.format(this.parsearFechaLocal(valor));
  }
  horaLegible(valor: string): string { return valor.slice(11, 16); }
  precioLegible(valor: number): string { return this.formatoPrecio.format(valor); }

  private parsearFechaLocal(valor: string): Date {
    const [fecha, hora = '00:00:00'] = valor.split(/[T ]/);
    const [anio, mes, dia] = fecha.split('-').map(Number);
    const [horas, minutos, segundos = 0] = hora.split(':').map(Number);
    return new Date(anio, mes - 1, dia, horas, minutos, segundos);
  }

  private mensajeDeError(error: unknown, alternativa = 'No se pudieron cargar las compras. Inténtalo de nuevo.'): string {
    if (error instanceof HttpErrorResponse) {
      const cuerpo = error.error as { message?: unknown; detail?: unknown; error?: unknown } | null;
      if (typeof cuerpo?.detail === 'string') return cuerpo.detail;
      if (typeof cuerpo?.message === 'string') return cuerpo.message;
      if (typeof cuerpo?.error === 'string') return cuerpo.error;
      if (error.status === 0) return 'No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.';
    }
    return alternativa;
  }
}
