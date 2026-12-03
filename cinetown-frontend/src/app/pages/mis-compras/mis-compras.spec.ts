import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { of, Subject } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../services/authService';
import { CompraResumen, CompraService } from '../../services/compraService';
import { MisCompras } from './mis-compras';

describe('Mis compras', () => {
  it('combina los filtros en la petición, conserva los criterios al paginar y permite limpiarlos', async () => {
    TestBed.configureTestingModule({
      imports: [MisCompras],
      providers: [provideHttpClient(), provideHttpClientTesting(),
        { provide: AuthService, useValue: { tieneAlgunRol: () => true } }],
    });
    const http = TestBed.inject(HttpTestingController);
    const consulta = () => http.expectOne(req => req.method === 'GET' && req.url.endsWith('/compras'));
    const fixture = TestBed.createComponent(MisCompras);
    fixture.detectChanges();
    const pagina: HTMLElement = fixture.nativeElement;
    const inicial = consulta();
    const codigo = pagina.querySelector<HTMLInputElement>('input[type=search]')!;
    const fecha = pagina.querySelector<HTMLInputElement>('input[type=date]')!;
    const estado = pagina.querySelector<HTMLSelectElement>('select')!;
    codigo.value = ' abc ';
    codigo.dispatchEvent(new Event('input'));
    fecha.value = '2035-02-10';
    fecha.dispatchEvent(new Event('input'));
    expect(inicial.cancelled).toBe(true);
    const anterior = consulta();
    estado.value = 'false';
    estado.dispatchEvent(new Event('change'));
    expect(anterior.cancelled).toBe(true);
    const filtrada = consulta();
    expect(filtrada.request.params.get('codigo')).toBe('abc');
    expect(filtrada.request.params.get('fecha')).toBe('2035-02-10');
    expect(filtrada.request.params.get('estado')).toBe('false');
    filtrada.flush({ content: [{
      codCompra: 'ABC00011', titulo: 'La llegada', fechaCompra: '2035-02-10T12:00:00',
      fechaHoraInicio: '2035-02-20T19:00:00', numeroSala: 2, numEntradas: 1, precioTotal: 8, estado: false,
    }], totalElements: 11, totalPages: 2 });
    await fixture.whenStable();

    pagina.querySelector<HTMLButtonElement>('[aria-label="Página siguiente"]')!.click();
    const siguiente = consulta();
    expect(siguiente.request.params.get('page')).toBe('1');
    expect(siguiente.request.params.get('estado')).toBe('false');
    pagina.querySelector<HTMLButtonElement>('.limpiar-filtros')!.click();
    expect(siguiente.cancelled).toBe(true);
    const limpia = consulta();
    expect(limpia.request.params.keys().sort()).toEqual(['page', 'size']);
    expect(limpia.request.params.get('page')).toBe('0');
    limpia.flush({ content: [], totalElements: 0, totalPages: 0 });
    await fixture.whenStable();
    expect([codigo.value, fecha.value, estado.value]).toEqual(['', '', '']);
    http.verify();
  });

  it('conserva la compra al cerrar la confirmación y solo cancela tras confirmarla', async () => {
    const compra: CompraResumen = {
      codCompra: 'PRUEBA42', titulo: 'La llegada', numeroSala: 2, numEntradas: 1, precioTotal: 8.5,
      fechaHoraInicio: '2099-11-19T19:00:00', fechaCompra: '2099-11-16T10:00:00', estado: true,
    };
    const respuesta = new Subject<void>();
    const cancelarCompra = vi.fn(() => respuesta);
    const consultarCompras = vi.fn()
      .mockReturnValueOnce(of({ content: [compra], totalPages: 1, totalElements: 1 }))
      .mockReturnValueOnce(of({ content: [{ ...compra, estado: false }], totalPages: 1, totalElements: 1 }));

    TestBed.configureTestingModule({
      imports: [MisCompras],
      providers: [
        { provide: AuthService, useValue: { tieneAlgunRol: (roles: string[]) => roles.includes('CLIENTE') } },
        { provide: CompraService, useValue: { consultarCompras, cancelarCompra } },
      ],
    });

    const fixture = TestBed.createComponent(MisCompras);
    const pagina: HTMLElement = fixture.nativeElement;
    await fixture.whenStable();
    const origen = pagina.querySelector<HTMLButtonElement>('.accion-cancelar')!;
    origen.click();
    await fixture.whenStable();

    const conservar = pagina.querySelector<HTMLButtonElement>('.confirmacion button')!;
    expect(document.activeElement).toBe(conservar);
    conservar.click();
    await fixture.whenStable();
    expect(pagina.querySelector('.confirmacion')).toBeNull();
    expect(document.activeElement).toBe(origen);
    expect(cancelarCompra).not.toHaveBeenCalled();

    origen.click();
    await fixture.whenStable();
    const confirmar = pagina.querySelector<HTMLButtonElement>('.accion-peligro')!;
    confirmar.click();
    confirmar.click();
    expect(cancelarCompra).toHaveBeenCalledExactlyOnceWith('PRUEBA42');

    respuesta.next();
    await fixture.whenStable();
    expect(consultarCompras).toHaveBeenCalledTimes(2);
    expect(pagina.querySelector('.estado-compra')?.textContent?.trim()).toBe('Cancelada');
    expect(document.activeElement).toBe(pagina.querySelector('[data-compra="PRUEBA42"]'));
  });
});
