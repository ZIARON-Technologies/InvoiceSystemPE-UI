/**
 * Tipos compartidos de los selectores de fecha (`app-date-picker`, `app-date-time-picker`,
 * `app-time-picker`, `app-month-picker` y `app-date-range-picker`).
 */

/** Tipo de selector. Define la máscara, el formato visible y el valor que se emite. */
export type PickerKind = 'date' | 'datetime' | 'time' | 'month' | 'range';

/**
 * Formato de la hora.
 * - `'h12'` (por defecto): `08:30 PM`; se escribe con números y `a`/`p`
 *   (una hora de 13 a 23 se convierte sola a PM).
 * - `'h24'`: `20:30`.
 * El valor emitido siempre es de 24 h (`'HH:mm'`).
 */
export type PickerHourCycle = 'h12' | 'h24';

/** Tamaño del campo: `sm` (bajo, como en `.ui-compact`), `md` (el de `.ui-input`) o `lg`. */
export type PickerSize = 'sm' | 'md' | 'lg';

/**
 * Tipo del valor emitido al formulario.
 * - `'string'` (por defecto): texto ISO sin zona horaria, listo para enviar al API
 *   (`yyyy-MM-dd`, `yyyy-MM-ddTHH:mm`, `HH:mm` o `yyyy-MM`).
 * - `'date'`: objeto `Date` en hora local.
 */
export type PickerValueType = 'string' | 'date';

/**
 * Fecha aceptada en las entradas (`minDate`, `maxDate`, `disabledDates`, valor inicial...).
 * - `Date`
 * - `'yyyy-MM-dd'` o `'dd/MM/yyyy'`
 * - `'today'` (hoy, se evalúa en cada uso)
 */
export type DateLike = Date | string;

/** Fecha suelta o rango (ambos extremos incluidos) que no se puede seleccionar. */
export type DisabledDateRule = DateLike | { from: DateLike; to: DateLike };

/** Valor de `app-date-range-picker`. `null` en un extremo = sin completar. */
export interface DateRangeValue<T = string> {
  start: T | null;
  end: T | null;
}

/** Rango rápido del menú de `app-date-range-picker` ("Hoy", "Este mes"...). */
export interface DateRangePreset {
  label: string;
  /** Devuelve `[inicio, fin]`; se evalúa al abrir el menú, así "Hoy" siempre es hoy. */
  range: () => [Date, Date];
}

/** Claves de error que los selectores agregan al control (`control.errors`). */
export type PickerErrorKey =
  | 'dateFormat'
  | 'dateInvalid'
  | 'dateDisabled'
  | 'dateMin'
  | 'dateMax'
  | 'timeMin'
  | 'timeMax'
  | 'rangeOrder'
  | 'rangeIncomplete'
  | 'rangeMaxDays';

/**
 * Error de validación. Los parámetros se usan en los mensajes:
 * `{format}` formato esperado, `{value}` valor ingresado, `{limit}` límite incumplido.
 */
export interface PickerError {
  key: PickerErrorKey;
  format?: string;
  value?: string;
  limit?: string;
}

/** Mensajes de error por clave; se pueden reemplazar con la entrada `errorMessages`. */
export type PickerErrorMessages = Record<PickerErrorKey, string>;
