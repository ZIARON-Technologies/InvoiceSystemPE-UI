import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { DateRangeValue, DisabledDateRule } from '../../../core/models/date-picker.model';
import { DatePickerComponent } from './date-picker.component';
import { DateRangePickerComponent } from './date-range-picker.component';
import { DateTimePickerComponent } from './date-time-picker.component';
import { MonthPickerComponent } from './month-picker.component';
import { TimePickerComponent } from './time-picker.component';

@Component({
  imports: [
    ReactiveFormsModule,
    DatePickerComponent,
    DateTimePickerComponent,
    TimePickerComponent,
    MonthPickerComponent,
    DateRangePickerComponent,
  ],
  template: `
    <app-date-picker
      id="date"
      [formControl]="date"
      [minDate]="minDate()"
      maxDate="2026-12-31"
      [disabledDates]="blocked"
      [disabledWeekdays]="[0]"
    />
    <app-date-picker id="dateObj" [formControl]="dateObj" valueType="date" />
    <app-date-time-picker id="datetime" [formControl]="datetime" minTime="08:00" />
    <app-time-picker id="time" [formControl]="time" maxTime="18:00" />
    <app-time-picker id="time24" [formControl]="time24" hourCycle="h24" />
    <app-month-picker id="month" [formControl]="month" />
    <app-date-range-picker id="single" [formControl]="single" [maxDays]="10" />
    <app-date-range-picker id="split" layout="split" [formControl]="split" />
    <app-date-range-picker id="clamped" [formControl]="clamped" maxDate="today" />
  `,
})
class HostComponent {
  readonly minDate = signal<string | null>('2026-01-01');
  readonly blocked: DisabledDateRule[] = ['2026-10-30', { from: '2026-11-10', to: '2026-11-12' }];
  readonly date = new FormControl<string | null>(null);
  readonly dateObj = new FormControl<Date | null>(null);
  readonly datetime = new FormControl<string | null>(null);
  readonly time = new FormControl<string | null>(null);
  readonly time24 = new FormControl<string | null>(null);
  readonly month = new FormControl<string | null>(null);
  readonly single = new FormControl<DateRangeValue | null>(null);
  readonly split = new FormControl<DateRangeValue | null>(null);
  readonly clamped = new FormControl<DateRangeValue | null>(null);
}

describe('Selectores de fecha', () => {
  let fixture: ComponentFixture<HostComponent>;
  let host: HostComponent;

  const field = (id: string, index = 0): HTMLInputElement =>
    fixture.nativeElement.querySelectorAll(`#${id} input.ui-input`)[index];

  async function type(id: string, text: string, index = 0): Promise<HTMLInputElement> {
    const el = field(id, index);
    el.value = text;
    el.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    await fixture.whenStable();
    return el;
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [HostComponent] }).compileComponents();
    fixture = TestBed.createComponent(HostComponent);
    host = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('aplica la máscara dd/mm/aaaa y emite yyyy-MM-dd', async () => {
    const el = await type('date', '15102026');
    expect(el.value).toBe('15/10/2026');
    expect(host.date.value).toBe('2026-10-15');
    expect(host.date.errors).toBeNull();
  });

  it('marca formato incompleto sin emitir valor', async () => {
    const el = await type('date', '1510');
    expect(el.value).toBe('15/10');
    expect(host.date.value).toBeNull();
    expect(host.date.hasError('dateFormat')).toBe(true);
  });

  it('rechaza fechas que no existen', async () => {
    await type('date', '31022026');
    expect(host.date.value).toBeNull();
    expect(host.date.hasError('dateInvalid')).toBe(true);
  });

  it('valida fechas bloqueadas, rangos bloqueados y días de la semana', async () => {
    await type('date', '30102026');
    expect(host.date.hasError('dateDisabled')).toBe(true);
    await type('date', '11112026');
    expect(host.date.hasError('dateDisabled')).toBe(true);
    await type('date', '25102026'); // domingo
    expect(host.date.hasError('dateDisabled')).toBe(true);
    await type('date', '26102026');
    expect(host.date.errors).toBeNull();
  });

  it('valida mínimo y máximo y revalida al cambiar el mínimo', async () => {
    await type('date', '01012027');
    expect(host.date.getError('dateMax')).toEqual({ limit: '31/12/2026' });
    await type('date', '15122025');
    expect(host.date.hasError('dateMin')).toBe(true);
    host.minDate.set('2025-12-01');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(host.date.errors).toBeNull();
    expect(host.date.value).toBe('2025-12-15');
  });

  it('muestra el valor del formulario en dd/mm/aaaa', async () => {
    host.date.setValue('2026-03-05');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(field('date').value).toBe('05/03/2026');
    host.date.setValue('2026-10-30');
    expect(host.date.hasError('dateDisabled')).toBe(true);
  });

  it('emite Date con valueType="date"', async () => {
    await type('dateObj', '05032026');
    expect(host.dateObj.value).toEqual(new Date(2026, 2, 5));
  });

  it('fecha y hora: AM/PM, valor ISO en 24 h y hora mínima', async () => {
    const el = await type('datetime', '050320260730a');
    expect(el.value).toBe('05/03/2026 07:30 AM');
    expect(host.datetime.getError('timeMin')).toEqual({ limit: '08:00 AM' });
    await type('datetime', '050320261445');
    expect(field('datetime').value).toBe('05/03/2026 02:45 PM');
    expect(host.datetime.value).toBe('2026-03-05T14:45');
  });

  it('hora 12 h: AM/PM, conversión de 24 h y hora máxima', async () => {
    let el = await type('time', '0930');
    expect(el.value).toBe('09:30');
    expect(host.time.hasError('dateFormat')).toBe(true);
    el = await type('time', '0930p');
    expect(el.value).toBe('09:30 PM');
    expect(host.time.getError('timeMax')).toEqual({ limit: '06:00 PM' });
    el = await type('time', '0015');
    expect(el.value).toBe('12:15 AM');
    expect(host.time.value).toBe('00:15');
    el = await type('time', '1230p');
    expect(host.time.value).toBe('12:30');
    await type('time', '1330a');
    expect(host.time.hasError('dateInvalid')).toBe(true);
  });

  it('hora 24 h: sin AM/PM', async () => {
    const el = await type('time24', '1930');
    expect(el.value).toBe('19:30');
    expect(host.time24.value).toBe('19:30');
    await type('time24', '2500');
    expect(host.time24.hasError('dateInvalid')).toBe(true);
  });

  it('muestra la hora del formulario en 12 h', async () => {
    host.time.setValue('17:05');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(field('time').value).toBe('05:05 PM');
  });

  it('mes: mm/aaaa a yyyy-MM', async () => {
    const el = await type('month', '032026');
    expect(el.value).toBe('03/2026');
    expect(host.month.value).toBe('2026-03');
    await type('month', '132026');
    expect(host.month.hasError('dateInvalid')).toBe(true);
  });

  it('rango en un campo: valor, orden y máximo de días', async () => {
    const el = await type('single', '0110202605102026');
    expect(el.value).toBe('01/10/2026 - 05/10/2026');
    expect(host.single.value).toEqual({ start: '2026-10-01', end: '2026-10-05' });
    await type('single', '0510202601102026');
    expect(host.single.value).toBeNull();
    expect(host.single.hasError('rangeOrder')).toBe(true);
    await type('single', '0110202620102026');
    expect(host.single.hasError('rangeMaxDays')).toBe(true);
  });

  it('rango en dos campos: emite cada extremo y avisa si falta uno', async () => {
    await type('split', '01102026', 0);
    expect(host.split.value).toEqual({ start: '2026-10-01', end: null });
    expect(host.split.hasError('rangeIncomplete')).toBe(true);
    await type('split', '10102026', 1);
    expect(host.split.value).toEqual({ start: '2026-10-01', end: '2026-10-10' });
    expect(host.split.errors).toBeNull();
  });

  it('carga un rango desde el formulario', async () => {
    host.split.setValue({ start: '2026-01-02', end: '2026-01-09' });
    fixture.detectChanges();
    await fixture.whenStable();
    expect(field('split', 0).value).toBe('02/01/2026');
    expect(field('split', 1).value).toBe('09/01/2026');
  });

  it('los rangos rápidos se recortan a la fecha máxima', async () => {
    // El menú es propio: se abre con el botón del rayo.
    fixture.nativeElement.querySelector('#clamped .ui-picker-menu-toggle').click();
    fixture.detectChanges();
    await fixture.whenStable();
    const buttons: HTMLButtonElement[] = Array.from(
      fixture.nativeElement.querySelectorAll('#clamped .ui-picker-menu button'),
    );
    const year = buttons.find((b) => b.textContent?.trim() === 'Este año');
    expect(year?.disabled).toBe(false);
    year?.click();
    fixture.detectChanges();
    await fixture.whenStable();
    const today = new Date();
    const iso = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    expect(host.clamped.value).toEqual({
      start: iso(new Date(today.getFullYear(), 0, 1)),
      end: iso(today),
    });
  });

  it('la ✕ limpia el valor', async () => {
    await type('date', '15102026');
    const clear: HTMLButtonElement = fixture.nativeElement.querySelector(
      '#date .ui-picker-limpiar',
    );
    clear.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(host.date.value).toBeNull();
    expect(field('date').value).toBe('');
  });
});
