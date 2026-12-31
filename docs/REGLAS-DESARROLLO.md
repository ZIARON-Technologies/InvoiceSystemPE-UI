# Reglas propias de InvoiceSystemPE-UI

Este repositorio cumple las **reglas globales de ZIARON** (`ziaron-foundation/07-engineering`):
[generales](https://github.com/ZIARON-Technologies/ziaron-foundation/blob/main/07-engineering/development-rules/GENERALES.md)
y [Angular](https://github.com/ZIARON-Technologies/ziaron-foundation/blob/main/07-engineering/development-rules/ANGULAR.md),
con el [peer review](https://github.com/ZIARON-Technologies/ziaron-foundation/blob/main/07-engineering/PEER-REVIEW.md) y el
[flujo de Git](https://github.com/ZIARON-Technologies/ziaron-foundation/blob/main/07-engineering/FLUJO-GIT.md) de la
empresa. Aquí solo están las reglas **propias de este producto**, que se suman a las globales. El detalle está en
`CLAUDE.md` y el diseño en `docs/DISENO.md`.

| Código | Regla | Aplica a | Nivel | Verificación |
|---|---|---|---|---|
| ISPUI-01 | Rutas de la API en `api.config.ts` y un servicio por entidad (`XxxApi`); errores con `mensajeDeError()` y `aplicarErroresApi()`. | `*.ts` | Obligatoria | IA |
| ISPUI-02 | Nombres del producto y de los comprobantes solo con `APP_NOMBRE` y `NOMBRE_TIPO_COMPROBANTE`; permisos con `permisos.ts`. | `*.ts`, `*.html` | Obligatoria | IA |
| ISPUI-03 | Todo proceso que cambia algo se confirma con `ConfirmService.preguntar()` (salvo iniciar o cerrar sesión y descargar un documento); mensajes con `AlertService`/`ToastService`, nunca `confirm()`, `alert()` ni `Swal.fire` directo. | `*.ts` | Obligatoria | IA |
| ISPUI-04 | Emitir, pagar y crear órdenes envían `nuevaClaveIdempotencia()` y desactivan el botón mientras se procesan. | `*.ts` | Obligatoria | IA |
| ISPUI-05 | Pantalla nueva registrada en `menu.config.ts` y en el `*.routes.ts` de su feature, con su permiso (`permisoGuard`); botones con `tienePermiso()`. | Rutas, menú | Obligatoria | IA |
| ISPUI-06 | Fechas con `<app-date-picker>` (nunca `type="date"`); montos con `inputmode="decimal"`, `leerNumero()` y `formatearNumero()`; iconos con `<app-icon>`. | `*.html`, `*.ts` | Obligatoria | IA |
| ISPUI-07 | Colores por token (`var(--surface)`, `bg-surface`…); lo reutilizable como `.ui-*` en `styles.css`. | `*.css`, `*.html` | Obligatoria | IA |
| ISPUI-08 | Preferencias solo con `leerPreferencia` / `guardarPreferencia`; tokens de enlaces con `tokenDelFragmento()`; nombres de personas con `nombreCompleto()`. | `*.ts` | Obligatoria | IA |
| ISPUI-09 | Pantallas que dependen de la empresa no escuchan el cambio de empresa por su cuenta ni guardan sus datos en servicios `root`. | `*.ts` | Obligatoria | IA |
