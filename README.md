# InvoiceSystemPE-UI

Frontend en Angular del sistema de **facturación electrónica SUNAT (Perú)**: panel web multiempresa para
emitir facturas, boletas y notas, consultar su estado en SUNAT y administrar clientes, productos, series y
usuarios. Consume la API del repo `InvoiceSystemPE-API`.

> Plan del producto y cronograma: `ziaron-foundation/03-products/invoice-system/PLAN-FACTURACION.md`.

## Estado

| Parte | Estado |
|---|---|
| Layout (brand, header, sidebar con buscador y 3 niveles, contenido, footer), modo claro y oscuro, responsive | Hecho |
| Crear cuenta (`/auth/register`), iniciar sesión (`/auth/login`), cerrar sesión, rutas protegidas | Hecho, **conectado a la API**. Al registrarse no inicia sesión: informa el resultado y ofrece el acceso de forma explícita |
| Recuperar contraseña (`/auth/recovery`) | Hecho: por enlace o por código de 6 dígitos (la contraseña nueva se crea en la misma pantalla). La entrega del correo depende del proveedor de la API |
| Selector de empresa con buscador por RUC o razón social, y "Registrar empresa" | Hecho, conectado a la API |
| Registrar primera empresa (`/bienvenida/empresa`) y Datos de la empresa (`/configuracion/empresa`), con buscador de distrito (ubigeo) | Hecho; la primera empresa se registra en un formulario compacto a pantalla completa, antes de las etapas opcionales de series y certificado |
| Configuración inicial (`/configuracion/inicio-guiado`) | Hecho: empresa obligatoria; series y certificado opcionales hasta antes de emitir |
| Seguridad: Usuarios (`/seguridad/usuarios`) y Perfiles y permisos (`/seguridad/perfiles`) | Hecho |
| Menú, botones y pantallas según los permisos del perfil | Hecho |
| Mi perfil (`/perfil`) y cambio de contraseña; cambio obligatorio de contraseña temporal (`/auth/change-password`) | Hecho |
| Clientes (`/catalogos/clientes`) | Hecho |
| Series y numeración (`/configuracion/series`) | Hecho |
| Emitir boleta o factura (`/ventas/emitir`): en dos columnas y con teclado (Enter avanza, Ctrl+Enter emite); el cliente se completa al escribir su RUC o DNI (tus clientes, SUNAT o RENIEC) y queda registrado; vista previa del total, fecha de emisión (hasta 3 días atrás), factura al contado o al crédito con cuotas, confirmación, envío a SUNAT y resultado con su estado | Hecho (Etapa 2). Falta: elegir productos del catálogo y el PDF |
| Comprobantes: facturas y boletas (`/ventas/comprobantes/...`) con búsqueda, filtros, semáforo de SUNAT, detalle, reenviar y descarga del XML y la constancia | Hecho (Etapa 2) |
| Selector de fechas (`<app-date-picker>` y variantes, flatpickr) y mensajes, confirmaciones y toasts (`AlertService`, SweetAlert2), traídos de Peajes con el estilo de la app | Hecho |
| Panel principal, multiempresa, alertas y reporte de ventas | Hecho con datos reales de la API; sin empresa, invita a registrarla |
| Notas de crédito y débito, Resúmenes y bajas, PDF | Hecho en código (Etapa 3); validación integral diferida |
| Productos, certificado digital, plan y API keys | Etapa 4 cerrada en código; validación integral y Key Vault real diferidos |
| Etapa 5 | Panel, reportes, alertas, catálogo de planes y configuración guiada cerrados en código; validación integral diferida |
| Confirmación de correo y recuperación | Hecho en local: por enlace o por código de 6 dígitos (`/auth/confirm-email`, también desde el inicio de sesión si la cuenta debe confirmar su correo y desde el centro de seguridad). La entrega real llega con el proveedor de correo (Etapa 7) |
| MFA y centro de seguridad opcional | Hecho en local: activar con QR (Microsoft/Google Authenticator), códigos de recuperación (copiar/descargar), segundo paso al iniciar sesión (`/auth/two-factor`, con código al celular de respaldo si está verificado), regenerar y desactivar; verificar el celular; "Actividad reciente" en Mi perfil. Pendiente: validación con la API y autenticadores reales, y el proveedor de mensajes al celular |
| Etapa 6 (cierre funcional) | Hecho en local: "Confirma que eres tú" antes de acciones críticas (ventana global que repite la acción), restablecer acceso (contraseña temporal nueva) y quitar acceso conservando el historial, enviar comprobante por correo y avisos al consultar el RUC (error o baja/no habido) |
| Etapa 8 (cerrada en lo funcional) | Guías de remisión, webhooks, descarga ZIP, SIRE, administración de empresa y operaciones tributarias de factura. Las pruebas integrales y SUNAT se difieren a la etapa final. |
| Etapa 7 (cierre funcional) | Hecho en local: enlace temporal para compartir comprobantes por WhatsApp, vista pública y PDF sin sesión, landing de producto y orientación inicial. Proveedor real de correo, SMS, Azure y publicación siguen diferidos. |
| Contratación y plataforma (`feature/etapa-8`) | Hecho en código: elegir plan, cotizar (ciclo, cupón, cambio inmediato o al finalizar), órdenes con estado real, aplicar sin cobro y pago por transferencia con constancia; plan a medida (solicitar, aceptar propuesta y crear orden); área "Plataforma" con cuentas (indicadores, períodos y pagos), pagos (conciliar, cerrar intento, constancias, devoluciones y disputas), planes, cupones, cuentas de destino, bancos, planes a medida y auditoría global/eventos técnicos. Tarjeta, Izipay y 3DS pendientes de validar con el proveedor |

## Requisitos

- Node.js 24 o superior (Angular CLI 22 exige 22.22.3+, 24.15+ o 26+)
- Angular CLI 22: `npm install -g @angular/cli`

## Comandos

```bash
npm install
ng serve          # http://localhost:4200
ng build          # producción, en dist/
ng test           # pruebas (Vitest)
ng lint           # ESLint: reglas de Angular y accesibilidad de plantillas
```

**Para iniciar sesión hace falta la API corriendo** (`InvoiceSystemPE-API`, perfil `https`, en
`https://localhost:7176`). `ng serve` reenvía todo lo que empieza con `/api` a esa dirección
(`proxy.conf.json`): así la app y la API comparten origen y la cookie de sesión funciona. La primera vez,
crea tu usuario en **Crea tu cuenta**.

## Tecnología

| Qué | Con qué |
|---|---|
| Framework | Angular 22: componentes standalone, signals, sin zone.js, OnPush |
| Estilos | Tailwind CSS v4 + tokens propios en `src/styles.css` (sin Bootstrap ni AdminLTE) |
| Iconos | Lucide, como SVG en línea (`<app-icon name="house" />`) |
| Tipografías | Space Grotesk (títulos), Inter (texto), JetBrains Mono (números de comprobante y RUC) |
| Pruebas | Vitest + jsdom |

Peso inicial de la app: unos 390 KB sin comprimir (101 KB transferidos).

## Arquitectura

Misma organización que el frontend de Liquidación de Peajes:

```
src/app/
  core/                     → lo que se usa en toda la app (una sola instancia)
    config/                 → menú lateral (única fuente de títulos y breadcrumb), rutas de la API, nombre del producto
    models/                 → sesión, permisos, empresa, perfil, seguridad, cliente; ui/ (MenuItem, Breadcrumb)
    services/auth/          → AuthService (sesión en memoria, renovación) y AuthApi (llamadas a /api/auth)
    services/api/           → servicios HTTP por entidad (EmpresasApi, PerfilApi, SeguridadApi, ClientesApi)
    services/ui/            → tema, layout, título y breadcrumb, datos de sesión, avisos, confirmaciones
    guards/                 → authGuard (sesión), invitadoGuard, permisoGuard(permiso), cambioClaveGuard
    interceptors/           → token en cada llamada a la API; ante un 401 renueva una vez y repite
    utils/                  → menú (filtro y permisos), formularios, errores de la API, RUC, reglas de contraseña
  layout/                   → main-layout, header, sidebar, footer, bottom-nav
  features/                 → una carpeta por módulo
    auth/                   → /auth/login, /auth/register, /auth/recovery, /auth/two-factor, /auth/change-password
    dashboard/              → panel principal
    perfil/                 → Mi perfil
    empresas/               → registrar empresa y datos de la empresa activa
    seguridad/              → usuarios y perfiles
    catalogos/              → clientes y productos
    series/                 → series y numeración
    ventas/                 → emitir, lista de facturas y boletas, detalle del comprobante
    <modulo>/<modulo>.routes.ts
    <modulo>/components/<pantalla>/
  shared/components/        → icon, brand, modal, date-picker, reautenticacion, ubigeo-select
src/environments/           → URL de la API (/api/) y versión
proxy.conf.json             → en desarrollo, /api → https://localhost:7176
docs/DISENO.md              → paleta, tokens, layout, responsive y clases de estilo
docs/SEGURIDAD.md           → CSP y cabeceras para publicar, y reglas de seguridad del frontend
tools/generar-iconos.mjs    → genera el set de iconos usados
```

**Cómo se conecta con la API:** las pantallas no llaman a `HttpClient` directo; usan un servicio por entidad
(`AuthApi`, `EmpresasApi`) con las rutas de `core/config/api.config.ts`. El token de acceso dura 15 minutos y
vive solo en memoria; el de refresco va en una cookie HttpOnly que el navegador envía solo a `/api/auth`. Al
recargar la página, la app recupera la sesión con esa cookie.

Una cuenta sin empresas nunca entra al panel: el guard la lleva al wizard `/bienvenida/empresa`. Tras crearla,
la guía de configuración muestra series y certificado como pasos opcionales; solo al terminar u omitir esa guía
se abre el panel principal.

## Layout

```
┌────────┬───────────────────────────────┐
│ brand  │ ☰ empresa ▾      Emitir ☼ ⛶ 👤│
├────────┼───────────────────────────────┤
│buscador│ título ············ breadcrumb│
│menú    │ contenido                     │
│(árbol) ├───────────────────────────────┤
│        │ footer                        │
└────────┴───────────────────────────────┘
```

- **Escritorio (≥ 992 px):** sidebar fijo; el botón ☰ lo contrae a iconos (se despliega al pasar el mouse).
- **Tablet y celular (< 992 px):** el sidebar es un panel que se abre sobre el contenido.
- **Celular (< 768 px):** barra inferior con Inicio, Comprobantes, **Emitir**, Clientes y Menú; la empresa
  activa se ve a la izquierda del header.
- **Elige tu empresa** (`/elegir-empresa`): pantalla completa, sin menú, al entrar con varias empresas y al
  cambiar de empresa.

Detalle de colores, medidas y clases: `docs/DISENO.md`.

## Reglas de desarrollo, ramas y versiones

Este repositorio sigue los estándares de ZIARON, comunes a todos los productos:

- [Reglas de desarrollo](https://github.com/ZIARON-Technologies/ziaron-foundation/blob/main/07-engineering/README.md) (generales y Angular) y [peer review](https://github.com/ZIARON-Technologies/ziaron-foundation/blob/main/07-engineering/PEER-REVIEW.md): todo PR se revisa
  contra ellas antes de integrarse. Las reglas propias de este producto están en
  [`docs/REGLAS-DESARROLLO.md`](docs/REGLAS-DESARROLLO.md).
- [Flujo de Git](https://github.com/ZIARON-Technologies/ziaron-foundation/blob/main/07-engineering/FLUJO-GIT.md): `feature/*` → PR → `develop` → PR de versión → `main`. `main` no recibe cambios
  hasta que el frontend esté estable para probar lo implementado. El CI (`.github/workflows/ci.yml`) compila y prueba
  cada PR.

---

Desarrollado por ZIARON Technologies.
