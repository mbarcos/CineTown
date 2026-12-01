import { Service, signal } from '@angular/core';

interface Notificacion {
  id: number;
  clave: string;
  tipo: 'exito' | 'error';
  mensaje: string;
}

@Service()
export class Notificaciones {
  private readonly lista = signal<Notificacion[]>([]);
  private siguienteId = 0;
  readonly visibles = this.lista.asReadonly();

  mostrar(clave: string, tipo: Notificacion['tipo'], mensaje: string): void {
    const actuales = this.lista();
    const anterior = actuales.find(aviso => aviso.clave === clave);
    if (anterior?.tipo === tipo && anterior.mensaje === mensaje) return;

    this.lista.set([
      ...actuales.filter(aviso => aviso.clave !== clave),
      { id: ++this.siguienteId, clave, tipo, mensaje },
    ].slice(-3));
  }

  cerrar(clave: string): void {
    const actuales = this.lista();
    if (actuales.some(aviso => aviso.clave === clave)) {
      this.lista.set(actuales.filter(aviso => aviso.clave !== clave));
    }
  }
}
