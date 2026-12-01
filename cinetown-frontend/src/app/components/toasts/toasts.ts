import {
  afterNextRender, afterRenderEffect, Component, DOCUMENT, effect, ElementRef, inject, input, signal, viewChildren,
} from '@angular/core';
import { LucideCircleAlert, LucideCircleCheck, LucideX } from '@lucide/angular';
import { Notificaciones } from '../../services/notificaciones';

@Component({
  imports: [LucideCircleAlert, LucideCircleCheck, LucideX],
  selector: 'app-toasts',
  styleUrl: './toasts.scss',
  templateUrl: './toasts.html',
  host: { '(document:visibilitychange)': 'actualizarVisibilidad()' },
})
export class Toasts {
  protected readonly avisos = inject(Notificaciones);
  private readonly documento = inject(DOCUMENT);
  private readonly activo = signal(false);
  private readonly oculto = signal(false);
  protected readonly punteroDentro = signal(false);
  protected readonly focoDentro = signal(false);
  private focoAnterior: HTMLElement | null = null;
  private readonly tarjetas = viewChildren<ElementRef<HTMLLIElement>>('tarjeta');
  readonly enDialogo = input(false);

  constructor() {
    afterNextRender(() => {
      this.actualizarVisibilidad();
      this.activo.set(true);
    });

    afterRenderEffect({
      write: () => {
        if (this.enDialogo()) {
          this.tarjetas().at(-1)?.nativeElement.scrollIntoView({ block: 'nearest', behavior: 'instant' });
        }
      },
    });

    effect(onCleanup => {
      if (!this.activo() || this.oculto() || this.punteroDentro() || this.focoDentro()) return;

      const temporizadores = this.avisos.visibles()
        .filter(aviso => aviso.tipo === 'exito')
        .map(aviso => setTimeout(() => this.avisos.cerrar(aviso.clave), 5000));
      onCleanup(() => temporizadores.forEach(temporizador => clearTimeout(temporizador)));
    });
  }

  protected actualizarVisibilidad(): void {
    this.oculto.set(this.documento.hidden);
  }

  protected entrarConFoco(evento: FocusEvent): void {
    const anterior = evento.relatedTarget;
    if (anterior instanceof HTMLElement && !(evento.currentTarget as HTMLElement).contains(anterior)) {
      this.focoAnterior = anterior;
    }
    this.focoDentro.set(true);
  }

  protected salirConFoco(evento: FocusEvent): void {
    const lista = evento.currentTarget as HTMLElement;
    this.focoDentro.set(lista.contains(evento.relatedTarget as Node | null));
  }

  protected cerrar(clave: string, evento: MouseEvent): void {
    if (evento.currentTarget === this.documento.activeElement) {
      this.focoAnterior?.focus({ preventScroll: true });
      this.focoDentro.set(false);
    }
    this.avisos.cerrar(clave);
  }
}
