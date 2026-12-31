import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { CompanyData, CompanyDetail, Ubigeo } from '../../../../core/models/company.model';
import { CompaniesApi } from '../../../../core/services/api/companies.api';
import { AuthService } from '../../../../core/services/auth/auth.service';
import { ConfirmService } from '../../../../core/services/ui/confirm.service';
import { ToastService } from '../../../../core/services/ui/toast.service';
import { errorMessage } from '../../../../core/utils/api-errors';
import { applyErrorsApi, fieldError, nullOText } from '../../../../core/utils/forms';
import { validRuc } from '../../../../core/utils/ruc';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { UbigeoSelectComponent } from '../../../../shared/components/ubigeo-select/ubigeo-select.component';
import { CompanyActionsComponent } from '../company-actions/company-actions.component';

type Field = keyof CompanyData;

/**
 * Aviso cuando SUNAT reporta el RUC con baja o como no habido: con esa ficha no se pueden emitir comprobantes
 * electrónicos. Solo informa; quien registra decide.
 */
function rucStatusNotice(
  status: string | null,
  condition: string | null,
): { type: 'warn'; text: string } | null {
  const est = (status ?? '').trim().toUpperCase();
  const cond = (condition ?? '').trim().toUpperCase();
  const problems: string[] = [];
  if (est && est !== 'ACTIVO') {
    problems.push(`estado ${est}`);
  }
  if (cond && cond !== 'HABIDO') {
    problems.push(`condición ${cond}`);
  }
  return problems.length === 0
    ? null
    : {
        type: 'warn',
        text: `SUNAT reporta este RUC con ${problems.join(' y ')}. Así no podrá emitir comprobantes electrónicos: revisa su ficha RUC antes de continuar.`,
      };
}

/**
 * Registrar una empresa o editar la empresa activa (/configuracion/empresa). Al registrarla, la sesión pasa a esa
 * empresa. En el asistente de inicio (`asistente`) se empieza por el RUC: con él se traen de SUNAT la razón social y
 * el domicilio, y recién entonces se muestran los demás campos (o al elegir "Completar a mano"); el contacto queda
 * plegado como opcional y, al registrarla, se avisa con `registrada` para pasar al siguiente paso.
 */
@Component({
  selector: 'app-company-form',
  imports: [
    NgTemplateOutlet,
    ReactiveFormsModule,
    RouterLink,
    IconComponent,
    UbigeoSelectComponent,
    CompanyActionsComponent,
  ],
  templateUrl: './company-form.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CompanyFormComponent implements OnInit {
  private readonly api = inject(CompaniesApi);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  private readonly fb = inject(FormBuilder);

  /** De la ruta (`data.modo`). */
  readonly mode = input<'register' | 'edit'>('register');
  /** Dentro del asistente de inicio: empieza por el RUC y avisa con `registrada` en vez de navegar. */
  readonly wizard = input(false);
  /** Empresa recién registrada en el asistente (la sesión ya trabaja con ella). */
  readonly registered = output<CompanyDetail>();

  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly queryingRuc = signal(false);
  /** Resultado de consultar el RUC: aviso si SUNAT no lo encontró o si no está activo y habido. */
  protected readonly rucNotice = signal<{ type: 'warn' | 'err'; text: string } | null>(null);
  /** Último RUC consultado, para no repetir la consulta al salir del campo sin cambiarlo. */
  private queriedRuc = '';
  protected readonly sent = signal(false);
  protected readonly company = signal<CompanyDetail | null>(null);
  /** En el asistente, los campos después del RUC se muestran tras consultarlo o al pedir completarlos a mano. */
  private readonly manoAData = signal(false);
  protected readonly showData = computed(() => !this.wizard() || this.manoAData());
  protected readonly initialUbigeo = signal<Ubigeo | null>(null);
  protected readonly errorGeneral = signal<string | null>(null);
  /** Logo: el actual (o el elegido, para la vista previa) y lo que falta guardar al confirmar el formulario. */
  protected readonly logoPreview = signal<string | null>(null);
  protected readonly errorLogo = signal<string | null>(null);
  private newLogo: string | null = null;
  private removeLogo = false;

  protected readonly form = this.fb.nonNullable.group({
    ruc: [
      '',
      [Validators.required, (c: { value: string }) => (validRuc(c.value) ? null : { ruc: true })],
    ],
    legalName: ['', [Validators.required, Validators.maxLength(200)]],
    tradeName: ['', Validators.maxLength(200)],
    address: ['', [Validators.required, Validators.maxLength(250)]],
    neighborhood: ['', Validators.maxLength(100)],
    ubigeo: ['', Validators.required],
    email: ['', [Validators.email, Validators.maxLength(254)]],
    phone: ['', Validators.pattern(/^\+?[0-9 ()-]{6,20}$/)],
    detractionAccount: ['', Validators.pattern(/^\d[\d-]{4,29}$/)],
  });

  ngOnInit(): void {
    if (this.mode() === 'edit') {
      this.form.controls.ruc.disable();
      this.loading.set(true);
      this.api.getLogo().subscribe({
        next: (logo) =>
          this.logoPreview.set(
            logo.base64Content
              ? `data:${logo.contentType};base64,${logo.base64Content}`
              : null,
          ),
        error: () => undefined,
      });
      this.api.getCurrent().subscribe({
        next: (company) => this.load(company),
        error: (error: unknown) => {
          this.loading.set(false);
          this.errorGeneral.set(
            errorMessage(error, 'No pudimos cargar los datos de la empresa.'),
          );
        },
      });
    }
  }

  protected error(field: Field): string | null {
    return fieldError(this.form.controls[field], this.sent(), MESSAGES[field]);
  }

  protected digitOnly(event: Event): void {
    const field = event.target as HTMLInputElement;
    const clean = field.value.replace(/\D/g, '').slice(0, 11);
    if (clean !== field.value) {
      this.form.controls.ruc.setValue(clean);
    }
  }

  protected queryRuc(event?: Event): void {
    event?.preventDefault();
    if (this.mode() !== 'register' || this.queryingRuc()) {
      return;
    }
    const ruc = this.form.controls.ruc.value.trim();
    if (!validRuc(ruc)) {
      this.rucNotice.set(null);
      return;
    }
    if (ruc === this.queriedRuc && !event) {
      return;
    }
    this.queriedRuc = ruc;
    this.rucNotice.set(null);
    this.queryingRuc.set(true);
    this.api.queryRuc(ruc).subscribe({
      next: (data) => {
        this.form.patchValue({
          legalName: data.legalName,
          address: data.address ?? '',
          neighborhood: data.neighborhood ?? '',
          ubigeo: data.ubigeo ?? '',
        });
        if (data.ubigeo && data.district && data.province && data.department) {
          this.initialUbigeo.set({
            code: data.ubigeo,
            district: data.district,
            province: data.province,
            department: data.department,
          });
        }
        this.rucNotice.set(rucStatusNotice(data.status, data.condition));
        this.queryingRuc.set(false);
        this.completeAMano(false);
      },
      error: (error: unknown) => {
        this.queryingRuc.set(false);
        this.completeAMano(false);
        this.rucNotice.set({
          type: 'err',
          text:
            error instanceof HttpErrorResponse && error.status === 404
              ? 'No encontramos ese RUC en SUNAT. Revisa el número o completa los datos a mano.'
              : `${errorMessage(error, 'No pudimos consultar el RUC en SUNAT.')} Puedes completar los datos a mano.`,
        });
      },
    });
  }

  /** Muestra los demás campos del asistente; con `enfocar`, lleva el cursor a la razón social. */
  protected completeAMano(focus = true): void {
    this.manoAData.set(true);
    if (focus) {
      setTimeout(() => document.getElementById('legalName')?.focus());
    }
  }

  protected async save(): Promise<void> {
    this.sent.set(true);
    this.errorGeneral.set(null);
    if (this.form.invalid) {
      this.manoAData.set(true);
    }
    if (this.form.invalid || this.saving()) {
      document.querySelector<HTMLElement>('.ui-input.is-invalid, .ui-input.ng-invalid')?.focus();
      return;
    }
    const v = this.form.getRawValue();
    const data: CompanyData = {
      ruc: v.ruc,
      legalName: v.legalName.trim(),
      tradeName: nullOText(v.tradeName),
      address: v.address.trim(),
      neighborhood: nullOText(v.neighborhood),
      ubigeo: v.ubigeo,
      email: nullOText(v.email),
      phone: nullOText(v.phone),
      detractionAccount: nullOText(v.detractionAccount),
    };

    const register = this.mode() === 'register';
    const confirmed = await this.confirm.ask(
      register
        ? {
            title: '¿Registrar la empresa?',
            message: `Se registrará ${data.legalName} (RUC ${data.ruc}) y empezarás a trabajar con ella.`,
            accept: 'Sí, registrar',
          }
        : {
            title: '¿Guardar los cambios?',
            message: `Se actualizarán los datos de ${data.legalName}.`,
            accept: 'Sí, guardar',
          },
    );
    if (!confirmed) {
      return;
    }

    this.saving.set(true);
    try {
      if (this.mode() === 'register') {
        const company = await firstValueFrom(this.api.register(data));
        // La sesión pasa a la empresa nueva (el token lleva su perfil Administrador).
        await firstValueFrom(this.auth.changeCompany(company.publicId));
        await this.saveLogo();
        this.toast.show(
          `Listo: ${company.legalName} quedó registrada y ya trabajas con ella`,
          'ok',
        );
        if (this.wizard()) {
          this.registered.emit(company);
        } else {
          void this.router.navigateByUrl('/settings/guided-setup');
        }
      } else {
        const company = await firstValueFrom(this.api.updateCurrent(data));
        await this.saveLogo();
        // Renueva la sesión para que el header muestre el nombre actualizado.
        await firstValueFrom(this.auth.renew());
        this.load(company);
        this.toast.show('Guardamos los datos de la empresa.', 'ok');
      }
    } catch (error) {
      if (!applyErrorsApi(this.form, error)) {
        this.errorGeneral.set(errorMessage(error));
      }
    } finally {
      this.saving.set(false);
    }
  }

  /** PNG o JPG de hasta 500 KB; se guarda junto con los demás datos al confirmar. */
  protected chooseLogo(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    this.errorLogo.set(null);
    if (!file) {
      return;
    }
    if (!['image/png', 'image/jpeg'].includes(file.type) || file.size > 500 * 1024) {
      this.errorLogo.set('Elige una imagen PNG o JPG de hasta 500 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const url = String(reader.result);
      this.logoPreview.set(url);
      this.newLogo = url.substring(url.indexOf(',') + 1);
      this.removeLogo = false;
      this.form.markAsDirty();
    };
    reader.readAsDataURL(file);
  }

  protected removeChosenLogo(): void {
    this.logoPreview.set(null);
    this.newLogo = null;
    this.removeLogo = true;
    this.form.markAsDirty();
  }

  /** Aplica el cambio de logo pendiente (la sesión ya trabaja con la empresa). */
  private async saveLogo(): Promise<void> {
    if (this.newLogo) {
      await firstValueFrom(this.api.saveLogo(this.newLogo));
    } else if (this.removeLogo) {
      await firstValueFrom(this.api.removeLogo());
    }
    this.newLogo = null;
    this.removeLogo = false;
  }

  private load(company: CompanyDetail): void {
    this.company.set(company);
    this.initialUbigeo.set({
      code: company.ubigeo,
      department: company.department,
      province: company.province,
      district: company.district,
    });
    this.form.reset({
      ruc: company.ruc,
      legalName: company.legalName,
      tradeName: company.tradeName ?? '',
      address: company.address,
      neighborhood: company.neighborhood ?? '',
      ubigeo: company.ubigeo,
      email: company.email ?? '',
      phone: company.phone ?? '',
      detractionAccount: company.detractionAccount ?? '',
    });
    this.sent.set(false);
    this.loading.set(false);
  }
}

const MESSAGES: Record<Field, Record<string, string>> = {
  ruc: {
    required: 'Escribe el RUC.',
    ruc: 'El RUC debe tener 11 dígitos válidos (empieza con 10, 15, 16, 17 o 20).',
  },
  legalName: {
    required: 'Escribe la razón social, como figura en SUNAT.',
    maxlength: 'Máximo 200 caracteres.',
  },
  tradeName: { maxlength: 'Máximo 200 caracteres.' },
  address: {
    required: 'Escribe la dirección del domicilio fiscal.',
    maxlength: 'Máximo 250 caracteres.',
  },
  neighborhood: { maxlength: 'Máximo 100 caracteres.' },
  ubigeo: { required: 'Elige el distrito del domicilio fiscal.' },
  email: {
    email: 'Escribe un correo válido. Ejemplo: ventas@empresa.pe',
    maxlength: 'Máximo 254 caracteres.',
  },
  phone: { pattern: 'Escribe solo números (puede empezar con +).' },
  detractionAccount: {
    pattern: 'Escribe la cuenta del Banco de la Nación: solo números y guiones.',
  },
};
