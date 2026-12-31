import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { Options } from 'flatpickr/dist/types/options';
import { PickerKind } from '../../../core/models/date-picker.model';
import { IconComponent } from '../icon/icon.component';
import { PickerBase, pickerProviders } from './core/picker-base';

import { TxPipe } from '../../../core/i18n/tx.pipe';
/**
 * Fecha simple (`dd/mm/aaaa`). Valor: `'yyyy-MM-dd'` (o `Date` con `valueType="date"`).
 *
 * Entradas, salidas y errores: ver `PickerBase` y el `README.md` de esta carpeta.
 */
@Component({
  selector: 'app-date-picker',
  imports: [TxPipe, NgTemplateOutlet, IconComponent],
  templateUrl: './core/picker-input.html',
  styleUrl: './core/picker-input.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: pickerProviders(() => DatePickerComponent),
})
export class DatePickerComponent extends PickerBase<string | Date> {
  protected readonly kind: PickerKind = 'date';

  protected override kindOptions(): Partial<Options> {
    return { dateFormat: 'Y-m-d' };
  }
}
