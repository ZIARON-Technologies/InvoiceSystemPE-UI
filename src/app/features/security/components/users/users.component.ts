import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';

import { AccessRole, CompanyUserSummary } from '../../../../core/models/security.model';
import { SecurityApi } from '../../../../core/services/api/security.api';
import { SessionService } from '../../../../core/services/ui/session.service';
import { ConfirmService } from '../../../../core/services/ui/confirm.service';
import { ToastService } from '../../../../core/services/ui/toast.service';
import { errorMessage } from '../../../../core/utils/api-errors';
import { applyErrorsApi, fieldError, nullOText } from '../../../../core/utils/forms';
import { initial, fullName } from '../../../../core/utils/text';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { ModalComponent } from '../../../../shared/components/modal/modal.component';

import { TxPipe } from '../../../../core/i18n/tx.pipe';
import { tx } from '../../../../core/i18n/tx';
/**
 * Usuarios con acceso a la empresa activa. Se agregan por correo: si la persona ya tiene cuenta recibe
 * el acceso al instante; si no, se crea con una contraseña temporal que se muestra una sola vez.
 * Nadie cambia ni quita su propio acceso, y la empresa conserva siempre un administrador activo (la API
 * lo controla).
 */
@Component({
  selector: 'app-users',
  imports: [TxPipe, ReactiveFormsModule, DatePipe, RouterLink, IconComponent, ModalComponent],
  templateUrl: './users.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UsersComponent {
  private readonly api = inject(SecurityApi);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  private readonly fb = inject(FormBuilder);
  protected readonly session = inject(SessionService);

  protected readonly users = signal<CompanyUserSummary[]>([]);
  protected readonly roles = signal<AccessRole[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly activeItems = computed(() => this.users().filter((u) => u.active).length);

  protected readonly fullName = fullName;
  protected readonly initial = (u: CompanyUserSummary) => initial(fullName(u));

  // Agregar
  protected readonly adding = signal(false);
  protected readonly newSaving = signal(false);
  protected readonly newSent = signal(false);
  protected readonly newItem = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    publicIdRole: ['', Validators.required],
    names: ['', Validators.maxLength(80)],
    paternalSurname: ['', Validators.maxLength(80)],
    maternalSurname: ['', Validators.maxLength(80)],
  });
  /** La API avisó que el correo aún no tiene cuenta: se piden nombres y apellidos. */
  protected readonly asksNames = signal(false);
  /** Contraseña temporal (cuenta nueva o acceso restablecido): se muestra una sola vez. */
  protected readonly temporaryPassword = signal<{
    email: string;
    password: string;
    reset?: boolean;
    deactivatedVerification?: boolean;
  } | null>(null);
  protected readonly resetting = signal<string | null>(null);

  // Editar
  protected readonly editing = signal<CompanyUserSummary | null>(null);
  protected readonly accessSaving = signal(false);
  protected readonly access = this.fb.nonNullable.group({
    publicIdRole: ['', Validators.required],
    active: [true],
  });

  constructor() {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.loadError.set(null);
    forkJoin({ users: this.api.users(), roles: this.api.roles() }).subscribe({
      next: ({ users, roles }) => {
        this.users.set(users);
        this.roles.set(roles);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loadError.set(errorMessage(error, tx('security.weCouldNotLoadUsers')));
        this.loading.set(false);
      },
    });
  }

  protected openNew(): void {
    const issuer = this.roles().find((p) => p.name === tx('security.salesperson')) ?? this.roles()[0];
    this.newItem.reset({
      email: '',
      publicIdRole: issuer?.publicId ?? '',
      names: '',
      paternalSurname: '',
      maternalSurname: '',
    });
    this.newSent.set(false);
    this.asksNames.set(false);
    this.adding.set(true);
  }

  protected newError(
    field: 'email' | 'publicIdRole' | 'names' | 'paternalSurname' | 'maternalSurname',
  ): string | null {
    return fieldError(this.newItem.controls[field], this.newSent(), {
      required: field === 'email' ? tx('security.enterPersonSEmail') : tx('security.chooseRole'),
      email: tx('common.emailDoesNotLookValid'),
      maxlength: tx('common.maximum80Characters'),
    });
  }

  protected async add(): Promise<void> {
    this.newSent.set(true);
    if (this.newItem.invalid || this.newSaving()) {
      return;
    }
    const v = this.newItem.getRawValue();
    const confirmed = await this.confirm.ask({
      title: tx('security.giveAccessUser'),
      message: tx('security.willAbleSignCompanyChosen', { email: v.email.trim() }),
      accept: tx('security.yesGiveAccess'),
    });
    if (!confirmed) {
      return;
    }
    this.newSaving.set(true);
    this.api
      .addUser({
        email: v.email.trim(),
        publicIdRole: v.publicIdRole,
        names: nullOText(v.names),
        paternalSurname: nullOText(v.paternalSurname),
        maternalSurname: nullOText(v.maternalSurname),
      })
      .subscribe({
        next: ({ user, temporaryPassword, sentInvitation }) => {
          this.newSaving.set(false);
          this.adding.set(false);
          this.users.update((list) =>
            [...list, user].sort((a, b) => a.names.localeCompare(b.names)),
          );
          if (temporaryPassword) {
            this.temporaryPassword.set({ email: user.email, password: temporaryPassword });
          } else if (sentInvitation) {
            this.toast.show(
              tx('security.doneWeSentInvitationCreate', { email: user.email }),
              'ok',
            );
          } else {
            this.toast.show(tx('security.doneNowHasAccessCompany', { names: user.names }), 'ok');
          }
        },
        error: (error: unknown) => {
          this.newSaving.set(false);
          if (applyErrorsApi(this.newItem, error)) {
            // Si faltan nombres o apellidos es porque el correo aún no tiene cuenta.
            this.asksNames.set(this.newItem.controls.names.hasError('api') || this.asksNames());
            return;
          }
          this.toast.show(errorMessage(error), 'err');
        },
      });
  }

  protected async copyPassword(): Promise<void> {
    const datum = this.temporaryPassword();
    if (!datum) {
      return;
    }
    try {
      await navigator.clipboard.writeText(datum.password);
      this.toast.show(tx('security.weCopiedTemporaryPassword'), 'ok');
    } catch {
      this.toast.show(tx('security.couldNotCopiedSelectCopy'), 'err');
    }
  }

  protected openEdit(user: CompanyUserSummary): void {
    this.access.reset({ publicIdRole: user.role.publicId, active: user.active });
    this.editing.set(user);
  }

  protected async saveAccess(): Promise<void> {
    const user = this.editing();
    if (!user || this.accessSaving()) {
      return;
    }
    const confirmed = await this.confirm.ask({
      title: tx('security.saveAccess'),
      message: tx('security.accessCompanyWillUpdated', { user: fullName(user) }),
      accept: tx('common.yesSave'),
    });
    if (!confirmed) {
      return;
    }
    this.accessSaving.set(true);
    this.api.updateAccess(user.publicId, this.access.getRawValue()).subscribe({
      next: (updated) => {
        this.accessSaving.set(false);
        this.editing.set(null);
        this.users.update((list) =>
          list.map((u) => (u.publicId === updated.publicId ? updated : u)),
        );
        this.toast.show(tx('security.accessUpdated', { updated: fullName(updated) }), 'ok');
      },
      error: (error: unknown) => {
        this.accessSaving.set(false);
        this.toast.show(errorMessage(error), 'err');
      },
    });
  }

  /** Contraseña temporal nueva para quien perdió su contraseña o su teléfono (solo cuentas de esta cuenta). */
  protected async reset(user: CompanyUserSummary): Promise<void> {
    if (this.resetting()) {
      return;
    }
    const confirmed = await this.confirm.ask({
      title: tx('security.resetAccess2'),
      message: tx('security.willReceiveNewTemporaryPassword', { user: fullName(user) }),
      accept: tx('security.yesReset'),
      danger: true,
    });
    if (!confirmed) {
      return;
    }
    this.resetting.set(user.publicId);
    this.api.resetAccess(user.publicId).subscribe({
      next: (result) => {
        this.resetting.set(null);
        this.users.update((list) =>
          list.map((u) =>
            u.publicId === user.publicId ? { ...u, mustChangePassword: true } : u,
          ),
        );
        this.temporaryPassword.set({
          email: user.email,
          password: result.temporaryPassword,
          reset: true,
          deactivatedVerification: result.deactivatedVerification,
        });
      },
      error: (error: unknown) => {
        this.resetting.set(null);
        this.toast.show(errorMessage(error), 'err');
      },
    });
  }

  protected async remove(user: CompanyUserSummary): Promise<void> {
    const confirmed = await this.confirm.ask({
      title: tx('security.removeAccess3'),
      message: tx('security.willNoLongerAbleSign', { user: fullName(user), legalName: this.session.activeCompany()?.legalName }),
      accept: tx('security.yesRemoveAccess'),
      danger: true,
    });
    if (!confirmed) {
      return;
    }
    this.api.removeAccess(user.publicId).subscribe({
      next: () => {
        this.users.update((list) => list.filter((u) => u.publicId !== user.publicId));
        this.toast.show(tx('security.accessRemoved', { user: fullName(user) }), 'ok');
      },
      error: (error: unknown) => this.toast.show(errorMessage(error), 'err'),
    });
  }
}
