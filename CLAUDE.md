# InvoiceSystemPE-UI — contexto para trabajar

Frontend Angular de facturación electrónica SUNAT. Backend: repo `InvoiceSystemPE-API`.
Plan: `ziaron-foundation/03-products/invoice-system/PLAN-FACTURACION.md`. Proyecto descrito en `README.md`;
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
- Comandos Angular/npm sin `npx`: `ng serve`, `ng build`, `ng test`, `ng lint`, `npm install`.
- `ng lint` (ESLint con las reglas de Angular y de accesibilidad de plantillas) debe quedar sin errores antes de
  entregar; una excepción lleva comentario con el motivo.
- Documentar aquí o en `docs/DISENO.md` cada decisión de diseño o patrón nuevo.

**Antes de programar, leer las reglas:** las globales de ZIARON (`ziaron-foundation/07-engineering`: generales y
Angular, peer review y flujo de Git) y las propias de este producto en `docs/REGLAS-DESARROLLO.md`. Con ellas el peer
review automático revisa cada pull request.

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
  **Sesión única:** la API cierra la sesión anterior cuando el usuario entra desde otro navegador; quien se
  queda sin sesión vuelve al inicio de sesión con el aviso `reemplazada` (código `sesion-reemplazada`).
- **Avisos:** `ToastService.mostrar(texto, 'ok' | 'err' | 'info')` para confirmar acciones (toast abajo a la
  derecha); errores de formulario, junto al campo (`.ui-field-error`) o en `.ui-alert`.
- **Mensajes (SweetAlert2, traído de Peajes):** todo pasa por `AlertService` (`core/services/ui/alert.service.ts`):
  `success`/`error`/`warning`/`info` (aviso con "Aceptar"), `confirm`, `decidir` (tres salidas) y `toast`, con
  posición (`AlertPosition`: arriba, centro o abajo; izquierda, medio o derecha). `ConfirmService` y `ToastService`
  lo usan por debajo. Se ve con los tokens de la app (`styles.css`, sección 8) y botones `.ui-btn`; nunca
  `Swal.fire` directo ni `confirm()`/`alert()` del navegador. Si hay un `<app-modal>` abierto, la ventana se pinta
  dentro de él (si no, quedaría detrás). En jsdom (pruebas) no se abre nada.
- **Fechas:** `<app-date-picker>` (y `app-date-time-picker`, `app-time-picker`, `app-month-picker`,
  `app-date-range-picker`, en `shared/components/date-picker`, traídos de Peajes sobre flatpickr): se escribe
  `dd/mm/aaaa` con máscara o se elige en el calendario, valor `yyyy-MM-dd`, con `minDate`/`maxDate` y sus propios
  errores en el control. Nunca `<input type="date">`. Uso y opciones en su `README.md`; estilos en `styles.css`,
  sección 7.
- **Nombre del producto:** constante `APP_NOMBRE` (`core/config/app.constants.ts`); no escribirlo suelto.
- **Formularios:** Reactive Forms; el error de un campo se muestra al salir de él o al intentar enviar, con
  `errorCampo()`; los errores por campo de la API se ponen en el formulario con `aplicarErroresApi()`
  (`core/utils/formularios.ts`). Opcionales vacíos → `textoONull()`.
- **Permisos:** códigos en `core/models/permisos.ts` (los mismos de la API). Cada opción del menú y cada ruta
  llevan su permiso (`MenuItem.permiso`, `permisoGuard`); los botones se ocultan con
  `AuthService.tienePermiso()`. La API vuelve a comprobarlo: esto solo evita mostrar lo que no se puede usar.
- **Ventanas:** `<app-modal [(abierto)]>` (dialog nativo, no se cierra al hacer clic fuera) y
  `ConfirmService.preguntar()` para confirmar (nunca `confirm()` del navegador).
- **REGLA (pedido del usuario): todo proceso se confirma.** Emitir, registrar, guardar, dar acceso, cambiar la
  contraseña, eliminar: antes de llamar a la API, `ConfirmService.preguntar()` con un título en pregunta
  ("¿Emitir la boleta?"), un resumen de lo que se hará y el botón "Sí, …". La ventana abre con el foco en "Sí"
  (Enter confirma), ← → pasan a "Cancelar"/"Revisar" y Escape cancela; al cerrar, el foco vuelve a donde estaba.
  Iniciar o cerrar sesión no se confirma, ni descargar un archivo de un solo documento (PDF, XML, CDR): no cambia nada
  y debe ser inmediato para imprimir tras la venta. Las descargas masivas (ZIP de un período) sí se confirman.
- **Nombres de los comprobantes:** todo es electrónico: "Factura electrónica", "Boleta electrónica", "Nota de crédito
  electrónica"… siempre desde `NOMBRE_TIPO_COMPROBANTE` (y `ReglasSerie.TiposDocumento` en la API); no escribirlos sueltos.
- **Comprobantes:** el semáforo de SUNAT sale siempre de `vistaEstado()` (`core/models/comprobante.model.ts`);
  el detalle se muestra con `<app-comprobante-detalle>` (emitir y lista). Al emitir se manda una
  `claveIdempotencia` por intento: si se corta la conexión y se vuelve a pulsar, la API no emite dos veces.
  Las descargas de la API se guardan con `guardarArchivo()` (`core/utils/archivos.ts`).
- **Formularios de trabajo rápido** (Emitir): clase `.ui-compact` en el formulario (campos más bajos desde tablet;
  en celular siguen en 16px por el zoom de iOS), dos columnas desde `lg` para no hacer scroll, y teclado: Enter
  pasa al siguiente campo, Enter en el precio del último ítem agrega otro (cantidad y precio en 0.00), Enter en la
  descripción de esa fila vacía salta a "Emitir" y Ctrl+Enter emite. Las filas sin descripción y con cantidad y
  precio en cero no se envían. La descripción ofrece los productos guardados (lista nativa `datalist`): al elegir uno, o
  escribir su código o nombre exacto, se completan precio y afectación. **Atajos:** "Lo que más vendes" (`.ui-chip`, de
  `GET comprobantes/items-frecuentes` por moneda) agrega el ítem con cantidad 1 en la fila vacía; al identificar a un
  cliente con ventas previas aparece "Última compra … Repetir ítems" (`GET comprobantes/ultima-venta`), que reemplaza
  los ítems y la moneda (confirmando si ya había ítems escritos). Todo se puede ajustar antes de emitir. Tras emitir, el foco queda en "Emitir otro
  comprobante" (Enter empieza la siguiente venta). Boleta: abre sin cliente y con el cursor en la descripción; al identificar al cliente, DNI por defecto (también al
  volver desde factura: el cliente con RUC de la factura no pasa a la boleta; si se escribe un RUC, se detecta solo);
  factura: en el RUC.
- **Montos y cantidades:** campos de texto con `inputmode="decimal"` (no `type="number"`), leídos con `leerNumero()`
  y con dos decimales al salir del campo con `formatearNumero()` (no redondea: 0.125 se queda); validador
  `mayorACero` (`core/utils/numeros.ts`). Al entrar al campo se selecciona todo el número, para reemplazarlo. El cliente se busca por documento al pulsar Enter o al salir del campo (`ClientesApi.consultar`:
  primero los clientes de la empresa, luego SUNAT/RENIEC); también se sugiere por nombre al escribir.
- **Cambio de empresa:** el `<router-outlet>` del layout está dentro de un `@for` con la empresa activa como clave:
  al cambiar de empresa la pantalla abierta se vuelve a crear y pide sus datos de nuevo. Las pantallas NO deben
  escuchar el cambio por su cuenta ni guardar datos de la empresa en servicios `root`. Si en la empresa nueva el
  perfil no tiene el permiso de la pantalla (según `menu.config.ts`), se vuelve al inicio.
- **Asistente de inicio** (`AsistenteInicioComponent`, `features/empresas/components/asistente-inicio`): mismo marco que
  crear cuenta (`.auth-*`, panel oscuro con `<app-pasos-inicio>` mostrando el avance; en celular y tablet, una barra
  "Paso X de N"). Pasos: cuenta → empresa (obligatoria) → series → certificado → listo. Crear cuenta inicia sesión ahí
  mismo con lo que se escribió (no se guarda) y `authGuard` lleva a toda cuenta sin empresas a `/bienvenida/empresa`
  (también al volver otro día); con empresa, al inicio. La empresa se registra empezando por el RUC
  (`<app-empresa-form [asistente]>`: los demás campos aparecen al consultarlo o con "Completar a mano"; contacto
  plegado). Series (propone F001 y B001, con el último número si ya emitía) y certificado tienen "Configurar después";
  lo pendiente se recuerda en el inicio ("Para emitir comprobantes, te falta configurar…") y en Emitir. Agregar otra
  empresa (`/elegir-empresa/nueva`) usa el mismo asistente sin el paso de la cuenta (`puedeCancelar`).
- **Elegir empresa:** a pantalla completa en `/elegir-empresa` (`RUTA_ELEGIR_EMPRESA`, fuera del layout). Con varias
  empresas la sesión empieza sin empresa (`AuthService.debeElegirEmpresa`) y `authGuard` lleva ahí antes de cualquier
  pantalla (salvo registrar empresa). "Cambiar de empresa" del menú del usuario recuerda la pantalla actual y abre esa
  página: tabla paginada (10 por página) con buscador; un clic solo selecciona y se entra con "Continuar" (o doble
  clic / Enter), para que un clic accidental no cambie de empresa. En el header la empresa solo se informa (bajo el nombre del usuario; en celular, a la izquierda).
- **Varias pestañas:** comparten la cookie, así que trabajan con la misma empresa. `AuthService` avisa a las demás
  pestañas (BroadcastChannel `isp-sesion`) al entrar, salir o cambiar de empresa, y estas se ponen al día con un aviso.
  Además `authInterceptor` manda en cada llamada la empresa de la pantalla (`X-Empresa`, la que había al crear la
  llamada, también al repetirla): si no es la de la sesión, la API responde 409 `empresa-cambiada` sin ejecutar nada.
  Así una venta nunca se registra en otra empresa. Las pantallas no tienen que hacer nada para esto.
- **Fecha y forma de pago en Emitir:** fecha de emisión con `<app-date-picker>` (hoy por defecto, hasta
  `DIAS_ATRASO_MAXIMO` = 3 días atrás, el mismo valor que valida la API); fechas en hora de Perú con
  `core/utils/fechas.ts`. La factura elige Contado o Crédito; al crédito propone una cuota por el total a 30 días
  (mientras no se toque, sigue al total) y cada cuota nueva cubre lo que falta, 30 días después de la anterior.
- **Número en Emitir:** el campo muestra solo el siguiente correlativo de la serie (`00000122`, sin la serie, que
  ya está en su campo) como referencia; se vuelve a consultar al cambiar de serie y tras cada emisión. El número real lo asigna la API al emitir.
- **Verificación en dos pasos:** con MFA activo, `iniciarSesion` devuelve `'segundoFactor'` (API 202) y la sesión
  todavía no existe: el desafío queda solo en memoria (`AuthService`, nunca en storage ni URL) y se pasa a
  `/auth/two-factor` (`segundoFactorGuard`). Ahí se escribe el código de 6 dígitos (se envía solo al completarlo) o un
  código de recuperación; ante 401 `desafio-vencido` o 423 se descarta el desafío y se vuelve a pedir la contraseña.
- **Centro de seguridad:** `<app-seguridad-cuenta>` (`features/perfil/components/seguridad-cuenta`), en Mi perfil y en
  la configuración guiada (con `subtitulo` propio). Recomienda, nunca obliga. Activar, generar códigos y desactivar
  se confirman con `ConfirmService` (desactivar con `peligro`). El QR llega de la API como PNG (data URI): no usar
  librerías ni servicios externos de QR. Los códigos de recuperación se muestran una vez (copiar o `descargarTexto()`
  .txt) y la ventana se cierra con "Listo" solo tras marcar "Ya guardé mis códigos"; al cerrarla se olvidan.
- **Confirmar el correo (obligatorio para entrar):** al crear la cuenta la API envía un código de 6 dígitos; con
  `Correo:RequiereConfirmacion` iniciar sesión responde 403 `correo-sin-confirmar`. Crear cuenta y el inicio de sesión
  llevan entonces a `/auth/confirm-email` (correo en `history.state`, nunca en la URL; el inicio de sesión pide un código
  nuevo) y guardan la contraseña SOLO en memoria (`AuthService.recordarParaConfirmar`, 15 min, se borra al salir de la
  pantalla). Al pegar los 6 dígitos se confirma solo y `entrarTrasConfirmar()` abre la sesión sin volver a escribirla;
  desde crear cuenta, el panel sigue mostrando los pasos del asistente.
- **Recuperar contraseña:** `/auth/recovery` ofrece enlace o código de 6 dígitos; con código, la contraseña nueva se
  crea en la misma pantalla (`AuthApi.restablecerClaveConCodigo`).
- **Acciones críticas (reautenticación):** si la API responde 403 `reautenticacion-requerida`, `authInterceptor` abre
  la ventana global "Confirma que eres tú" (`ReautenticacionService` + `<app-reautenticacion>` en `App`, con
  `@defer`), reemplaza el token (`AuthService.reemplazarToken`) y repite la llamada; si se cancela, la llamada falla
  con su mensaje. Las pantallas no hacen nada especial.
- **Enlaces de correo:** el token llega como `#token=…`; leerlo siempre con `tokenDelFragmento()` (`core/utils/enlaces.ts`).
- **Confirmar con código:** `<app-verificar-contacto tipo="correo|celular">` (centro de seguridad). Escribir el código
  no se confirma con otra ventana (es una verificación, como el segundo paso).
- **Guías de remisión (GRE):** contrato en `InvoiceSystemPE-API/docs/GUIAS-REMISION.md`; no asumir rutas ni
  campos fuera de él. Modelo en `core/models/guia-remision.model.ts` (`requiereTransportista`/`requiereVehiculo`
  replican `ReglasGuiaRemision` de la API), servicio `GuiasRemisionApi`. Emitir = registrar y enviar en el mismo paso;
  si el envío falla, la guía queda registrada y se envía desde `<app-guia-remision-detalle>`. Motivos y modalidades
  vienen de los catálogos 20 y 18 de la API; el PDF lo genera la API (la UI solo lo descarga).
- **Formulario de guía:** grupos anidados (`destinatario`, `partida`, `conductor`…) y reglas que dependen del tipo, el
  motivo y la modalidad en `errorCondicional()`; las partes se pintan con un `ng-template` (`parteTpl`) y solo se
  muestran las que pide el motivo (`partes()`). Los grupos que no aplican se envían en `null`.
- **Operaciones de la factura (Emitir):** constantes en `comprobante.model.ts` (`TIPOS_OPERACION_FACTURA`,
  `REGIMENES_PERCEPCION`, `esExportacion`). Al cambiar el tipo de operación, `alCambiarOperacion()` ajusta lo que
  depende de él (ítems de exportación con afectación 40 y cliente del exterior; percepción solo al contado; detracción
  carga los catálogos 54 y 59 y propone la cuenta de la empresa). Las vistas previas (detracción, percepción,
  retención, anticipos, neto pendiente) son referenciales: el cálculo final lo hace la API. Las cuotas se proponen
  por el neto pendiente.
- **Errores de listas de la API:** llegan como `items[0].cantidad`; `aplicarErroresApi()` los traduce a
  `items.0.cantidad`.
- **Claves de idempotencia:** siempre con `nuevaClaveIdempotencia()` (`core/utils/claves.ts`), no con
  `crypto.randomUUID()` directo: este último no existe en páginas sin HTTPS.
- **Webhooks:** los eventos se listan desde la API (`GET api/webhooks/eventos`); el secreto se muestra una sola vez
  (crear o regenerar) y cada webhook tiene su historial de entregas.
- **Nombres de personas:** apellido paterno y materno en campos separados y obligatorios, como en el DNI;
  en pantalla siempre con `nombreCompleto()` (`core/utils/texto.ts`), nunca concatenando a mano.
- **CSP (`docs/SEGURIDAD.md`):** nada de `<script>` en línea, atributos `on*=` en el HTML, `eval`, ni recursos de
  otros dominios (CDN, fuentes, QR, analítica): todo se empaqueta. El tema inicial va en `public/tema-inicial.js` y la
  compilación de producción no incrusta el CSS crítico (`inlineCritical: false`). Cambio que lo requiera ⇒ actualizar
  la CSP del documento y verificar en la compilación de producción que no haya violaciones.
- **Errores del navegador:** `ManejadorErroresGlobal` (en `app.config.ts`) deja el error en consola y lo reporta con
  `ReporteErroresService` a `api/telemetria/errores-cliente`: sin interceptores ni reintentos, máximo 10 por pestaña y sin
  repetir el mismo mensaje; solo tipo, mensaje, pantalla sin parámetros, pila y versión (nunca datos de formularios).
  Los errores HTTP no se reportan: la API ya los registra con su código de seguimiento.
- **Actividad de la empresa:** `/seguridad/actividad` (`ActividadEmpresaComponent`, permiso `seguridad.administrar`),
  solo lectura, con filtros por tipo, resultado y fechas (días completos en hora de Perú) y paginación por
  `haySiguiente` (la API no devuelve total). La API pide confirmar la identidad; las acciones se muestran con
  `TEXTO_ACCION` (`core/models/auditoria.model.ts`), nunca con IDs internos.
- **Estado entre pantallas sin URL:** `routerLink` con `[state]` (p. ej. "Nuevo cliente" desde el panel abre
  el formulario) y `history.state` al llegar.
- **Contratación y pagos:** `ContratacionApi` (`core/services/api/contratacion.api.ts`). Una orden se crea con
  `nuevaClaveIdempotencia()` y la clave se conserva mientras no cambien los datos (repetir no crea otra). Nunca mostrar
  "plan activado" sin que la API lo diga; nunca reintentar un cargo con resultado desconocido. Tarjeta/Izipay/3DS solo
  si `medios-pago` los informa habilitados (`autenticacion3DSConfigurada`).
- **Pagar una orden:** "Tus órdenes" muestra una sola acción por orden. "Pagar con tarjeta o Yape" (Izipay,
  `IzipayService`) solo si `izipayPruebaConfigurado`; "Pagar por transferencia" solo si `transferenciaConfigurada`
  (hoy apagada: más adelante). Sin medios, un aviso único "Muy pronto podrás pagar aquí". La respuesta del formulario
  no activa nada: se consulta `GET …/izipay` hasta ~30 s; una orden con intento abierto muestra "Consultar el pago",
  nunca "Pagar" otra vez.
- **Plan y suscripción:** el plan actual (en prueba o activo) va marcado en verde ("Tu plan actual") y seleccionado
  de entrada; elegir otro lo marca en acento y muestra la barra "Continuar". Las barras de uso muestran el porcentaje
  (ámbar desde 80 %, rojo al límite). "Plan a medida" sugiere el plan publicado más barato que cubre lo pedido; si
  ninguno alcanza, no muestra precio y se envía la solicitud ("ilimitados" viaja en el detalle).
- **Plataforma:** rutas bajo `/plataforma` con `permisoPlataformaGuard`; los permisos (`PERMISOS_PLATAFORMA`) vienen de
  `AccesoPlataformaService` (`GET api/plataforma/mis-permisos`), no de la empresa. `PlataformaApi` (cuentas, pagos,
  auditoría) y `PlataformaComercialApi` (planes, cupones, destinos, bancos, planes a medida); la reautenticación con MFA
  la resuelve el interceptor. Los botones de cambio se muestran solo con `plataforma.pagos.configurar`. Fechas de
  cupones y propuestas: días en hora de Perú enviados en UTC (inicio `T05:00:00Z`, fin del día `+1 T04:59:59Z`).
- **Plan a medida (titular):** `<app-plan-a-medida>` en "Plan y suscripción": solicitar, ver la propuesta, aceptar y
  crear su orden (una clave de idempotencia por propuesta); la orden se paga desde "Mis órdenes". Con un plan pagado
  vigente, la propuesta aceptada se aplica "Al terminar mi período" o "Aplicar ahora" (cotización inmediata con su
  desglose, paga la diferencia). Una orden de propuesta de importe cero se activa sin cobro desde "Mis órdenes".
- **Renovación:** renovar es contratar el mismo plan al terminar el período (`esRenovacion` en contratación). Desde 7
  días antes del fin del período pagado, "Plan y suscripción" e Inicio muestran el aviso (`core/utils/renovacion.ts`,
  en hora de Perú); el Worker de la API envía los correos. Un plan a medida se renueva con una nueva propuesta.
- **Fechas UTC sin zona:** algunas fechas de la API llegan sin `Z` aunque están en UTC. Para vencimientos usar
  `fechaVencimiento()` / `diasParaVencer()` (`renovacion.ts`), que las leen como UTC y muestran el día de Perú.
- **Panel de plataforma:** indicadores del mes y "Cómo va el negocio" (`<app-tendencias-plataforma>`): cuatro gráficos
  pequeños de columnas con su propia escala (12 meses de Perú), valor al pasar el puntero o enfocar la columna y una
  tabla "Ver como tabla". Permisos de plataforma en `/plataforma/permisos` (búsqueda por correo en el cuerpo, nunca en
  la URL; nadie cambia los suyos). Rehabilitar períodos bloqueados, en el detalle de la cuenta.
- **Instalable (PWA):** `public/manifest.webmanifest` con íconos 192/512, uno `maskable` y `apple-touch-icon.png`
  (generados desde `favicon.svg`), accesos directos a Emitir y Boletas. Sin service worker: emitir necesita la API.
  `index.html` trae una pantalla de carga (`.app-arranque`, con tokens) que Angular reemplaza al arrancar.

## Pendientes

Las etapas 1 a 8 están cerradas en código. Lista única de pendientes, decisiones y validaciones externas:
`InvoiceSystemPE-API/docs/PENDIENTES.md`. En el frontend falta:

- Validación contra la API real y con autenticadores reales (MFA), capturas en claro, oscuro y de 320 px a 4K.
- Checkout con pasarela (Culqi/Izipay) y 3DS, tarjetas guardadas y renovación automática: solo cuando la API los
  informe habilitados y validados en sandbox.
- No activar `Correo:RequiereConfirmacion` mientras no haya proveedor de correo.
- Nombre comercial definitivo del producto (hoy "InvoiceSystem") y, si se decide, un logo propio.
