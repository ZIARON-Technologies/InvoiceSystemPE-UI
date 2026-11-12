import { Routes } from '@angular/router';

import { permisoGuard } from '../../core/guards/auth.guard';
import { PERMISOS } from '../../core/models/permisos';

const formulario = () =>
  import('./components/empresa-form/empresa-form.component').then((m) => m.EmpresaFormComponent);

/** Registro de una empresa nueva (cualquier usuario) y datos de la empresa activa (empresa.editar). */
export const empresasRoutes: Routes = [
  {
    path: 'empresas/nueva',
    loadComponent: formulario,
    data: { title: 'Registrar empresa', modo: 'registrar' },
  },
  {
    path: 'configuracion/empresa',
    canActivate: [permisoGuard(PERMISOS.empresaEditar)],
    loadComponent: formulario,
    data: { modo: 'editar' },
  },
];
