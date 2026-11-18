import { Routes } from '@angular/router';

import { permisoGuard } from '../../core/guards/auth.guard';
import { PERMISOS } from '../../core/models/permisos';

const formulario = () =>
  import('./components/empresa-form/empresa-form.component').then((m) => m.EmpresaFormComponent);

/** Los datos de la empresa activa; el alta vive en la pantalla completa de selección de empresa. */
export const empresasRoutes: Routes = [
  {
    path: 'configuracion/empresa',
    canActivate: [permisoGuard(PERMISOS.empresaEditar)],
    loadComponent: formulario,
    data: { modo: 'editar' },
  },
];
