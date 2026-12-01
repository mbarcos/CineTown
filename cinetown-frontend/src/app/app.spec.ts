import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { App } from './app';
import { Toasts } from './components/toasts/toasts';
import { Notificaciones } from './services/notificaciones';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter([])],
    })
      .compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('should render the router outlet', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('router-outlet')).toBeTruthy();
  });

  it('anuncia un error una sola vez y permite cerrar el toast', async () => {
    const fixture = TestBed.createComponent(App);
    const notificaciones = TestBed.inject(Notificaciones);
    const app: HTMLElement = fixture.nativeElement;
    await fixture.whenStable();

    notificaciones.mostrar('compra', 'error', 'No se pudo completar la compra.');
    notificaciones.mostrar('compra', 'error', 'No se pudo completar la compra.');
    await fixture.whenStable();

    const region = app.querySelector('app-toasts [role="alert"]');
    expect(region?.textContent?.trim()).toBe('No se pudo completar la compra.');
    expect(app.querySelectorAll('app-toasts button')).toHaveLength(1);
    app.querySelector<HTMLButtonElement>('app-toasts button')!.click();
    await fixture.whenStable();

    expect(region?.textContent?.trim()).toBe('');
    expect(notificaciones.visibles()).toHaveLength(0);
  });
});

it('desplaza el diálogo para mostrar el toast al renderizarlo', async () => {
  const fixture = TestBed.createComponent(Toasts);
  fixture.componentRef.setInput('enDialogo', true);
  await fixture.whenStable();

  const prototipo = HTMLLIElement.prototype;
  const anterior = Object.getOwnPropertyDescriptor(prototipo, 'scrollIntoView');
  const desplazar = vi.fn();
  Object.defineProperty(prototipo, 'scrollIntoView', { configurable: true, value: desplazar });
  try {
    TestBed.inject(Notificaciones).mostrar('sesion', 'error', 'Elige otra hora o sala.');
    await fixture.whenStable();

    expect(desplazar).toHaveBeenCalledExactlyOnceWith({ block: 'nearest', behavior: 'instant' });
  } finally {
    if (anterior) Object.defineProperty(prototipo, 'scrollIntoView', anterior);
    else Reflect.deleteProperty(prototipo, 'scrollIntoView');
  }
});
