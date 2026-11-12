# InvoiceSystemPE-UI — contexto para trabajar

Frontend Angular de facturación electrónica SUNAT. Backend: repo `InvoiceSystemPE-API`.
Plan: `ziaron-foundation/13-billing/PLAN-FACTURACION.md`. Proyecto descrito en `README.md`;
diseño (paleta, tokens, layout, clases) en `docs/DISENO.md`.

La organización de carpetas y los patrones vienen de `LiquidacionPeajesNewFrontend` (core / features /
layout / shared, signals, standalone). La capa visual NO: aquí no hay Bootstrap ni AdminLTE, sino
Tailwind CSS v4 con tokens propios, y el layout está hecho con componentes de Angular (sin JavaScript
externo que manipule el DOM).

## Reglas de trabajo (acordadas con el usuario)

- **No hacer commit por cuenta propia.** Los cambios quedan en el working tree para que el usuario los
  revise; commit, push y pull request solo cuando él lo confirme. Al terminar, listar archivos creados y
  modificados.
- No integrar nada a `main` hasta que el frontend esté estable. Las ramas `feature/*` van a `develop`.
- Cambios visuales grandes: proponer en imagen si el usuario lo pide; si pide implementar directo, se
  implementa y se le muestran capturas (claro, oscuro y celular).
- **Diseño:** sigue el sistema de la web de ZIARON (`ziaron-website/DESIGN.md`): base neutra, acento
  teal/cian, degradado de marca solo como detalle. El modo oscuro es casi negro y neutro (el usuario
  pidió que no se vea azul). El producto NO lleva el logo de ZIARON: la marca es "InvoiceSystem ·
  Facturación electrónica" en tipografía (`BrandComponent`); ZIARON aparece solo como firma en el pie.
- **Facilidad de uso primero:** es lo que más reclaman los clientes. Textos en lenguaje claro (sin
  jerga técnica), una acción principal por pantalla, errores que digan qué hacer, y todo usable con
  teclado y en celular.
- **Probar siempre modo claro y oscuro, y responsive:** 320 px, celular, tablet, laptop, monitores
  antiguos (800×600, 1024×768), Full HD, 2K y 4K. Sin scroll horizontal.
- Textos de la interfaz y comentarios en español. No mostrar IDs internos (la API expone `idPublico`).
- Comandos Angular/npm sin `npx`: `ng serve`, `ng build`, `ng test`, `npm install`.
- Documentar aquí o en `docs/DISENO.md` cada decisión de diseño o patrón nuevo.

## Convenciones de código

- Componentes standalone, `ChangeDetectionStrategy.OnPush`, `inject()` en lugar del constructor, signals
  para el estado. Archivos `*.component.ts` y clase `XxxComponent`, como en peajes.
- **Menú:** `core/config/menu.config.ts` (hasta 3 niveles). Toda pantalla nueva se registra ahí y en el
  `*.routes.ts` de su feature; el título de la página y el breadcrumb salen del menú (`PageService`).
  Rutas fuera del menú dan su título con `data: { title }`.
- **Estilos:** todo lo global en `src/styles.css`, en su sección. Colores SIEMPRE por token
  (`var(--surface)` o clases de Tailwind `bg-surface`, `text-muted`, `border-line`…); nunca un color fijo
  en un componente. Clases propias: `.app-*` (layout) y `.ui-*` (componentes reutilizables).
  El CSS de un componente no debe pasar de 4 kB (presupuesto de angular.json).
- **Iconos:** `<app-icon name="…" [size]="18" />`. Para uno nuevo, agregarlo a `tools/generar-iconos.mjs`
  y regenerar (`npm i --no-save lucide-static@0.460.0 && node tools/generar-iconos.mjs`).
- **Preferencias en localStorage** (tema, sidebar): solo con `leerPreferencia` / `guardarPreferencia`
  (toleran el almacenamiento bloqueado). Nunca datos sensibles ni el token de sesión.
- `window.matchMedia` siempre a través de `consultaMedia()` (las pruebas corren en jsdom).
- Datos de ejemplo en archivos `*.mock.ts`, marcados como tales en pantalla, hasta que exista la API.
- **Acceso a la API:** un servicio por entidad (`AuthApi`, `EmpresasApi`, en `core/services/auth` y
  `core/services/api`) con las rutas de `core/config/api.config.ts`; las pantallas nunca usan `HttpClient`
  directo. Errores con `mensajeDeError()` / `erroresPorCampo()` (`core/utils/errores-api.ts`).
- **API en el mismo origen:** `environment.apiUrl` es `/api/`; en desarrollo `proxy.conf.json` lo reenvía a
  `https://localhost:7176`. No poner la URL absoluta de la API: la cookie de sesión dejaría de viajar.
- **Rutas sin sesión en inglés** bajo `/auth` (`/auth/login`, `/auth/register`, `/auth/recovery`; constante
  `RUTAS_AUTH`), a pedido del usuario. El resto de rutas, en español.
- **URL limpia:** nada de parámetros de estado en la URL (`?motivo=`, `?volver=`). El motivo de salida y la
  pantalla a la que volver tras iniciar sesión se guardan en memoria en `AuthService` (`recordarDestino`,
  `tomarDestino`, `tomarMotivoSalida`).
- **Sesión:** `AuthService` guarda el access token SOLO en memoria. Rutas con sesión bajo `authGuard`;
  `authInterceptor` agrega el token a las llamadas a `environment.apiUrl` y, ante un 401, renueva una sola
  vez con la cookie y repite la llamada; si no puede, cierra la sesión con el aviso de sesión vencida.
  El token es de una empresa: cambiar de empresa pide una sesión nueva (`AuthService.cambiarEmpresa`).
- **Avisos:** `ToastService.mostrar(texto, 'ok' | 'err' | 'info')` para confirmar acciones; errores de
  formulario, junto al campo (`.ui-field-error`) o en `.ui-alert`.
- **Nombre del producto:** constante `APP_NOMBRE` (`core/config/app.constants.ts`); no escribirlo suelto.
- **Formularios:** Reactive Forms; el error de un campo se muestra al salir de él o al intentar enviar, con
  `errorCampo()`; los errores por campo de la API se ponen en el formulario con `aplicarErroresApi()`
  (`core/utils/formularios.ts`). Opcionales vacíos → `textoONull()`.
- **Permisos:** códigos en `core/models/permisos.ts` (los mismos de la API). Cada opción del menú y cada ruta
  llevan su permiso (`MenuItem.permiso`, `permisoGuard`); los botones se ocultan con
  `AuthService.tienePermiso()`. La API vuelve a comprobarlo: esto solo evita mostrar lo que no se puede usar.
- **Ventanas:** `<app-modal [(abierto)]>` (dialog nativo, no se cierra al hacer clic fuera) y
  `ConfirmService.preguntar()` para confirmar acciones delicadas (nunca `confirm()` del navegador).
- **Estado entre pantallas sin URL:** `routerLink` con `[state]` (p. ej. "Nuevo cliente" desde el panel abre
  el formulario) y `history.state` al llegar.

## Pendientes

- Verificación del correo al registrarse (código o enlace) y recuperar contraseña con enlace: dependen del
  servicio de correo de la API (`InvoiceSystemPE-API/docs/PENDIENTES.md`, sección E). Pantalla para crear la
  contraseña nueva desde el enlace.
- Consulta de RUC/DNI para autocompletar empresa y cliente.
- Etapa 5: pantallas (emitir, comprobantes, clientes, productos, configuración). Portar de peajes la
  lógica de `app-table`, modal y selectores de fecha con estilos Tailwind.
- Nombre comercial definitivo del producto (hoy "InvoiceSystem") y, si se decide, un logo propio.
