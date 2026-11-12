import { Routes } from '@angular/router';

/** "Mi perfil" (fuera del menú: se abre desde el menú del usuario). */
export const perfilRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./components/mi-perfil/mi-perfil.component').then((m) => m.MiPerfilComponent),
    data: { title: 'Mi perfil' },
  },
];
