import { afterNextRender, DOCUMENT, inject, Service, signal } from '@angular/core';

type Esquema = 'dark' | 'light';

@Service()
export class Tema {
  private readonly documento = inject(DOCUMENT);
  private readonly esquema = signal<Esquema>('dark');
  readonly actual = this.esquema.asReadonly();

  constructor() {
    afterNextRender(() => {
      // index.html restaura la preferencia antes del primer pintado.
      const temaInicial = this.documento.documentElement.dataset['theme'];
      this.esquema.set(temaInicial === 'light' ? 'light' : 'dark');
    });
  }

  alternar(): void {
    const siguiente = this.esquema() === 'dark' ? 'light' : 'dark';
    this.documento.documentElement.dataset['theme'] = siguiente;
    this.esquema.set(siguiente);

    try {
      this.documento.defaultView?.localStorage.setItem('cinetown_theme', siguiente);
    } catch {
      // El cambio sigue disponible en esta página si falla el almacenamiento.
    }
  }
}
