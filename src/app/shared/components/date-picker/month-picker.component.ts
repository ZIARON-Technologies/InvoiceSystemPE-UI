import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component } from '@angular/core';
import monthSelectPlugin from 'flatpickr/dist/plugins/monthSelect';
import { Options } from 'flatpickr/dist/types/options';
import { PickerKind } from '../../../core/models/date-picker.model';
import { IconComponent } from '../icon/icon.component';
import { PickerBase, pickerProviders } from './core/picker-base';

import { TxPipe } from '../../../core/i18n/tx.pipe';
/**
 * Mes y año (`mm/aaaa`). Valor: `'yyyy-MM'` (o `Date` del día 1).
 * Usa `minDate`/`maxDate`; los bloqueos por día no aplican.
 *
 * Entradas, salidas y errores: ver `PickerBase` y el `README.md` de esta carpeta.
 */
@Component({
  selector: 'app-month-picker',
  imports: [TxPipe, NgTemplateOutlet, IconComponent],
  templateUrl: './core/picker-input.html',
  styleUrl: './core/picker-input.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: pickerProviders(() => MonthPickerComponent),
})
export class MonthPickerComponent extends PickerBase<string | Date> {
  protected readonly kind: PickerKind = 'month';

  protected override kindOptions(): Partial<Options> {
    return { plugins: [monthSelectPlugin({ shorthand: true, dateFormat: 'Y-m' })] };
  }
}
