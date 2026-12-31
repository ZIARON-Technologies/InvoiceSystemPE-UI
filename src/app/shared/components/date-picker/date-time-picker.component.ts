import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { Options } from 'flatpickr/dist/types/options';
import { PickerKind } from '../../../core/models/date-picker.model';
import { IconComponent } from '../icon/icon.component';
import { PickerBase, pickerProviders } from './core/picker-base';

import { TxPipe } from '../../../core/i18n/tx.pipe';
/**
 * Fecha y hora (`dd/mm/aaaa hh:mm`, 24 h). Valor: `'yyyy-MM-ddTHH:mm'` (o `Date`).
 * Admite `minTime`, `maxTime` y `minuteStep` además de las reglas de fecha.
 *
 * Entradas, salidas y errores: ver `PickerBase` y el `README.md` de esta carpeta.
 */
@Component({
  selector: 'app-date-time-picker',
  imports: [TxPipe, NgTemplateOutlet, IconComponent],
  templateUrl: './core/picker-input.html',
  styleUrl: './core/picker-input.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: pickerProviders(() => DateTimePickerComponent),
})
export class DateTimePickerComponent extends PickerBase<string | Date> {
  protected readonly kind: PickerKind = 'datetime';

  protected override kindOptions(): Partial<Options> {
    return { enableTime: true, dateFormat: 'Y-m-d H:i' };
  }
}
