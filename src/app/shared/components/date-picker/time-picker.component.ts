import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { Options } from 'flatpickr/dist/types/options';
import { PickerKind } from '../../../core/models/date-picker.model';
import { IconComponent } from '../icon/icon.component';
import { PickerBase, pickerProviders } from './core/picker-base';

import { TxPipe } from '../../../core/i18n/tx.pipe';
/**
 * Solo hora (`hh:mm`, 24 h). Valor: `'HH:mm'` (o `Date` de hoy a esa hora).
 * Admite `minTime`, `maxTime` y `minuteStep`.
 *
 * Entradas, salidas y errores: ver `PickerBase` y el `README.md` de esta carpeta.
 */
@Component({
  selector: 'app-time-picker',
  imports: [TxPipe, NgTemplateOutlet, IconComponent],
  templateUrl: './core/picker-input.html',
  styleUrl: './core/picker-input.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: pickerProviders(() => TimePickerComponent),
})
export class TimePickerComponent extends PickerBase<string | Date> {
  protected readonly kind: PickerKind = 'time';

  protected override kindOptions(): Partial<Options> {
    return { enableTime: true, noCalendar: true, dateFormat: 'H:i' };
  }
}
