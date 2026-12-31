import { Routes } from '@angular/router';

/** "Mi perfil" (fuera del menú: se abre desde el menú del usuario). */
export const routeRole: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./components/my-profile/my-profile.component').then((m) => m.MyProfileComponent),
    data: { title: 'Mi perfil' },
  },
];
