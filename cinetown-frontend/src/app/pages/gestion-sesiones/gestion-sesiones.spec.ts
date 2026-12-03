import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, Subject } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { SesionGestion } from '../../models/sesion.model';
import { Notificaciones } from '../../services/notificaciones';
import { PeliculaService } from '../../services/peliculaService';
import { SesionService } from '../../services/sesionService';
import { GestionSesiones } from './gestion-sesiones';

describe('Gestión de sesiones', () => {
  it.each([false, true])('confirma el borrado una vez y refleja su resultado (conflicto: %s)', async (conflicto) => {
    const sesion: SesionGestion = {
      id: 42, peliculaId: 7, titulo: 'La llegada', salaId: 3, numeroSala: 2,
      fechaHoraInicio: '2030-05-01T19:00:00', fechaHoraFin: '2030-05-01T21:00:00',
      precioBase: 8, capacidad: 80, asientosLibres: 79,
    };
    const respuesta = new Subject<void>();
    const eliminarSesion = vi.fn(() => respuesta);
    TestBed.configureTestingModule({
      imports: [GestionSesiones],
      providers: [
        { provide: PeliculaService, useValue: {
          getPeliculasParaGestion: () => of([{ id: 7, titulo: 'La llegada', activo: true }]),
        } },
        { provide: SesionService, useValue: {
          consultarSalas: () => of([{ id: 3, numero: 2, capacidad: 80 }]),
          consultarSesionesParaGestion: () => of([sesion]),
          eliminarSesion,
        } },
      ],
    });

    const fixture = TestBed.createComponent(GestionSesiones);
    fixture.componentInstance.fechaListado.set('2030-05-01');
    const pagina: HTMLElement = fixture.nativeElement;
    await fixture.whenStable();
    const dialogo = pagina.querySelector<HTMLDialogElement>('.confirmacion-eliminar')!;
    // jsdom no implementa showModal() ni close().
    dialogo.showModal ??= () => { dialogo.open = true; };
    dialogo.close ??= () => { dialogo.open = false; };
    const eliminar = pagina.querySelector<HTMLButtonElement>('.accion-eliminar')!;

    eliminar.click();
    await fixture.whenStable();
    expect(dialogo.open).toBe(true);
    dialogo.querySelector<HTMLButtonElement>('button[autofocus]')!.click();
    expect(dialogo.open).toBe(false);
    expect(eliminarSesion).not.toHaveBeenCalled();

    eliminar.click();
    await fixture.whenStable();
    const confirmar = dialogo.querySelector<HTMLButtonElement>('.vidrio-primario')!;
    confirmar.click();
    confirmar.click();
    expect(eliminarSesion).toHaveBeenCalledExactlyOnceWith(42);
    expect(pagina.contains(eliminar)).toBe(true);

    if (conflicto) {
      respuesta.error(new HttpErrorResponse({
        status: 409,
        error: { detail: 'No se puede eliminar la sesión porque tiene compras activas.' },
      }));
      await fixture.whenStable();
      expect(dialogo.open).toBe(true);
      expect(dialogo.querySelector('[role="alert"]')?.textContent).toContain('tiene compras activas');
      expect(pagina.contains(eliminar)).toBe(true);
    } else {
      respuesta.next();
      await fixture.whenStable();
      expect(dialogo.open).toBe(false);
      expect(pagina.contains(eliminar)).toBe(false);
      expect(document.activeElement).toBe(pagina.querySelector('#titulo-agenda'));
    }
  });

  it('combina los filtros de fecha y película usando las películas de la agenda', async () => {
    const sesion: SesionGestion = {
      id: 1, peliculaId: 7, titulo: 'La llegada', salaId: 3, numeroSala: 2,
      fechaHoraInicio: '2030-05-01T19:00:00', fechaHoraFin: '2030-05-01T21:00:00',
      precioBase: 8, capacidad: 80, asientosLibres: 79,
    };
    const consultarSesionesParaGestion = vi.fn(() => of([
      sesion,
      { ...sesion, id: 2, peliculaId: 8, titulo: 'Dune' },
      { ...sesion, id: 3, fechaHoraInicio: '2030-05-02T19:00:00', fechaHoraFin: '2030-05-02T21:00:00' },
    ]));
    TestBed.configureTestingModule({
      imports: [GestionSesiones],
      providers: [
        { provide: PeliculaService, useValue: {
          getPeliculasParaGestion: () => of([{ id: 7, titulo: 'La llegada', activo: true }]),
        } },
        { provide: SesionService, useValue: {
          consultarSalas: () => of([{ id: 3, numero: 2, capacidad: 80 }]),
          consultarSesionesParaGestion,
        } },
      ],
    });

    const fixture = TestBed.createComponent(GestionSesiones);
    const pagina: HTMLElement = fixture.nativeElement;
    await fixture.whenStable();
    const fecha = pagina.querySelector<HTMLInputElement>('#agenda-fecha')!;
    const filtro = pagina.querySelector<HTMLSelectElement>('#agenda-pelicula')!;
    const titulosVisibles = () => Array.from(pagina.querySelectorAll('.agenda tbody h3'), h3 => h3.textContent);

    fecha.value = '2030-05-01';
    fecha.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(titulosVisibles()).toEqual(['La llegada', 'Dune']);
    expect(Array.from(filtro.options, opcion => opcion.text)).toEqual(['Todas las películas', 'Dune', 'La llegada']);

    filtro.value = '8';
    filtro.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(titulosVisibles()).toEqual(['Dune']);

    fecha.value = '2030-05-02';
    fecha.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(filtro.value).toBe('8');
    expect(pagina.querySelector('.agenda .estado')?.textContent).toContain('No hay sesiones de esta película');

    filtro.value = '';
    filtro.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(titulosVisibles()).toEqual(['La llegada']);

    filtro.value = '7';
    filtro.dispatchEvent(new Event('change'));
    pagina.querySelector<HTMLButtonElement>('.quitar-fecha')!.click();
    await fixture.whenStable();
    expect(fecha.value).toBe('');
    expect(filtro.value).toBe('7');
    expect(titulosVisibles()).toEqual(['La llegada', 'La llegada']);
    expect(Array.from(pagina.querySelectorAll<HTMLTimeElement>('.dia-sesion'), dia => dia.dateTime))
      .toEqual(['2030-05-01', '2030-05-02']);
    expect(consultarSesionesParaGestion).toHaveBeenCalledTimes(1);
  });

  it.each([false, true])('guarda una sesión una sola vez (edición: %s)', async (editar) => {
    const respuesta = new Subject<void>();
    const programarSesion = vi.fn(() => respuesta);
    const modificarSesion = vi.fn(() => respuesta);
    const agenda = vi.fn(() => of([]));

    TestBed.configureTestingModule({
      imports: [GestionSesiones],
      providers: [
        { provide: PeliculaService, useValue: {
          getPeliculasParaGestion: () => of([{ id: 7, titulo: 'La llegada', activo: true }]),
        } },
        { provide: SesionService, useValue: {
          consultarSalas: () => of([{ id: 3, numero: 2, capacidad: 80 }]),
          consultarSesionesParaGestion: agenda,
          programarSesion,
          modificarSesion,
        } },
      ],
    });

    const fixture = TestBed.createComponent(GestionSesiones);
    const pagina: HTMLElement = fixture.nativeElement;
    await fixture.whenStable();
    const fecha = pagina.querySelector<HTMLInputElement>('#sesion-fecha')!.value;

    if (editar) {
      fixture.componentInstance.sesiones.set([{
        id: 42, peliculaId: 7, titulo: 'La llegada', salaId: 3, numeroSala: 2,
        fechaHoraInicio: `${fecha}T19:00:00`, fechaHoraFin: `${fecha}T21:00:00`,
        precioBase: 8, capacidad: 80, asientosLibres: 79,
      }]);
      fixture.componentInstance.fechaListado.set(fecha);
      await fixture.whenStable();
      pagina.querySelector<HTMLButtonElement>('.boton-editar')!.click();
      await fixture.whenStable();
    }

    const guardar = pagina.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    guardar.click();
    guardar.click();

    const datos = {
      peliculaId: 7, salaId: 3, fechaHoraInicio: `${fecha}T${editar ? '19:00' : '16:00'}:00`,
      precioBase: editar ? 8 : 8.9,
    };
    if (editar) {
      expect(modificarSesion).toHaveBeenCalledExactlyOnceWith(42, datos);
      expect(programarSesion).not.toHaveBeenCalled();
    } else {
      expect(programarSesion).toHaveBeenCalledExactlyOnceWith(datos);
      expect(modificarSesion).not.toHaveBeenCalled();
    }

    respuesta.next();
    await fixture.whenStable();
    expect(agenda).toHaveBeenCalledTimes(2);
    expect(TestBed.inject(Notificaciones).visibles()).toMatchObject([{
      tipo: 'exito',
      mensaje: editar ? 'Cambios guardados.' : 'Sesión programada.',
    }]);
    expect(pagina.querySelector<HTMLInputElement>('#agenda-fecha')?.value).toBe(fecha);
  });
});
