import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';

import { IconComponent } from '../../../../shared/components/icon/icon.component';

import { TxPipe } from '../../../../core/i18n/tx.pipe';
@Component({
  selector: 'app-not-found',
  imports: [TxPipe, RouterLink, IconComponent],
  template: `
    <section class="ui-card flex flex-col items-center gap-3 px-6 py-14 text-center">
      <span class="font-mono text-sm tracking-widest text-dim">ERROR 404</span>
      <h2 class="m-0 font-display text-xl font-semibold tracking-tight">
        {{ 'errors.weCouldNotFindPage' | tx }}
      </h2>
      <p class="m-0 text-muted">{{ 'errors.checkAddressGoBackStart' | tx }}</p>
      <a routerLink="/start" class="ui-btn ui-btn-primary"
        ><app-icon name="house" [size]="16" />{{ 'common.goStart' | tx }}</a
      >
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotFoundComponent {}
