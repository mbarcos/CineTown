import { ChangeDetectionStrategy, Component, input, ViewEncapsulation } from '@angular/core';

interface ColumnaTabla {
  titulo: string;
  alineacion?: 'derecha' | 'acciones';
}

@Component({
  selector: 'app-tabla-registros',
  templateUrl: './tabla-registros.html',
  styleUrl: './tabla-registros.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  host: {
    role: 'region',
    '[attr.aria-label]': 'region() ?? etiqueta()',
    tabindex: '0',
  },
})
export class TablaRegistros {
  readonly etiqueta = input.required<string>();
  readonly region = input<string>();
  readonly columnas = input.required<readonly ColumnaTabla[]>();
}
