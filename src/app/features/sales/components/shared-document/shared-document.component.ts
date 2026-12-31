import { CurrencyPipe, DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';

import { PublicSharedDocument } from '../../../../core/models/document.model';
import { DocumentsApi } from '../../../../core/services/api/documents.api';
import { saveFile } from '../../../../core/utils/files';
import { IconComponent } from '../../../../shared/components/icon/icon.component';

import { TxPipe } from '../../../../core/i18n/tx.pipe';
/** Pantalla sin sesión que muestra la información mínima de un comprobante compartido mediante token temporal. */
@Component({
  selector: 'app-shared-document',
  imports: [TxPipe, CurrencyPipe, DatePipe, IconComponent],
  templateUrl: './shared-document.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SharedDocumentComponent {
  private readonly api = inject(DocumentsApi);
  private readonly route = inject(ActivatedRoute);

  protected readonly document = signal<PublicSharedDocument | null>(null);
  protected readonly loading = signal(true);
  protected readonly notAvailable = signal(false);
  protected readonly downloading = signal(false);
  private readonly token = this.route.snapshot.paramMap.get('token') ?? '';

  constructor() {
    this.api.getShared(this.token).subscribe({
      next: (document) => {
        this.document.set(document);
        this.loading.set(false);
      },
      error: () => {
        this.notAvailable.set(true);
        this.loading.set(false);
      },
    });
  }

  /** Descarga el PDF solo cuando el token temporal sigue siendo válido. */
  protected downloadPdf(): void {
    if (this.downloading()) {
      return;
    }
    this.downloading.set(true);
    this.api.downloadSharedPdf(this.token).subscribe({
      next: (response) => {
        this.downloading.set(false);
        saveFile(response, 'electronic-document.pdf');
      },
      error: () => {
        this.downloading.set(false);
        this.notAvailable.set(true);
      },
    });
  }
}
