import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';

import { SecurityEvent } from '../../../../core/models/account-security.model';
import { AccountSecurityApi } from '../../../../core/services/api/account-security.api';
import { errorMessage } from '../../../../core/utils/api-errors';
import { IconComponent } from '../../../../shared/components/icon/icon.component';

import { TxPipe } from '../../../../core/i18n/tx.pipe';
import { tx } from '../../../../core/i18n/tx';
/**
 * "Actividad reciente" de la cuenta (Mi perfil): inicios de sesión, intentos fallidos, bloqueos y cambios de
 * seguridad. Lo que conviene revisar (intento fallido, equipo nuevo, bloqueo) va marcado, con la indicación de
 * cambiar la contraseña si no fue la persona.
 */
@Component({
  selector: 'app-account-activity',
  imports: [TxPipe, DatePipe, IconComponent],
  template: `
    <section class="ui-card" aria-labelledby="activity-title">
      <div class="ui-card-header">
        <span class="ui-kpi-icon"><app-icon name="history" [size]="17" /></span>
        <div class="min-w-0 flex-1">
          <h2 class="ui-card-title" id="activity-title">{{ 'my-profile.recentActivity' | tx }}</h2>
          <div class="ui-card-subtitle">
            {{ 'my-profile.ifSeeSomethingDidNot' | tx }}
          </div>
        </div>
      </div>
      @if (loading()) {
        <div class="ui-empty">
          <app-icon name="loader-circle" [size]="20" class="ui-spin" />{{ 'common.loadingActivity' | tx }}
        </div>
      } @else if (error(); as message) {
        <div class="p-[1.15rem]">
          <div class="ui-alert is-err">
            <app-icon name="circle-alert" [size]="17" /><span>{{ message }}</span>
            <button type="button" class="ui-btn ui-btn-ghost ui-btn-sm" (click)="load()">
              {{ 'common.retry' | tx }}
            </button>
          </div>
        </div>
      } @else if (events().length === 0) {
        <div class="ui-empty">{{ 'my-profile.thereNoRecordedActivityYet' | tx }}</div>
      } @else {
        <ul class="m-0 flex list-none flex-col p-0">
          @for (event of events(); track $index) {
            <li
              class="flex items-start gap-3 border-b border-line px-[1.15rem] py-3 last:border-b-0"
            >
              <span
                class="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full"
                [class]="event.alert ? 'bg-warn-bg text-warn' : 'bg-surface-2 text-muted'"
                ><app-icon [name]="event.alert ? 'shield-alert' : 'circle-check'" [size]="16"
              /></span>
              <div class="min-w-0 flex-1">
                <span class="block">{{ event.description }}</span>
                <span class="text-xs text-dim">
                  {{ event.date | date: 'dd/MM/yyyy HH:mm' }}
                  @if (event.ip) {
                    · IP {{ event.ip }}
                  }
                </span>
              </div>
            </li>
          }
        </ul>
      }
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccountActivityComponent {
  private readonly api = inject(AccountSecurityApi);

  protected readonly events = signal<SecurityEvent[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);

  constructor() {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.activity().subscribe({
      next: (events) => {
        this.events.set(events);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.error.set(errorMessage(error, tx('my-profile.weCouldNotLoadAccount')));
        this.loading.set(false);
      },
    });
  }
}
