import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { Options } from 'flatpickr/dist/types/options';
import { DateRangeValue, PickerKind } from '../../../core/models/date-picker.model';
import { IconComponent } from '../icon/icon.component';
import { PickerBase, pickerProviders } from './core/picker-base';

import { TxPipe } from '../../../core/i18n/tx.pipe';
/**
 * Rango en un solo campo (`dd/mm/aaaa - dd/mm/aaaa`). Valor: `{ start, end }`.
 * Normalmente se usa a través de `app-date-range-picker` (menú de rangos rápidos, máximo de días...).
 *
 * Entradas, salidas y errores: ver `PickerBase` y el `README.md` de esta carpeta.
 */
@Component({
  selector: 'app-date-range-input',
  imports: [TxPipe, NgTemplateOutlet, IconComponent],
  templateUrl: './core/picker-input.html',
  styleUrl: './core/picker-input.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: pickerProviders(() => DateRangeInputComponent),
})
export class DateRangeInputComponent extends PickerBase<DateRangeValue<string | Date>> {
  protected readonly kind: PickerKind = 'range';

  protected override kindOptions(): Partial<Options> {
    return { mode: 'range', dateFormat: 'Y-m-d' };
  }
}
