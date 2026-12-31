import { ValidationErrors } from '@angular/forms';

import { IconName } from '../../icon/icons';
import {
  DateLike,
  DateRangePreset,
  DisabledDateRule,
  PickerError,
  PickerErrorMessages,
  PickerKind,
  PickerValueType,
} from '../../../../core/models/date-picker.model';

import { tx } from '../../../../core/i18n/tx';
// ─── Especificación por tipo ──────────────────────────────────────────────────

/**
 * Máscara (`9` = dígito, `A` = AM/PM), texto de ayuda e ícono de cada tipo de selector.
 * Las variantes de 12 h se obtienen con `pickerSpec()`.
 */
export interface PickerSpec {
  mask: string;
  placeholder: string;
  icon: IconName;
}

export const PICKER_SPECS: Record<PickerKind, PickerSpec> = {
  date: { mask: '99/99/9999', placeholder: 'dd/mm/aaaa', icon: 'calendar' },
  datetime: {
    mask: '99/99/9999 99:99',
    get placeholder() { return tx('shared.ddMmYyyyHhMm'); },
    icon: 'calendar-clock',
  },
  time: { mask: '99:99', placeholder: 'hh:mm', icon: 'clock-3' },
  month: { mask: '99/9999', placeholder: 'mm/aaaa', icon: 'calendar-days' },
  range: {
    mask: '99/99/9999 - 99/99/9999',
    get placeholder() { return tx('shared.ddMmYyyyDdMm'); },
    icon: 'calendar-range',
  },
};

/** Especificación según el tipo y el formato de hora (12 h agrega AM/PM). */
export function pickerSpec(kind: PickerKind, hour12: boolean): PickerSpec {
  const spec = PICKER_SPECS[kind];
  if (!hour12 || (kind !== 'time' && kind !== 'datetime')) {
    return spec;
  }
  return { ...spec, mask: `${spec.mask} AA`, placeholder: `${spec.placeholder} AM` };
}

/** Separador entre las dos fechas de un rango escrito en un solo campo. */
export const RANGE_SEPARATOR = ' - ';

// ─── Reglas ───────────────────────────────────────────────────────────────────

/** Reglas ya normalizadas (fechas resueltas, horas en minutos del día). */
export interface PickerRules {
  minDate: Date | null;
  maxDate: Date | null;
  /** Fechas y rangos bloqueados, normalizados a `{ from, to }` (inicio del día). */
  disabled: { from: Date; to: Date }[];
  /** Días de la semana bloqueados: 0 = domingo … 6 = sábado. */
  disabledWeekdays: number[];
  disableFn: ((date: Date) => boolean) | null;
  minTime: number | null;
  maxTime: number | null;
  /** Las horas se muestran en 12 h (afecta a los mensajes de error). */
  hour12: boolean;
}

/** Convierte las entradas del componente en reglas listas para validar. */
export function buildRules(input: {
  minDate: DateLike | null;
  maxDate: DateLike | null;
  disabledDates: DisabledDateRule[];
  disabledWeekdays: number[];
  disableFn: ((date: Date) => boolean) | null;
  minTime: string | null;
  maxTime: string | null;
  hour12?: boolean;
}): PickerRules {
  const disabled: { from: Date; to: Date }[] = [];
  for (const rule of input.disabledDates) {
    if (rule instanceof Date || typeof rule === 'string') {
      const d = toDate(rule);
      if (d) {
        disabled.push({ from: startOfDay(d), to: startOfDay(d) });
      }
    } else {
      const from = toDate(rule.from);
      const to = toDate(rule.to);
      if (from && to) {
        disabled.push({ from: startOfDay(from), to: startOfDay(to) });
      }
    }
  }
  return {
    minDate: toDate(input.minDate),
    maxDate: toDate(input.maxDate),
    disabled,
    disabledWeekdays: input.disabledWeekdays,
    disableFn: input.disableFn,
    minTime: parseMinutes(input.minTime),
    maxTime: parseMinutes(input.maxTime),
    hour12: input.hour12 ?? false,
  };
}

/** `true` si el día no se puede seleccionar (día de semana, fecha/rango bloqueado o función). */
export function isDisabledDay(date: Date, rules: PickerRules): boolean {
  const day = startOfDay(date);
  if (rules.disabledWeekdays.includes(day.getDay())) {
    return true;
  }
  const time = day.getTime();
  if (rules.disabled.some((r) => time >= r.from.getTime() && time <= r.to.getTime())) {
    return true;
  }
  return rules.disableFn ? rules.disableFn(day) : false;
}

/** Valida fechas ya interpretadas contra las reglas. Devuelve el primer error o `null`. */
export function checkRules(
  kind: PickerKind,
  dates: Date[],
  rules: PickerRules,
): PickerError | null {
  for (const date of dates) {
    const error = checkDate(kind, date, rules);
    if (error) {
      return error;
    }
  }
  return null;
}

function checkDate(kind: PickerKind, date: Date, rules: PickerRules): PickerError | null {
  if (kind === 'datetime' || kind === 'time') {
    const minutes = date.getHours() * 60 + date.getMinutes();
    if (rules.minTime !== null && minutes < rules.minTime) {
      return { key: 'timeMin', limit: formatMinutes(rules.minTime, rules.hour12) };
    }
    if (rules.maxTime !== null && minutes > rules.maxTime) {
      return { key: 'timeMax', limit: formatMinutes(rules.maxTime, rules.hour12) };
    }
    if (kind === 'time') {
      return null;
    }
  }
  if (kind === 'month') {
    const month = startOfMonth(date).getTime();
    if (rules.minDate && month < startOfMonth(rules.minDate).getTime()) {
      return { key: 'dateMin', limit: formatMonth(rules.minDate) };
    }
    if (rules.maxDate && month > startOfMonth(rules.maxDate).getTime()) {
      return { key: 'dateMax', limit: formatMonth(rules.maxDate) };
    }
    return null;
  }
  const day = startOfDay(date).getTime();
  if (rules.minDate && day < startOfDay(rules.minDate).getTime()) {
    return { key: 'dateMin', limit: formatDate(rules.minDate) };
  }
  if (rules.maxDate && day > startOfDay(rules.maxDate).getTime()) {
    return { key: 'dateMax', limit: formatDate(rules.maxDate) };
  }
  if (isDisabledDay(date, rules)) {
    return { key: 'dateDisabled', value: formatDate(date) };
  }
  return null;
}

// ─── Texto: máscara, formato y lectura ────────────────────────────────────────

/**
 * Aplica la máscara al texto escrito: conserva solo los dígitos y agrega los
 * separadores (`/`, `:`, ` - `) a medida que se escribe.
 *
 * Con AM/PM (`A` en la máscara), al completar los dígitos se agrega `AM`/`PM` según la
 * letra escrita (`a` o `p`); una hora de 13 a 23 se convierte sola (`1930` → `07:30 PM`)
 * y `00` pasa a `12 AM`. Al borrar, una marca incompleta (`P`) se quita.
 */
export function applyMask(raw: string, mask: string, deleting = false): string {
  let digits = raw.replace(/\D/g, '');
  const slots = (mask.match(/9/g) ?? []).length;
  digits = digits.slice(0, slots);
  const hasMeridiem = mask.includes('A');
  let meridiem = '';

  if (hasMeridiem && digits.length === slots) {
    const tail = raw
      .replace(/^[\s\S]*\d/, '')
      .trim()
      .toUpperCase();
    if (deleting) {
      meridiem = tail === 'AM' || tail === 'PM' ? tail : '';
    } else if (tail.startsWith('A')) {
      meridiem = 'AM';
    } else if (tail.startsWith('P')) {
      meridiem = 'PM';
    } else if (tail === '') {
      // Hora escrita en formato de 24 h: se convierte a 12 h.
      const hour = +digits.slice(-4, -2);
      if (hour >= 13 && hour <= 23) {
        digits = `${digits.slice(0, -4)}${String(hour - 12).padStart(2, '0')}${digits.slice(-2)}`;
        meridiem = 'PM';
      } else if (hour === 0) {
        digits = `${digits.slice(0, -4)}12${digits.slice(-2)}`;
        meridiem = 'AM';
      }
    }
  }

  let result = '';
  let index = 0;
  for (const char of mask) {
    if (char === 'A' || index >= digits.length) {
      break;
    }
    if (char === '9') {
      result += digits[index];
      index++;
    } else {
      result += char;
    }
  }
  return meridiem ? `${result} ${meridiem}` : result;
}

/** Texto visible de las fechas según el tipo (`dd/MM/yyyy`, `HH:mm`, `MM/yyyy`...). */
export function formatText(kind: PickerKind, dates: Date[], hour12 = false): string {
  const [first, second] = dates;
  if (!first) {
    return '';
  }
  switch (kind) {
    case 'date':
      return formatDate(first);
    case 'datetime':
      return `${formatDate(first)} ${hour12 ? formatTime12(first) : formatTime(first)}`;
    case 'time':
      return hour12 ? formatTime12(first) : formatTime(first);
    case 'month':
      return formatMonth(first);
    case 'range':
      return second ? `${formatDate(first)}${RANGE_SEPARATOR}${formatDate(second)}` : '';
  }
}

/** Resultado de leer el texto escrito: fechas válidas o el error de formato. */
export type ParseResult = { dates: Date[]; error: null } | { dates: null; error: PickerError };

/**
 * Lee el texto escrito de forma estricta: exige el formato completo
 * (día y mes con dos dígitos, año con cuatro) y que la fecha exista (31/02 no es válido).
 */
export function parseText(kind: PickerKind, text: string, hour12 = false): ParseResult {
  const spec = pickerSpec(kind, hour12);
  const formatError: ParseResult = {
    dates: null,
    error: { key: 'dateFormat', format: spec.placeholder, value: text },
  };
  if (text.length !== spec.mask.length) {
    return formatError;
  }
  const invalid: ParseResult = { dates: null, error: { key: 'dateInvalid', value: text } };

  if (kind === 'range') {
    const [startText, endText] = text.split(RANGE_SEPARATOR);
    const start = parseDayText(startText ?? '');
    const end = parseDayText(endText ?? '');
    if (!start) {
      return { dates: null, error: { key: 'dateInvalid', value: startText } };
    }
    if (!end) {
      return { dates: null, error: { key: 'dateInvalid', value: endText } };
    }
    if (start.getTime() > end.getTime()) {
      return { dates: null, error: { key: 'rangeOrder' } };
    }
    return { dates: [start, end], error: null };
  }

  let date: Date | null;
  if (kind === 'date') {
    date = parseDayText(text);
  } else if (kind === 'datetime') {
    const m = /^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}:\d{2}(?: [AP]M)?)$/.exec(text);
    const time = m ? parseClock(m[4], hour12) : null;
    date = m && time ? buildDate(+m[3], +m[2], +m[1], time[0], time[1]) : null;
  } else if (kind === 'time') {
    const time = parseClock(text, hour12);
    const today = new Date();
    date = time
      ? buildDate(today.getFullYear(), today.getMonth() + 1, today.getDate(), time[0], time[1])
      : null;
  } else {
    const m = /^(\d{2})\/(\d{4})$/.exec(text);
    date = m ? buildDate(+m[2], +m[1], 1) : null;
  }
  return date ? { dates: [date], error: null } : invalid;
}

/** `HH:mm` (24 h) o `hh:mm AM` (12 h) → `[horas, minutos]` en 24 h; `null` si no es válida. */
function parseClock(text: string, hour12: boolean): [number, number] | null {
  if (!hour12) {
    const m = /^(\d{2}):(\d{2})$/.exec(text);
    return m && +m[1] <= 23 && +m[2] <= 59 ? [+m[1], +m[2]] : null;
  }
  const m = /^(\d{2}):(\d{2}) (AM|PM)$/.exec(text);
  if (!m || +m[1] < 1 || +m[1] > 12 || +m[2] > 59) {
    return null;
  }
  const hours = (+m[1] % 12) + (m[3] === 'PM' ? 12 : 0);
  return [hours, +m[2]];
}

function parseDayText(text: string): Date | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text);
  return m ? buildDate(+m[3], +m[2], +m[1]) : null;
}

// ─── Valor del formulario ─────────────────────────────────────────────────────

/** Convierte las fechas seleccionadas en el valor que recibe el formulario. */
export function toModelValue(kind: PickerKind, dates: Date[], valueType: PickerValueType): unknown {
  if (dates.length === 0) {
    return null;
  }
  if (kind === 'range') {
    if (dates.length < 2) {
      return null;
    }
    return {
      start: toSingleValue('date', dates[0], valueType),
      end: toSingleValue('date', dates[1], valueType),
    };
  }
  return toSingleValue(kind, dates[0], valueType);
}

/** Valor de una sola fecha (`yyyy-MM-dd`, `yyyy-MM-ddTHH:mm`, `HH:mm`, `yyyy-MM` o `Date`). */
export function toSingleValue(kind: PickerKind, date: Date, valueType: PickerValueType): unknown {
  if (valueType === 'date') {
    return new Date(date.getTime());
  }
  switch (kind) {
    case 'datetime':
      return `${toIsoDate(date)}T${formatTime(date)}`;
    case 'time':
      return formatTime(date);
    case 'month':
      return toIsoDate(date).slice(0, 7);
    default:
      return toIsoDate(date);
  }
}

/**
 * Interpreta el valor recibido del formulario. Devuelve `[]` si está vacío y
 * `null` si no se pudo interpretar.
 */
export function fromModelValue(kind: PickerKind, value: unknown): Date[] | null {
  if (value === null || value === undefined || value === '') {
    return [];
  }
  if (kind === 'range') {
    let start: unknown;
    let end: unknown;
    if (Array.isArray(value)) {
      [start, end] = value;
    } else if (typeof value === 'object' && !(value instanceof Date)) {
      start = (value as { start?: unknown }).start ?? null;
      end = (value as { end?: unknown }).end ?? null;
    } else {
      return null;
    }
    if (start === null && end === null) {
      return [];
    }
    const s = toDate(start as DateLike);
    const e = toDate(end as DateLike);
    return s && e ? [s, e] : null;
  }
  if (!(value instanceof Date) && typeof value !== 'string') {
    return null;
  }
  const date = toDate(value);
  return date ? [date] : null;
}

/** Clave para comparar valores (los `Date` se comparan por su instante). */
export function valueKey(value: unknown): string {
  return JSON.stringify(value ?? null);
}

// ─── Errores ──────────────────────────────────────────────────────────────────

export const DEFAULT_PICKER_MESSAGES: PickerErrorMessages = {
  get dateFormat() { return tx('shared.incompleteDateWriteLike'); },
  get dateInvalid() { return tx('shared.valueNotValid'); },
  get dateDisabled() { return tx('shared.dateNotAvailable'); },
  get dateMin() { return tx('shared.mustAfter'); },
  get dateMax() { return tx('shared.mustBefore'); },
  get timeMin() { return tx('shared.timeMustAfter'); },
  get timeMax() { return tx('shared.timeMustBefore'); },
  get rangeOrder() { return tx('shared.startDateCannotAfterEnd'); },
  get rangeIncomplete() { return tx('shared.fillStartEndDates'); },
  get rangeMaxDays() { return tx('shared.rangeCannotExceedDays'); },
};

/** Mensaje del error, con `{format}`, `{value}` y `{limit}` reemplazados. */
export function errorMessage(error: PickerError, messages: Partial<PickerErrorMessages>): string {
  const template = messages[error.key] ?? DEFAULT_PICKER_MESSAGES[error.key];
  return template
    .replace('{format}', error.format ?? '')
    .replace('{value}', error.value ?? '')
    .replace('{limit}', error.limit ?? '');
}

/** Error en el formato de Angular: `{ dateMin: { limit: '01/10/2026' } }`. */
export function toValidationErrors(error: PickerError | null): ValidationErrors | null {
  if (!error) {
    return null;
  }
  const { key, ...params } = error;
  return { [key]: params };
}

// ─── Rangos rápidos ───────────────────────────────────────────────────────────

/** Rangos rápidos por defecto de `app-date-range-picker`. */
export const DEFAULT_RANGE_PRESETS: DateRangePreset[] = [
  {
    label: 'Hoy',
    range: () => {
      const today = startOfDay(new Date());
      return [today, today];
    },
  },
  {
    get label() { return tx('shared.yesterday'); },
    range: () => {
      const yesterday = addDays(startOfDay(new Date()), -1);
      return [yesterday, yesterday];
    },
  },
  {
    get label() { return tx('shared.last7Days'); },
    range: () => {
      const today = startOfDay(new Date());
      return [addDays(today, -6), today];
    },
  },
  {
    get label() { return tx('shared.last30Days'); },
    range: () => {
      const today = startOfDay(new Date());
      return [addDays(today, -29), today];
    },
  },
  {
    get label() { return tx('shared.month'); },
    range: () => {
      const today = new Date();
      return [startOfMonth(today), endOfMonth(today)];
    },
  },
  {
    get label() { return tx('shared.lastMonth'); },
    range: () => {
      const today = new Date();
      const previous = new Date(today.getFullYear(), today.getMonth() - 1, 1);
      return [previous, endOfMonth(previous)];
    },
  },
  {
    get label() { return tx('shared.year'); },
    range: () => {
      const year = new Date().getFullYear();
      return [new Date(year, 0, 1), new Date(year, 11, 31)];
    },
  },
];

// ─── Fechas ───────────────────────────────────────────────────────────────────

/**
 * Convierte `Date`, `'today'`, `'yyyy-MM-dd'`, `'yyyy-MM-ddTHH:mm[:ss]'`, `'yyyy-MM'`,
 * `'dd/MM/yyyy[ HH:mm]'` o `'HH:mm'` (hoy a esa hora) en `Date` local, sin desfase por UTC.
 */
export function toDate(value: DateLike | null | undefined): Date | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  if (value instanceof Date) {
    return isNaN(value.getTime()) ? null : new Date(value.getTime());
  }
  const text = value.trim();
  if (text.toLowerCase() === 'today') {
    return startOfDay(new Date());
  }
  let m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(text);
  if (m) {
    return buildDate(+m[1], +m[2], +m[3], m[4] ? +m[4] : 0, m[5] ? +m[5] : 0);
  }
  m = /^(\d{4})-(\d{2})$/.exec(text);
  if (m) {
    return buildDate(+m[1], +m[2], 1);
  }
  m = /^(\d{2})\/(\d{2})\/(\d{4})(?: (\d{2}):(\d{2}))?$/.exec(text);
  if (m) {
    return buildDate(+m[3], +m[2], +m[1], m[4] ? +m[4] : 0, m[5] ? +m[5] : 0);
  }
  m = /^(\d{2}):(\d{2})(?::\d{2})?$/.exec(text);
  if (m) {
    const today = new Date();
    return buildDate(today.getFullYear(), today.getMonth() + 1, today.getDate(), +m[1], +m[2]);
  }
  const parsed = new Date(text);
  return isNaN(parsed.getTime()) ? null : parsed;
}

/** Crea la fecha solo si existe (rechaza 31/02, mes 13, hora 24...). Mes de 1 a 12. */
export function buildDate(
  year: number,
  month: number,
  day: number,
  hours = 0,
  minutes = 0,
): Date | null {
  if (month < 1 || month > 12 || day < 1 || hours > 23 || minutes > 59) {
    return null;
  }
  const date = new Date(2000, month - 1, day, hours, minutes);
  date.setFullYear(year);
  if (date.getMonth() !== month - 1 || date.getDate() !== day) {
    return null;
  }
  return date;
}

/** "Hoy" para cada tipo: el día, la hora actual (sin segundos) o el mes. */
export function todayFor(kind: PickerKind): Date {
  const now = new Date();
  if (kind === 'datetime' || kind === 'time') {
    now.setSeconds(0, 0);
    return now;
  }
  if (kind === 'month') {
    return startOfMonth(now);
  }
  return startOfDay(now);
}

export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function startOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

export function endOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth() + 1, 0);
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

/** Días entre dos fechas contando ambas (01/10 al 01/10 = 1). */
export function daysBetween(start: Date, end: Date): number {
  const ms = startOfDay(end).getTime() - startOfDay(start).getTime();
  return Math.round(ms / 86_400_000) + 1;
}

/** `dd/MM/yyyy` */
export function formatDate(date: Date): string {
  return `${pad2(date.getDate())}/${pad2(date.getMonth() + 1)}/${date.getFullYear()}`;
}

/** `HH:mm` */
export function formatTime(date: Date): string {
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

/** `hh:mm AM` / `hh:mm PM` */
export function formatTime12(date: Date): string {
  const hours = date.getHours();
  return `${pad2(hours % 12 || 12)}:${pad2(date.getMinutes())} ${hours < 12 ? 'AM' : 'PM'}`;
}

/** `MM/yyyy` */
export function formatMonth(date: Date): string {
  return `${pad2(date.getMonth() + 1)}/${date.getFullYear()}`;
}

/** `yyyy-MM-dd` */
export function toIsoDate(date: Date): string {
  const year = String(date.getFullYear()).padStart(4, '0');
  return `${year}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function parseMinutes(value: string | null): number | null {
  if (!value) {
    return null;
  }
  const m = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  return m ? +m[1] * 60 + +m[2] : null;
}

function formatMinutes(minutes: number, hour12: boolean): string {
  const date = new Date(2000, 0, 1, Math.floor(minutes / 60), minutes % 60);
  return hour12 ? formatTime12(date) : formatTime(date);
}
