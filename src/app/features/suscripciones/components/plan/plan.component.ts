import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { EstadoPlan, SuscripcionApi } from '../../../../core/services/api/suscripcion.api';
import { mensajeDeError } from '../../../../core/utils/errores-api';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
@Component({ selector: 'app-plan', imports: [IconComponent], templateUrl: './plan.component.html', changeDetection: ChangeDetectionStrategy.OnPush })
export class PlanComponent { private readonly api = inject(SuscripcionApi); protected readonly plan = signal<EstadoPlan | null>(null); protected readonly error = signal<string | null>(null); constructor(){this.api.obtener().subscribe({next:p=>this.plan.set(p),error:e=>this.error.set(mensajeDeError(e))});} protected limite(usado:number,max:number|null):string{return max===null?`${usado} usados · Sin límite`:`${usado} de ${max} usados`;}}
