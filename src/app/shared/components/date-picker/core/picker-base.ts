import {
  AfterViewInit,
  ChangeDetectorRef,
  Directive,
  ElementRef,
  OnDestroy,
  Provider,
  TemplateRef,
  Type,
  computed,
  effect,
  forwardRef,
  inject,
  input,
  model,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import {
  ControlValueAccessor,
  NG_VALIDATORS,
  NG_VALUE_ACCESSOR,
  ValidationErrors,
  Validator,
} from '@angular/forms';
import flatpickr from 'flatpickr';
import { Spanish } from 'flatpickr/dist/l10n/es';
import { Instance } from 'flatpickr/dist/types/instance';
import { Options } from 'flatpickr/dist/types/options';
import {
  DateLike,
  DisabledDateRule,
  PickerError,
  PickerErrorMessages,
  PickerHourCycle,
  PickerKind,
  PickerSize,
  PickerValueType,
} from '../../../../core/models/date-picker.model';
import {
  pickerSpec,
  PickerRules,
  RANGE_SEPARATOR,
  applyMask,
  buildRules,
  checkRules,
  endOfMonth,
  errorMessage,
  formatText,
  fromModelValue,
  isDisabledDay,
  parseText,
  startOfMonth,
  toModelValue,
  toValidationErrors,
  todayFor,
  valueKey,
} from './date-picker.utils';
import { currentLanguage } from '../../../../core/i18n/language';

let nextId = 0;

/** Providers de formulario (valor + validación) para un selector. */
export function pickerProviders(type: () => Type<unknown>): Provider[] {
  return [
    { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(type), multi: true },
    { provide: NG_VALIDATORS, useExisting: forwardRef(type), multi: true },
  ];
}

/**
 * Base de los selectores de fecha construidos sobre flatpickr.
 *
 * El campo de texto es propio (no el de flatpickr): se escribe con máscara
 * (`dd/mm/aaaa`, solo dígitos; las barras se agregan solas) y se valida de forma
 * estricta. flatpickr solo dibuja el calendario y se ancla al campo.
 *
 * - Funciona con Reactive Forms (`formControlName`), `ngModel` o `[(value)]`.
 * - Agrega sus propios errores al control: `dateFormat`, `dateInvalid`, `dateDisabled`,
 *   `dateMin`, `dateMax`, `timeMin`, `timeMax`, `rangeOrder` (ver `PickerErrorKey`).
 * - Respeta el tema claro/oscuro (estilos globales `.ui-picker` y `.app-picker-calendar` en `styles.css`, sección 7).
 *
 * Cada componente concreto define `kind` y, si lo necesita, `kindOptions()`.
 */
@Directive()
export abstract class PickerBase<T>
  implements ControlValueAccessor, Validator, AfterViewInit, OnDestroy
{
  constructor() {
    effect(() => {
      const value = this.value();
      untracked(() => this.applyValue(value));
    });
    effect(() => {
      const rules = this.rules();
      this.minuteStep();
      this.hourCycle();
      untracked(() => this.onRulesChange(rules));
    });
  }

  /** Tipo de selector; define máscara, formato y valor emitido. */
  protected abstract readonly kind: PickerKind;

  // ─── Inputs ───────────────────────────────────────────────────────────────

  /** Valor (two-way con `[(value)]`; con formularios usar `formControlName`/`ngModel`). */
  readonly value = model<T | null>(null);
  /** id del `<input>` (para asociar un `<label for>`). */
  readonly inputId = input(`app-picker-${nextId++}`);
  /** Nombre accesible cuando no hay `<label for>`. */
  readonly ariaLabel = input<string | null>(null);
  /** Texto de ayuda. Por defecto, el formato esperado (`dd/mm/aaaa`, `hh:mm`...). */
  readonly placeholder = input<string | null>(null);
  readonly size = input<PickerSize>('md');
  /** `'string'` (ISO, por defecto) o `'date'` (objeto `Date`). */
  readonly valueType = input<PickerValueType>('string');

  /** Fecha mínima (incluida). `Date`, `'yyyy-MM-dd'`, `'dd/MM/yyyy'` o `'today'`. */
  readonly minDate = input<DateLike | null>(null);
  /** Fecha máxima (incluida). `Date`, `'yyyy-MM-dd'`, `'dd/MM/yyyy'` o `'today'`. */
  readonly maxDate = input<DateLike | null>(null);
  /** Fechas o rangos `{ from, to }` bloqueados. */
  readonly disabledDates = input<DisabledDateRule[]>([]);
  /** Días de la semana bloqueados: 0 = domingo … 6 = sábado (p. ej. `[0, 6]`). */
  readonly disabledWeekdays = input<number[]>([]);
  /** Regla propia: devuelve `true` para bloquear el día. */
  readonly disableFn = input<((date: Date) => boolean) | null>(null);
  /** Hora mínima `'HH:mm'` (selectores con hora). */
  readonly minTime = input<string | null>(null);
  /** Hora máxima `'HH:mm'` (selectores con hora). */
  readonly maxTime = input<string | null>(null);
  /** Salto de los minutos en el reloj del calendario. */
  readonly minuteStep = input(1);
  /** Hora en 12 h con AM/PM (por defecto) o en 24 h. El valor emitido siempre es de 24 h. */
  readonly hourCycle = input<PickerHourCycle>('h12');

  /** Muestra la ✕ y el botón "Limpiar" del calendario. */
  readonly clearable = input(true);
  /** Permite escribir la fecha; en `false` solo se elige en el calendario. */
  readonly allowInput = input(true);
  /** Muestra el botón "Hoy" / "Ahora" en el calendario. */
  readonly showToday = input(true);
  /** Muestra el mensaje de error debajo del campo. */
  readonly showErrors = input(true);
  readonly disabled = input(false);
  /** Fuerza el estilo de error (p. ej. `required` del formulario padre). */
  readonly invalid = input(false);
  /** Reemplaza los mensajes por defecto. Admite `{format}`, `{value}` y `{limit}`. */
  readonly errorMessages = input<Partial<PickerErrorMessages>>({});
  /** Botones extra al final del grupo (p. ej. el menú de rangos rápidos). */
  readonly addonTemplate = input<TemplateRef<unknown> | null>(null);

  // ─── Outputs ──────────────────────────────────────────────────────────────

  readonly opened = output<void>();
  readonly closed = output<void>();
  /** El usuario salió del campo o cerró el calendario (equivale a "touched"). */
  readonly blurred = output<void>();

  // ─── Estado ───────────────────────────────────────────────────────────────

  private readonly inputRef = viewChild<ElementRef<HTMLInputElement>>('input');
  private readonly groupRef = viewChild<ElementRef<HTMLElement>>('group');
  private readonly anchorRef = viewChild<ElementRef<HTMLElement>>('anchor');

  /** Error actual (`null` = válido). Lo leen los componentes que agrupan selectores. */
  readonly error = signal<PickerError | null>(null);
  /** El usuario ya salió del campo al menos una vez. */
  readonly touched = signal(false);

  protected readonly text = signal('');
  protected readonly dates = signal<Date[]>([]);
  protected readonly isOpen = signal(false);
  private readonly formDisabled = signal(false);

  /** La hora se muestra en 12 h (solo selectores con hora). */
  protected readonly hour12 = computed(
    () => this.hourCycle() === 'h12' && (this.kind === 'time' || this.kind === 'datetime'),
  );
  protected readonly spec = computed(() => pickerSpec(this.kind, this.hour12()));
  /** Teclado del móvil: con AM/PM se necesitan letras. */
  protected readonly inputMode = computed(() => (this.hour12() ? 'text' : 'numeric'));
  protected readonly placeholderText = computed(
    () => this.placeholder() ?? this.spec().placeholder,
  );
  protected readonly isDisabled = computed(() => this.disabled() || this.formDisabled());

  protected readonly rules = computed<PickerRules>(() =>
    buildRules({
      minDate: this.minDate(),
      maxDate: this.maxDate(),
      disabledDates: this.disabledDates(),
      disabledWeekdays: this.disabledWeekdays(),
      disableFn: this.disableFn(),
      minTime: this.minTime(),
      maxTime: this.maxTime(),
      hour12: this.hour12(),
    }),
  );

  /** El formato incompleto se marca recién al salir del campo; lo demás, al instante. */
  protected readonly showInvalid = computed(() => {
    if (this.invalid()) {
      return true;
    }
    const error = this.error();
    if (!error) {
      return false;
    }
    return this.touched() || error.key !== 'dateFormat';
  });

  protected readonly message = computed(() => {
    const error = this.error();
    if (!error || !this.showErrors() || !this.showInvalid()) {
      return null;
    }
    return errorMessage(error, this.errorMessages());
  });

  /**
   * Los eventos de flatpickr llegan fuera de los listeners de Angular (app sin zone.js):
   * se marca la vista para que el formulario padre (OnPush) refleje el cambio.
   */
  private readonly cdr = inject(ChangeDetectorRef);
  private fp: Instance | null = null;
  private footer: { root: HTMLElement; today: HTMLButtonElement; clear: HTMLButtonElement } | null =
    null;
  private lastKey = valueKey(null);
  private lastErrorKey = valueKey(null);
  private onChange: (value: T | null) => void = () => {
    // Se reemplaza en registerOnChange.
  };
  private onTouched: () => void = () => {
    // Se reemplaza en registerOnTouched.
  };
  private validatorChange: (() => void) | null = null;

  // ─── Ciclo de vida ────────────────────────────────────────────────────────

  ngAfterViewInit(): void {
    const inputEl = this.inputRef()?.nativeElement;
    const group = this.groupRef()?.nativeElement;
    const anchor = this.anchorRef()?.nativeElement;
    if (!inputEl || !group || !anchor) {
      return;
    }
    inputEl.value = this.text();
    this.fp = flatpickr(anchor, this.buildOptions(inputEl, group)) as Instance;
    this.syncCalendar();
  }

  ngOnDestroy(): void {
    this.fp?.destroy();
    this.fp = null;
  }

  // ─── API pública ──────────────────────────────────────────────────────────

  open(): void {
    if (this.isDisabled() || !this.fp) {
      return;
    }
    this.fp.open();
  }

  close(): void {
    this.fp?.close();
  }

  toggle(): void {
    if (this.isOpen()) {
      this.close();
      return;
    }
    this.open();
    this.focus();
  }

  focus(): void {
    this.inputRef()?.nativeElement.focus();
  }

  /** Deja el campo vacío (valor `null`). */
  clear(): void {
    if (this.isDisabled()) {
      return;
    }
    this.dates.set([]);
    this.setError(null);
    this.setText('');
    this.syncCalendar();
    this.emit();
    this.markTouched();
  }

  // ─── ControlValueAccessor / Validator ─────────────────────────────────────

  writeValue(value: T | null): void {
    this.applyValue(value);
    this.value.set(value);
  }

  registerOnChange(fn: (value: T | null) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.formDisabled.set(isDisabled);
    if (isDisabled) {
      this.close();
    }
  }

  validate(): ValidationErrors | null {
    return toValidationErrors(this.error());
  }

  registerOnValidatorChange(fn: () => void): void {
    this.validatorChange = fn;
  }

  // ─── Eventos del campo ────────────────────────────────────────────────────

  protected onTextInput(event: Event): void {
    const el = event.target as HTMLInputElement;
    const deleting = (event as InputEvent).inputType?.startsWith('delete') ?? false;
    const masked = applyMask(el.value, this.spec().mask, deleting);
    if (masked !== el.value) {
      // Conserva el cursor en la misma posición respecto a los dígitos.
      const caret = el.selectionStart ?? el.value.length;
      const digitsBefore = el.value.slice(0, caret).replace(/\D/g, '').length;
      el.value = masked;
      let position = 0;
      let count = 0;
      while (position < masked.length && count < digitsBefore) {
        if (/\d/.test(masked[position])) {
          count++;
        }
        position++;
      }
      el.setSelectionRange(position, position);
    }
    this.text.set(masked);
    this.evaluateText(masked);
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && this.isOpen()) {
      // Evita que también se cierre el modal que contiene el campo.
      event.stopPropagation();
      this.close();
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!this.isOpen()) {
        this.open();
        return;
      }
      this.focusCalendarDay();
      return;
    }
    if (event.key === 'Enter' && this.isOpen()) {
      event.preventDefault();
      this.close();
    }
  }

  protected onBlur(event: FocusEvent): void {
    const next = event.relatedTarget as Node | null;
    if (next && this.isInsidePicker(next)) {
      return;
    }
    this.markTouched();
    if (next) {
      this.close();
    }
  }

  // ─── Para cada tipo ───────────────────────────────────────────────────────

  /** Opciones de flatpickr propias del tipo (hora, rango, mes...). */
  protected kindOptions(): Partial<Options> {
    return {};
  }

  // ─── Lógica interna ───────────────────────────────────────────────────────

  /** Valor recibido desde fuera (formulario o `[value]`). */
  private applyValue(value: T | null): void {
    const key = valueKey(value);
    if (key === this.lastKey) {
      return;
    }
    this.lastKey = key;
    const dates = fromModelValue(this.kind, value);
    if (dates === null) {
      this.dates.set([]);
      this.setText('');
      this.setError({ key: 'dateInvalid', value: String(value) });
      this.syncCalendar();
      return;
    }
    this.dates.set(dates);
    this.setText(this.format(dates));
    this.setError(dates.length ? checkRules(this.kind, dates, this.rules()) : null);
    this.syncCalendar();
  }

  /** Texto escrito por el usuario: se valida y se emite el valor (o `null` si no es válido). */
  private evaluateText(text: string): void {
    if (!text) {
      this.dates.set([]);
      this.setError(null);
      this.syncCalendar();
      this.emit();
      return;
    }
    const parsed = parseText(this.kind, text, this.hour12());
    if (parsed.error) {
      this.dates.set([]);
      this.setError(parsed.error);
      this.emit();
      return;
    }
    const ruleError = checkRules(this.kind, parsed.dates, this.rules());
    this.dates.set(ruleError ? [] : parsed.dates);
    this.setError(ruleError);
    this.syncCalendar(parsed.dates[0]);
    this.emit();
  }

  /** Las reglas cambiaron (min/max, bloqueos...): actualiza el calendario y revalida. */
  private onRulesChange(rules: PickerRules): void {
    this.fp?.set(this.rulesOptions(rules));
    this.fp?.set('minuteIncrement', this.minuteStep());
    this.fp?.set('time_24hr', !this.hour12());
    // Cambió el formato de hora: se vuelve a escribir el valor actual.
    if (this.dates().length && this.text() !== this.format(this.dates())) {
      this.setText(this.format(this.dates()));
    }
    const text = this.text();
    if (!text) {
      return;
    }
    const parsed = parseText(this.kind, text, this.hour12());
    if (parsed.error) {
      this.setError(parsed.error);
      return;
    }
    const ruleError = checkRules(this.kind, parsed.dates, rules);
    this.setError(ruleError);
    if (!ruleError && this.dates().length === 0) {
      this.dates.set(parsed.dates);
      this.syncCalendar();
      this.emit();
    }
  }

  private emit(): void {
    const value = toModelValue(this.kind, this.dates(), this.valueType()) as T | null;
    this.lastKey = valueKey(value);
    this.value.set(value);
    this.onChange(value);
    this.cdr.markForCheck();
  }

  private setError(error: PickerError | null): void {
    this.error.set(error);
    const key = valueKey(error);
    if (key !== this.lastErrorKey) {
      this.lastErrorKey = key;
      this.validatorChange?.();
      this.cdr.markForCheck();
    }
  }

  private setText(text: string): void {
    this.text.set(text);
    const el = this.inputRef()?.nativeElement;
    if (el && el.value !== text) {
      el.value = text;
    }
  }

  private markTouched(): void {
    this.blurred.emit();
    if (!this.touched()) {
      this.touched.set(true);
      this.onTouched();
      this.cdr.markForCheck();
    }
  }

  // ─── flatpickr ────────────────────────────────────────────────────────────

  private buildOptions(inputEl: HTMLInputElement, group: HTMLElement): Partial<Options> {
    return {
      locale: currentLanguage().startsWith('en')
        ? { firstDayOfWeek: 1, rangeSeparator: RANGE_SEPARATOR }
        : { ...Spanish, rangeSeparator: RANGE_SEPARATOR },
      // El campo visible es el nuestro: flatpickr solo dibuja el calendario junto a él.
      positionElement: inputEl,
      ignoredFocusElements: [group],
      clickOpens: false,
      allowInput: true,
      disableMobile: true,
      time_24hr: !this.hour12(),
      minuteIncrement: this.minuteStep(),
      ...this.rulesOptions(this.rules()),
      ...this.kindOptions(),
      onChange: (selected: Date[]) => this.onCalendarChange(selected),
      onOpen: () => this.onCalendarOpen(),
      onClose: () => this.onCalendarClose(),
      onReady: (_selected: Date[], _text: string, instance: Instance) =>
        this.decorateCalendar(instance),
    };
  }

  private rulesOptions(rules: PickerRules): Partial<Options> {
    const options: Partial<Options> = {
      minDate: rules.minDate ?? undefined,
      maxDate: rules.maxDate ?? undefined,
      minTime: this.minTime() ?? undefined,
      maxTime: this.maxTime() ?? undefined,
      disable: [],
    };
    if (this.kind === 'month') {
      options.minDate = rules.minDate ? startOfMonth(rules.minDate) : undefined;
      options.maxDate = rules.maxDate ? endOfMonth(rules.maxDate) : undefined;
    } else if (this.kind !== 'time') {
      options.disable = [(date: Date) => isDisabledDay(date, rules)];
    }
    return options;
  }

  /** Selección hecha en el calendario. */
  private onCalendarChange(selected: Date[]): void {
    if (this.kind === 'range' && selected.length === 1) {
      return; // falta elegir la fecha final
    }
    const dates = selected.map((d) => new Date(d.getTime()));
    this.dates.set(dates);
    this.setText(this.format(dates));
    this.setError(dates.length ? checkRules(this.kind, dates, this.rules()) : null);
    this.emit();
    // Al elegir con teclado el calendario se cierra y el foco se pierde: se devuelve al campo.
    const fp = this.fp;
    const active = document.activeElement;
    if (
      fp &&
      !fp.isOpen &&
      (!active || active === document.body || fp.calendarContainer.contains(active))
    ) {
      this.focus();
    }
  }

  private onCalendarOpen(): void {
    this.isOpen.set(true);
    this.refreshFooter();
    this.opened.emit();
  }

  private onCalendarClose(): void {
    this.isOpen.set(false);
    // Rango a medio elegir (solo inicio): flatpickr lo limpia justo después de cerrar,
    // así que se restaura la selección vigente en el siguiente ciclo.
    if (this.kind === 'range' && this.fp?.selectedDates.length === 1) {
      setTimeout(() => this.syncCalendar());
    }
    this.markTouched();
    this.closed.emit();
  }

  /** Lleva el calendario a la selección actual (o al mes indicado). */
  private syncCalendar(jumpTo?: Date): void {
    const fp = this.fp;
    if (!fp) {
      return;
    }
    const dates = this.dates();
    if (dates.length) {
      fp.setDate(dates, false);
    } else {
      fp.clear(false);
    }
    const target = jumpTo ?? dates[0];
    if (target && this.kind !== 'time') {
      fp.jumpToDate(target);
    }
  }

  private focusCalendarDay(): void {
    const fp = this.fp;
    if (!fp || this.kind === 'time') {
      return;
    }
    const container = fp.calendarContainer;
    const day =
      container.querySelector<HTMLElement>('.flatpickr-day.selected') ??
      container.querySelector<HTMLElement>('.flatpickr-day.today:not(.flatpickr-disabled)') ??
      container.querySelector<HTMLElement>(
        '.flatpickr-day:not(.flatpickr-disabled):not(.prevMonthDay):not(.nextMonthDay), .flatpickr-monthSelect-month:not(.flatpickr-disabled)',
      );
    day?.focus();
  }

  private isInsidePicker(node: Node): boolean {
    const group = this.groupRef()?.nativeElement;
    const container = this.fp?.calendarContainer;
    return !!(group?.contains(node) || container?.contains(node));
  }

  /** Clase para el tema, foco estable y pie con "Hoy" y "Limpiar". */
  private decorateCalendar(instance: Instance): void {
    const container = instance.calendarContainer;
    container.classList.add('app-picker-calendar');
    // Clic en el calendario sin quitar el foco del campo (salvo selects e inputs de hora).
    container.addEventListener('mousedown', (event) => {
      const target = event.target as HTMLElement;
      if (!target.closest('input, select')) {
        event.preventDefault();
      }
    });

    const root = document.createElement('div');
    root.className = 'app-picker-footer';
    const today = this.footerButton(
      this.kind === 'datetime' || this.kind === 'time' ? 'Ahora' : 'Hoy',
      () => this.selectToday(),
    );
    const clear = this.footerButton('Limpiar', () => {
      this.clear();
      this.close();
    });
    clear.classList.add('app-picker-footer-clear');
    root.append(today, clear);
    container.appendChild(root);
    this.footer = { root, today, clear };
  }

  private footerButton(label: string, action: () => void): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'ui-picker-footer-btn';
    button.textContent = label;
    button.addEventListener('click', action);
    return button;
  }

  private refreshFooter(): void {
    const footer = this.footer;
    if (!footer) {
      return;
    }
    const todayDates = this.todayDates();
    footer.today.hidden = !this.showToday();
    footer.today.disabled = !!checkRules(this.kind, todayDates, this.rules());
    footer.clear.hidden = !this.clearable();
    footer.root.hidden = footer.today.hidden && footer.clear.hidden;
  }

  private selectToday(): void {
    const dates = this.todayDates();
    if (checkRules(this.kind, dates, this.rules())) {
      return;
    }
    this.dates.set(dates);
    this.setText(this.format(dates));
    this.setError(null);
    this.syncCalendar();
    this.emit();
    this.close();
  }

  private format(dates: Date[]): string {
    return formatText(this.kind, dates, this.hour12());
  }

  private todayDates(): Date[] {
    const today = todayFor(this.kind);
    return this.kind === 'range' ? [today, new Date(today.getTime())] : [today];
  }
}
