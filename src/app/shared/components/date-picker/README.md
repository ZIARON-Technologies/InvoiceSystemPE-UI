# Selectores de fecha (`shared/components/date-picker`)

Componentes reutilizables construidos sobre [flatpickr](https://flatpickr.js.org/) (4.6.13).
El campo de texto es propio: se escribe solo con números (las barras se agregan solas),
el formato es estricto y la validación se agrega al `FormControl`. flatpickr solo dibuja
el calendario, que respeta el tema claro/oscuro (estilos `.ui-picker` y `.app-picker-calendar` en `src/styles.css`, sección 7).

| Selector                  | Texto visible                                | Valor (`valueType="string"`, por defecto) |
| ------------------------- | -------------------------------------------- | ----------------------------------------- |
| `<app-date-picker>`       | `dd/mm/aaaa`                                 | `'yyyy-MM-dd'`                            |
| `<app-date-time-picker>`  | `dd/mm/aaaa hh:mm AM`                        | `'yyyy-MM-ddTHH:mm'`                      |
| `<app-time-picker>`       | `hh:mm AM` (o `hh:mm` con `hourCycle="h24"`) | `'HH:mm'`                                 |
| `<app-month-picker>`      | `mm/aaaa`                                    | `'yyyy-MM'`                               |
| `<app-date-range-picker>` | `dd/mm/aaaa - dd/mm/aaaa` o dos campos       | `{ start, end }` (`'yyyy-MM-dd'`)         |

Con `valueType="date"` se emiten objetos `Date` (hora local). El valor recibido puede ser
`Date`, ISO (`'yyyy-MM-dd'`, `'yyyy-MM-ddTHH:mm'`...) o `'dd/MM/yyyy'`. Vacío = `null`.

## Uso

```html
<!-- Reactive Forms -->
<app-date-picker formControlName="fecha" inputId="fecha" />

<!-- Sin formulario -->
<app-date-picker [(value)]="fecha" size="sm" ariaLabel="Fecha" />

<!-- Reglas -->
<app-date-picker
  formControlName="fecha"
  minDate="today"
  maxDate="2026-12-31"
  [disabledDates]="['2026-10-30', { from: '2026-11-10', to: '2026-11-12' }]"
  [disabledWeekdays]="[0, 6]"
  [disableFn]="esFeriado"
/>

<app-date-time-picker formControlName="salida" minTime="08:00" maxTime="18:00" [minuteStep]="15" />
<app-time-picker formControlName="hora" />
<app-month-picker formControlName="periodo" maxDate="today" />

<!-- Rangos (filtros, reportes, dashboards) -->
<app-date-range-picker formControlName="rango" [maxDays]="31" maxDate="today" />
<app-date-range-picker formControlName="rango" layout="split" separatorText="al" />
<app-date-range-picker formControlName="rango" [presets]="misRangos" />
```

## Entradas comunes

| Entrada                 | Por defecto   | Descripción                                                                               |
| ----------------------- | ------------- | ----------------------------------------------------------------------------------------- |
| `value`                 | `null`        | Valor two-way `[(value)]` (con formularios usar `formControlName` / `ngModel`).           |
| `valueType`             | `'string'`    | `'string'` (ISO sin zona horaria) o `'date'`.                                             |
| `minDate` / `maxDate`   | `null`        | Límites incluidos: `Date`, `'yyyy-MM-dd'`, `'dd/MM/yyyy'` o `'today'`.                    |
| `disabledDates`         | `[]`          | Fechas sueltas o rangos `{ from, to }` bloqueados.                                        |
| `disabledWeekdays`      | `[]`          | Días de la semana bloqueados (0 = domingo … 6 = sábado).                                  |
| `disableFn`             | `null`        | `(date: Date) => boolean`; `true` bloquea el día.                                         |
| `minTime` / `maxTime`   | `null`        | `'HH:mm'` (selectores con hora).                                                          |
| `minuteStep`            | `1`           | Salto de minutos en el reloj del calendario.                                              |
| `hourCycle`             | `'h12'`       | `'h12'` (`08:30 PM`; se escribe `0830p` o `2030`) o `'h24'`. El valor siempre es de 24 h. |
| `allowInput`            | `true`        | `false` = solo se elige en el calendario.                                                 |
| `clearable`             | `true`        | ✕ en el campo y botón "Limpiar" en el calendario.                                         |
| `showToday`             | `true`        | Botón "Hoy" / "Ahora" en el calendario.                                                   |
| `size`                  | `'md'`        | `'sm'`, `'md'` o `'lg'`.                                                                  |
| `placeholder`           | formato       | Texto de ayuda (por defecto `dd/mm/aaaa`, `hh:mm`...).                                    |
| `inputId` / `ariaLabel` | auto / `null` | Para `<label for>` o nombre accesible.                                                    |
| `disabled`              | `false`       | Deshabilitar sin formulario (con formularios: `control.disable()`).                       |
| `invalid`               | `false`       | Fuerza el estilo de error (p. ej. `required` del padre).                                  |
| `showErrors`            | `true`        | Muestra el mensaje de error bajo el campo.                                                |
| `errorMessages`         | —             | Reemplaza mensajes; admite `{format}`, `{value}` y `{limit}`.                             |

Salidas: `opened`, `closed`, `blurred`. Métodos públicos: `open()`, `close()`, `toggle()`, `clear()`, `focus()`.

### Solo `app-date-range-picker`

| Entrada                                                                 | Por defecto                                                      | Descripción                                                                                                      |
| ----------------------------------------------------------------------- | ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `layout`                                                                | `'single'`                                                       | `'single'` (un campo) o `'split'` (desde / hasta, cada uno con su calendario).                                   |
| `maxDays`                                                               | `null`                                                           | Máximo de días del rango contando ambos extremos.                                                                |
| `allowPartial`                                                          | `false`                                                          | En `split`, permite completar solo un extremo.                                                                   |
| `presets`                                                               | Hoy, Ayer, Últimos 7 / 30 días, Este mes, Mes anterior, Este año | Menú ⚡ (`DateRangePreset { label, range: () => [inicio, fin] }`). Se deshabilitan los que incumplen las reglas. |
| `showPresets`                                                           | `true`                                                           | Muestra el menú ⚡.                                                                                              |
| `placeholder` / `startPlaceholder` / `endPlaceholder` / `separatorText` | — / — / — / `'al'`                                               | Textos del campo único o de los dos campos.                                                                      |

## Validación

Los selectores agregan sus errores al control (además de los validadores del formulario, p. ej. `Validators.required`):

| Clave                 | Cuándo                                                          |
| --------------------- | --------------------------------------------------------------- |
| `dateFormat`          | Texto incompleto (se marca al salir del campo).                 |
| `dateInvalid`         | La fecha u hora no existe (31/02, mes 13, 25:00).               |
| `dateDisabled`        | Fecha bloqueada (fecha, rango, día de la semana o `disableFn`). |
| `dateMin` / `dateMax` | Fuera de `minDate` / `maxDate` (`{ limit: 'dd/mm/aaaa' }`).     |
| `timeMin` / `timeMax` | Fuera de `minTime` / `maxTime`.                                 |
| `rangeOrder`          | Inicio posterior al fin.                                        |
| `rangeIncomplete`     | Falta un extremo (`split` sin `allowPartial`).                  |
| `rangeMaxDays`        | El rango supera `maxDays`.                                      |

Mientras el texto no es válido el control recibe `null`, así un formulario inválido nunca
envía una fecha mal escrita. Un valor cargado desde el formulario que incumple las reglas se
muestra tal cual y se marca con el error correspondiente.

## Teclado

`↓` abre el calendario (y con el calendario abierto entra a los días) · flechas para moverse ·
`Enter` elige · `Esc` cierra sin cerrar el modal que contiene el campo · `Tab` sale.
