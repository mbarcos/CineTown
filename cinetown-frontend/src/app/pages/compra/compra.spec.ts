import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { SesionConButacas } from '../../models/sesion.model';
import { CompraResponse, CompraService } from '../../services/compraService';
import { SesionService } from '../../services/sesionService';
import { Compra } from './compra';

const sesion: SesionConButacas = {
  id: 42,
  titulo: 'El viaje de Chihiro',
  numeroSala: 4,
  fechaHoraInicio: '2026-11-25T19:00:00',
  fechaHoraFin: '2026-11-25T21:05:00',
  precioBase: 10,
  precioEntrada: 7,
  capacidad: 3,
  asientosLibres: 2,
  butacasOcupadas: [2],
};

function iniciarCompra(
  comprarEntradas: CompraService['comprarEntradas'],
  consultarSesionPorId: SesionService['consultarSesionPorId'] = () => of(sesion),
) {
  TestBed.configureTestingModule({
    imports: [Compra],
    providers: [
      provideRouter([]),
      { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id: '42' })) } },
      { provide: CompraService, useValue: { comprarEntradas } },
      { provide: SesionService, useValue: { consultarSesionPorId } },
    ],
  });
  return TestBed.createComponent(Compra);
}

function butaca(pagina: HTMLElement, numero: number): HTMLButtonElement {
  return pagina.querySelectorAll<HTMLButtonElement>('.butaca')[numero - 1];
}

function introducirCorreo(pagina: HTMLElement): HTMLInputElement {
  const correo = pagina.querySelector<HTMLInputElement>('#correo-compra')!;
  correo.value = 'prueba@example.com';
  correo.dispatchEvent(new Event('input', { bubbles: true }));
  return correo;
}

describe('Compra', () => {
  it('identifica las dos primeras plazas como accesibles y anuncia si están ocupadas', async () => {
    const fixture = iniciarCompra(vi.fn());
    const pagina: HTMLElement = fixture.nativeElement;
    await fixture.whenStable();

    expect(pagina.querySelectorAll('.butaca-accesible')).toHaveLength(2);
    expect(butaca(pagina, 1).getAttribute('aria-label')).toBe('Plaza accesible 1');
    expect(butaca(pagina, 2).getAttribute('aria-label')).toBe('Plaza accesible 2, ocupada');
    expect(butaca(pagina, 3).getAttribute('aria-label')).toBe('Butaca 3');
  });

  it('confirma las butacas elegidas una sola vez y muestra el código y el total', async () => {
    const respuesta = new Subject<CompraResponse>();
    const comprarEntradas = vi.fn(() => respuesta);
    const fixture = iniciarCompra(comprarEntradas);
    const pagina: HTMLElement = fixture.nativeElement;
    await fixture.whenStable();

    expect(butaca(pagina, 2).disabled).toBe(true);
    introducirCorreo(pagina);
    const formulario = pagina.querySelector('form')!;
    formulario.dispatchEvent(new Event('submit', { cancelable: true }));
    expect(comprarEntradas).not.toHaveBeenCalled();

    butaca(pagina, 3).click();
    butaca(pagina, 2).click();
    butaca(pagina, 1).click();
    await fixture.whenStable();
    expect(pagina.querySelector('.total dd')?.textContent).toMatch(/14,00\s€/);

    formulario.dispatchEvent(new Event('submit', { cancelable: true }));
    formulario.dispatchEvent(new Event('submit', { cancelable: true }));
    expect(comprarEntradas).toHaveBeenCalledExactlyOnceWith({
      sesionId: 42,
      numEntradas: 2,
      email: 'prueba@example.com',
      butacas: [1, 3],
    });

    respuesta.next({ codCompra: 'PRUEBA42', numEntradas: 2, precioTotal: 14, butacas: [1, 3] });
    await fixture.whenStable();

    expect(pagina.querySelector('h1')?.textContent).toBe('Compra confirmada');
    expect(pagina.querySelector('.codigo dd')?.textContent).toBe('PRUEBA42');
    expect(pagina.querySelector('.confirmacion')?.textContent).toContain('prueba@example.com');
    expect(pagina.querySelector('.confirmacion .linea-butacas dt')?.textContent).toBe('Butacas');
    expect(pagina.querySelector('.confirmacion .linea-butacas dd')?.textContent).toBe('1, 3');
  });

  it.each([409, 422])('actualiza las butacas al recibir un %i y conserva la selección disponible', async (status) => {
    const comprarEntradas = vi.fn<CompraService['comprarEntradas']>()
      .mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status })))
      .mockReturnValueOnce(of({ codCompra: 'PRUEBA42', numEntradas: 1, precioTotal: 7, butacas: [3] }));
    const consultarSesionPorId = vi.fn<SesionService['consultarSesionPorId']>()
      .mockReturnValueOnce(of(sesion))
      .mockReturnValueOnce(of({ ...sesion, asientosLibres: 1, butacasOcupadas: [1, 2] }));
    const fixture = iniciarCompra(comprarEntradas, consultarSesionPorId);
    const pagina: HTMLElement = fixture.nativeElement;
    await fixture.whenStable();

    butaca(pagina, 1).click();
    butaca(pagina, 3).click();
    const correo = introducirCorreo(pagina);
    const formulario = pagina.querySelector('form')!;
    formulario.dispatchEvent(new Event('submit', { cancelable: true }));
    await fixture.whenStable();

    expect(consultarSesionPorId).toHaveBeenCalledTimes(2);
    expect(butaca(pagina, 1).disabled).toBe(true);
    expect(butaca(pagina, 3).getAttribute('aria-pressed')).toBe('true');
    expect(correo.value).toBe('prueba@example.com');
    expect(pagina.querySelector('.total dd')?.textContent).toMatch(/7,00\s€/);

    formulario.dispatchEvent(new Event('submit', { cancelable: true }));
    await fixture.whenStable();
    expect(comprarEntradas).toHaveBeenLastCalledWith({
      sesionId: 42,
      numEntradas: 1,
      email: 'prueba@example.com',
      butacas: [3],
    });
  });

  it('permite modificar la selección con un máximo de diez butacas', async () => {
    const fixture = iniciarCompra(vi.fn(), () => of({ ...sesion, capacidad: 12, asientosLibres: 11 }));
    const pagina: HTMLElement = fixture.nativeElement;
    await fixture.whenStable();

    for (let numero = 3; numero <= 12; numero++) {
      butaca(pagina, numero).click();
    }
    await fixture.whenStable();
    expect(butaca(pagina, 1).getAttribute('aria-disabled')).toBe('true');
    butaca(pagina, 1).click();
    await fixture.whenStable();
    expect(pagina.querySelectorAll('.butaca[aria-pressed="true"]')).toHaveLength(10);

    butaca(pagina, 3).click();
    butaca(pagina, 1).click();
    await fixture.whenStable();
    expect(butaca(pagina, 3).getAttribute('aria-pressed')).toBe('false');
    expect(butaca(pagina, 1).getAttribute('aria-pressed')).toBe('true');
  });
});
