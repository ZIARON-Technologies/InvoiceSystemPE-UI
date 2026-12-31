import { Routes } from '@angular/router';

import { permissionGuard } from '../../core/guards/auth.guard';
import { PERMISSIONS } from '../../core/models/permissions';

const list = () =>
  import('./components/documents/documents.component').then((m) => m.DocumentsComponent);

/** Ventas: emisión, consulta, notas y resúmenes de la empresa activa. */
export const routeSales: Routes = [
  {
    path: 'issue',
    canActivate: [permissionGuard(PERMISSIONS.documentsIssue, PERMISSIONS.notesIssue)],
    loadComponent: () =>
      import('./components/issue/issue.component').then((m) => m.IssueComponent),
  },
  {
    path: 'issue-despatch-advice',
    canActivate: [permissionGuard(PERMISSIONS.issueDespatchAdvices)],
    loadComponent: () =>
      import('./components/new-despatch-advice/new-despatch-advice.component').then(
        (m) => m.NewDespatchAdviceComponent,
      ),
  },
  {
    path: 'despatch-advices',
    canActivate: [permissionGuard(PERMISSIONS.viewDespatchAdvices)],
    loadComponent: () =>
      import('./components/despatch-advices/despatch-advices.component').then(
        (m) => m.DespatchAdvicesComponent,
      ),
  },
  {
    path: 'documents/invoices',
    canActivate: [permissionGuard(PERMISSIONS.viewDocuments)],
    loadComponent: list,
    data: { documentType: '01' },
  },
  {
    path: 'documents/receipts',
    canActivate: [permissionGuard(PERMISSIONS.viewDocuments)],
    loadComponent: list,
    data: { documentType: '03' },
  },
  {
    path: 'documents/credit-notes',
    canActivate: [permissionGuard(PERMISSIONS.viewDocuments)],
    loadComponent: list,
    data: { documentType: '07' },
  },
  {
    path: 'documents/debit-notes',
    canActivate: [permissionGuard(PERMISSIONS.viewDocuments)],
    loadComponent: list,
    data: { documentType: '08' },
  },
  {
    path: 'summaries',
    canActivate: [permissionGuard(PERMISSIONS.documentsVoid)],
    loadComponent: () => import('./components/batches/batches.component').then((m) => m.BatchesComponent),
  },
];
