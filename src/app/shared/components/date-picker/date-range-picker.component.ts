import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  model,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { ControlValueAccessor, ValidationErrors, Validator } from '@angular/forms';
import {
  DateLike,
  DateRangePreset,
  DateRangeValue,
  DisabledDateRule,
  PickerError,
  PickerErrorMessages,
  PickerSize,
  PickerValueType,
} from '../../../core/models/date-picker.model';
import { IconComponent } from '../icon/icon.component';
import { pickerProviders } from './core/picker-base';
import {
  DEFAULT_RANGE_PRESETS,
  buildRules,
  checkRules,
  daysBetween,
  errorMessage,
  startOfDay,
  toDate,
  toIsoDate,
  toValidationErrors,
  valueKey,
} from './core/date-picker.utils';
import { DatePickerComponent } from './date-picker.component';
import { DateRangeInputComponent } from './date-range-input.component';

import { TxPipe } from '../../../core/i18n/tx.pipe';
import { tx } from '../../../core/i18n/tx';
let nextId = 0;

/** Layout del rango: un solo campo o dos campos (inicio y fin). */
export type DateRangeLayout = 'single' | 'split';

/**
 * Rango de fechas para filtros, reportes y dashboards.
 *
 * - `layout="single"` (por defecto): un campo `dd/mm/aaaa - dd/mm/aaaa` con un calendario de rango.
 * - `layout="split"`: dos campos (inicio y fin) con su propio calendario; el inicio no
 *   puede pasar del fin y viceversa.
 * - Menú de rangos rápidos (Hoy, Últimos 7 días, Este mes...), configurable con `presets`.
 * - Valor: `{ start, end }` (`'yyyy-MM-dd'` o `Date`), o `null` si está vacío.
 * - Errores propios además de los de cada fecha: `rangeOrder`, `rangeIncomplete`, `rangeMaxDays`.
 *
 * ```html
 * <app-date-range-picker formControlName="periodo" [maxDays]="31" size="sm" />
 * <app-date-range-picker layout="split" [(value)]="rango" maxDate="today" />
 * ```
 */
@Component({
  selector: 'app-date-range-picker',
  imports: [TxPipe, DatePickerComponent, DateRangeInputComponent, IconComponent],
  templateUrl: './date-range-picker.component.html',
  styleUrl: './date-range-picker.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: pickerProviders(() => DateRangePickerComponent),
  host: {
    '(document:mousedown)': 'closeOutsideMenu($event)',
    '(keydown.escape)': 'closeMenu($event)',
  },
})
export class DateRangePickerComponent implements ControlValueAccessor, Validator {
  constructor() {
    effect(() => {
      const value = this.value();
      untracked(() => this.applyValue(value));
    });
    effect(() => {
      const error = this.error();
      untracked(() => {
        const key = valueKey(error);
        if (key !== this.lastErrorKey) {
          this.lastErrorKey = key;
          this.validatorChange?.();
        }
      });
    });
  }

  // ─── Inputs ───────────────────────────────────────────────────────────────

  /** Valor (two-way con `[(value)]`; con formularios usar `formControlName`/`ngModel`). */
  readonly value = model<DateRangeValue<string | Date> | null>(null);
  readonly layout = input<DateRangeLayout>('single');
  /** id del campo (en `split`, los campos usan `{id}-start` y `{id}-end`). */
  readonly inputId = input(`app-date-range-${nextId++}`);
  /** Texto de ayuda del campo único (`single`). */
  readonly placeholder = input<string | null>(null);
  /** Texto de ayuda de la fecha inicial (`split`). */
  readonly startPlaceholder = input<string | null>(null);
  /** Texto de ayuda de la fecha final (`split`). */
  readonly endPlaceholder = input<string | null>(null);
  /** Texto entre los dos campos (`split`). */
  readonly separatorText = input(tx('extra.to'));
  /** Muestra etiquetas "Desde" y "Hasta" cuando el rango dividido se apila en celular. */
  readonly mobileLabels = input(false);
  readonly size = input<PickerSize>('md');
  /** `'string'` (`'yyyy-MM-dd'`, por defecto) o `'date'` (objetos `Date`). */
  readonly valueType = input<PickerValueType>('string');

  readonly minDate = input<DateLike | null>(null);
  readonly maxDate = input<DateLike | null>(null);
  readonly disabledDates = input<DisabledDateRule[]>([]);
  readonly disabledWeekdays = input<number[]>([]);
  readonly disableFn = input<((date: Date) => boolean) | null>(null);
  /** Máximo de días del rango, contando inicio y fin (`null` = sin límite). */
  readonly maxDays = input<number | null>(null);
  /** Permite completar solo una de las dos fechas (`split`). */
  readonly allowPartial = input(false);

  readonly clearable = input(true);
  readonly allowInput = input(true);
  readonly showToday = input(true);
  readonly showErrors = input(true);
  readonly disabled = input(false);
  readonly invalid = input(false);
  readonly errorMessages = input<Partial<PickerErrorMessages>>({});
  /** Rangos rápidos del menú ⚡. Lista vacía = sin menú. */
  readonly presets = input<DateRangePreset[]>(DEFAULT_RANGE_PRESETS);
  readonly showPresets = input(true);

  // ─── Estado ───────────────────────────────────────────────────────────────

  private readonly singleRef = viewChild(DateRangeInputComponent);
  private readonly startRef = viewChild<DatePickerComponent>('startPicker');
  private readonly endRef = viewChild<DatePickerComponent>('endPicker');

  /** Extremos del rango en `'yyyy-MM-dd'`. */
  protected readonly start = signal<string | null>(null);
  protected readonly end = signal<string | null>(null);
  private readonly formDisabled = signal(false);
  private readonly touched = signal(false);

  protected readonly isDisabled = computed(() => this.disabled() || this.formDisabled());
  protected readonly singleValue = computed<DateRangeValue | null>(() => {
    const start = this.start();
    const end = this.end();
    return start && end ? { start, end } : null;
  });
  /** El inicio no puede pasar del fin (ni del máximo). */
  protected readonly startMax = computed<DateLike | null>(() => this.end() ?? this.maxDate());
  /** El fin no puede ser anterior al inicio (ni al mínimo). */
  protected readonly endMin = computed<DateLike | null>(() => this.start() ?? this.minDate());

  private readonly rules = computed(() =>
    buildRules({
      minDate: this.minDate(),
      maxDate: this.maxDate(),
      disabledDates: this.disabledDates(),
      disabledWeekdays: this.disabledWeekdays(),
      disableFn: this.disableFn(),
      minTime: null,
      maxTime: null,
    }),
  );

  /**
   * Rangos rápidos recortados a `minDate`/`maxDate` (p. ej. "Este mes" con `maxDate="today"`
   * llega hasta hoy). Se deshabilitan si quedan vacíos, caen en un día bloqueado o
   * superan el máximo de días.
   */
  protected readonly presetItems = computed(() => {
    const rules = this.rules();
    const maxDays = this.maxDays();
    return this.presets().map((preset) => {
      let [start, end] = preset.range();
      if (rules.minDate && start.getTime() < startOfDay(rules.minDate).getTime()) {
        start = startOfDay(rules.minDate);
      }
      if (rules.maxDate && end.getTime() > startOfDay(rules.maxDate).getTime()) {
        end = startOfDay(rules.maxDate);
      }
      const empty = start.getTime() > end.getTime();
      const tooLong = maxDays !== null && daysBetween(start, end) > maxDays;
      const disabled = empty || tooLong || !!checkRules('range', [start, end], rules);
      return { label: preset.label, start, end, disabled };
    });
  });
  protected readonly hasPresets = computed(() => this.showPresets() && this.presets().length > 0);

  /** Error de alguno de los campos (formato, fecha bloqueada, mínimo...). */
  private readonly fieldError = computed<PickerError | null>(() => {
    if (this.layout() === 'single') {
      return this.singleRef()?.error() ?? null;
    }
    return this.startRef()?.error() ?? this.endRef()?.error() ?? null;
  });

  /** Error del rango completo (orden, incompleto, máximo de días, reglas). */
  private readonly rangeError = computed<PickerError | null>(() => {
    const start = toDate(this.start());
    const end = toDate(this.end());
    if (!start && !end) {
      return null;
    }
    if (!start || !end) {
      return this.allowPartial() ? null : { key: 'rangeIncomplete' };
    }
    if (start.getTime() > end.getTime()) {
      return { key: 'rangeOrder' };
    }
    const maxDays = this.maxDays();
    if (maxDays !== null && daysBetween(start, end) > maxDays) {
      return { key: 'rangeMaxDays', limit: String(maxDays) };
    }
    return checkRules('range', [start, end], this.rules());
  });

  /** Error que se reporta al formulario. */
  readonly error = computed(() => this.fieldError() ?? this.rangeError());

  /**
   * Mensaje del rango (los errores de cada campo los muestra el propio campo).
   * "Incompleto" espera a que el usuario salga del campo.
   */
  protected readonly rangeMessage = computed(() => {
    const error = this.rangeError();
    if (!error || this.fieldError() || !this.showErrors()) {
      return null;
    }
    if (error.key === 'rangeIncomplete' && !this.touched()) {
      return null;
    }
    return errorMessage(error, this.errorMessages());
  });

  private lastKey = valueKey(null);
  private lastErrorKey = valueKey(null);
  private onChange: (value: DateRangeValue<string | Date> | null) => void = () => {
    // Se reemplaza en registerOnChange.
  };
  private onTouched: () => void = () => {
    // Se reemplaza en registerOnTouched.
  };
  private validatorChange: (() => void) | null = null;

  // ─── ControlValueAccessor / Validator ─────────────────────────────────────

  writeValue(value: DateRangeValue<string | Date> | null): void {
    this.applyValue(value);
    this.value.set(value);
  }

  registerOnChange(fn: (value: DateRangeValue<string | Date> | null) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.formDisabled.set(isDisabled);
  }

  validate(): ValidationErrors | null {
    return toValidationErrors(this.error());
  }

  registerOnValidatorChange(fn: () => void): void {
    this.validatorChange = fn;
  }

  // ─── Eventos de los campos ────────────────────────────────────────────────

  protected onSingleChange(value: DateRangeValue<string | Date> | null): void {
    this.start.set(this.toIso(value?.start ?? null));
    this.end.set(this.toIso(value?.end ?? null));
    this.emit();
  }

  protected onStartChange(value: string | Date | null): void {
    this.start.set(this.toIso(value));
    this.emit();
  }

  protected onEndChange(value: string | Date | null): void {
    this.end.set(this.toIso(value));
    this.emit();
  }

  /** Menú de rangos rápidos abierto (propio, sin librerías). */
  protected readonly openMenu = signal(false);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected toggleMenu(): void {
    this.openMenu.update((isOpen) => !isOpen);
    if (this.openMenu()) {
      // El foco va a la primera opción, para elegir con ↑ ↓ y Enter.
      setTimeout(() =>
        this.host.nativeElement
          .querySelector<HTMLButtonElement>('.ui-picker-menu button:not(:disabled)')
          ?.focus(),
      );
    }
  }

  protected closeOutsideMenu(event: MouseEvent): void {
    if (this.openMenu() && !this.host.nativeElement.contains(event.target as Node)) {
      this.openMenu.set(false);
    }
  }

  protected closeMenu(event: Event): void {
    if (this.openMenu()) {
      event.stopPropagation();
      this.openMenu.set(false);
      this.host.nativeElement.querySelector<HTMLButtonElement>('.ui-picker-menu-toggle')?.focus();
    }
  }

  /** ↑ ↓ recorren las opciones del menú. */
  protected moverEnMenu(event: KeyboardEvent): void {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') {
      return;
    }
    event.preventDefault();
    const options = Array.from(
      (event.currentTarget as HTMLElement).querySelectorAll<HTMLButtonElement>(
        'button:not(:disabled)',
      ),
    );
    const current = options.indexOf(document.activeElement as HTMLButtonElement);
    const step = event.key === 'ArrowDown' ? 1 : -1;
    options[(current + step + options.length) % options.length]?.focus();
  }

  protected applyPreset(item: { start: Date; end: Date }): void {
    this.openMenu.set(false);
    this.start.set(toIsoDate(item.start));
    this.end.set(toIsoDate(item.end));
    this.emit();
    this.markTouched();
  }

  protected markTouched(): void {
    if (!this.touched()) {
      this.touched.set(true);
      this.onTouched();
    }
  }

  // ─── Lógica interna ───────────────────────────────────────────────────────

  private applyValue(value: DateRangeValue<string | Date> | null): void {
    const key = valueKey(value);
    if (key === this.lastKey) {
      return;
    }
    this.lastKey = key;
    this.start.set(this.toIso(value?.start ?? null));
    this.end.set(this.toIso(value?.end ?? null));
  }

  private emit(): void {
    const value = this.buildValue();
    this.lastKey = valueKey(value);
    this.value.set(value);
    this.onChange(value);
  }

  private buildValue(): DateRangeValue<string | Date> | null {
    const start = this.start();
    const end = this.end();
    if (!start && !end) {
      return null;
    }
    if (this.valueType() === 'date') {
      return { start: toDate(start), end: toDate(end) };
    }
    return { start, end };
  }

  private toIso(value: string | Date | null): string | null {
    const date = toDate(value);
    return date ? toIsoDate(date) : null;
  }
}
