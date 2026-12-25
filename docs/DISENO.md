# Diseño del panel — paleta, layout y estilos

Referencia de todo lo visual. El código está en `src/styles.css` (comentado por secciones); este documento
explica qué es cada cosa y cuándo usarla.

## 1. Criterio

- **Mismo sistema que la web de ZIARON** (`ziaron-website/DESIGN.md`): base neutra, un solo color de
  acento (teal en claro, cian en oscuro) y el degradado de la marca solo como detalle.
- **Fácil de usar antes que vistoso:** una acción principal por pantalla, textos en lenguaje claro,
  errores que dicen qué hacer, objetivos táctiles amplios y todo manejable con teclado.
- **El producto no lleva el logo de ZIARON.** La marca es tipográfica: "Invoice**System**" y debajo
  "FACTURACIÓN ELECTRÓNICA". ZIARON aparece solo como firma ("Desarrollado por ZIARON Technologies").

## 2. Paleta

### Marca (igual en ambos modos)

| Color | Valor | Uso |
|---|---|---|
| Violeta | `#8B5CF6` | Degradado |
| Índigo | `#6366F1` | Degradado |
| Azul eléctrico | `#4F7FFF` | Degradado |
| Cian | `#06B6D4` / `#22D3EE` | Degradado; acento en modo oscuro |

**Degradado de marca.** Dos variantes, igual que la web:

| Token | Valor | Uso |
|---|---|---|
| `--z-gradient` (claro) | `#7C3AED → #3B63D9 → #0E7490` | Líneas y texto: línea superior, "System", firma del pie, barra destacada |
| `--z-gradient` (oscuro) | `#8B5CF6 → #4F7FFF → #22D3EE` | Lo mismo, más luminoso |
| `--z-gradient-solid` | `#7C3AED → #3B63D9 → #0E7490` | Rellenos con texto blanco: botón **Emitir**, recuadro de la marca |

Se usa poco a propósito: si todo lleva degradado, nada destaca.

### Tokens por modo

| Token | Clase Tailwind | Claro | Oscuro | Para qué |
|---|---|---|---|---|
| `--bg` | `bg-bg` | `#F6F8FB` | `#080A0F` | Fondo del contenido |
| `--surface` | `bg-surface` | `#FFFFFF` | `#10141B` | Tarjetas, desplegables |
| `--surface-2` | `bg-surface-2` | `#F1F4F8` | `#171C25` | Cabecera de tablas, buscadores, hover |
| `--text` | `text-text` | `#0B1220` | `#F2F5F9` | Texto principal |
| `--muted` | `text-muted` | `#3F4856` | `#B4BCC8` | Texto secundario |
| `--dim` | `text-dim` | `#5D6675` | `#8891A0` | Texto de apoyo, placeholders |
| `--line` / `--line-strong` | `border-line` / `border-line-strong` | `#E6E9EF` / `#CDD3DD` | `#1E242E` / `#2D3542` | Bordes suaves / de campos y botones |
| `--primary` | `bg-primary` | `#0E7490` | `#22D3EE` | Botón principal |
| `--on-primary` | `text-on-primary` | `#FFFFFF` | `#04222B` | Texto sobre el botón principal |
| `--primary-text` | `text-primary-text` | `#0E7490` | `#5FDFF2` | Enlaces, opción activa |
| `--primary-soft` / `--primary-border` | `bg-primary-soft` / `border-primary-border` | teal al 8 % / 30 % | cian al 10 % / 30 % | Fondo y borde de lo activo |
| `--side-*`, `--header-bg` | — | blanco | `#0C0F15` | Sidebar y header |

El modo oscuro es **casi negro y neutro** (no azul): el color lo pone solo el acento cian.

### Estados de SUNAT (`.ui-status`, iguales en toda la app)

| Estado | Clase | Claro | Oscuro |
|---|---|---|---|
| Aceptado | `is-ok` | `#15803D` | `#4ADE80` |
| Con observaciones | `is-info` | `#0E7490` | `#22D3EE` |
| Pendiente | `is-warn` | `#A8560A` | `#FBBF24` |
| Rechazado | `is-err` | `#B91C1C` | `#F87171` |

## 3. Tipografía

| Rol | Fuente | Dónde |
|---|---|---|
| Títulos y cifras | Space Grotesk (`font-display`) | Marca, título de página, títulos de tarjeta, indicadores |
| Texto | Inter (`font-sans`) | Todo lo demás; base de 14,4 px |
| Datos y etiquetas | JetBrains Mono (`font-mono`) | RUC, número de comprobante, bajada de la marca, etiquetas en mayúsculas |

Los campos de formulario usan 16 px para que iOS no haga zoom al enfocarlos.

## 4. Modo claro y oscuro

- La clase `.dark` en `<html>` cambia todos los tokens. `ThemeService` la pone según la elección del
  usuario: claro, oscuro o automático (sigue al sistema). Se recuerda en el navegador.
- `index.html` aplica la preferencia antes de que cargue Angular, para que no parpadee.
- Regla: ningún componente escribe un color fijo; siempre tokens.

## 5. Layout

Misma estructura que peajes. Componentes en `src/app/layout/`; estilos en `styles.css`, sección 4.

| Parte | Componente | Clase | Contenido |
|---|---|---|---|
| Línea superior | `App` | `.app-topline` | 2 px con el degradado; en toda la app, también sin sesión |
| Estructura | `main-layout` | `.app-wrapper` | Grilla de 2 columnas; `.is-contraido` y `.is-panel-abierto` cambian el estado |
| Marca | `[appBrand]` (shared) | `.app-brand` | Recuadro con icono + "InvoiceSystem" + bajada |
| Header | `header` | `.app-header` | ☰ a la izquierda; **Emitir**, tema, pantalla completa y usuario (nombre, empresa activa y perfil) a la derecha. En celular, la empresa va a la izquierda (`.app-header-empresa`) |
| Elige tu empresa | `elegir-empresa` (features/empresas) | `.app-elegir*` | Ver abajo |
| Sidebar | `sidebar` | `.app-sidebar` | Buscador (`.app-menu-search`) y menú (`.app-menu`) |
| Contenido | `main-layout` | `.app-main` | Título (`.app-page-title`), breadcrumb (`.app-breadcrumb`) y la pantalla |
| Footer | `footer` | `.app-footer` | © producto, versión y la firma de ZIARON (el ambiente de SUNAT es de cada empresa: se ve en sus datos) |
| Barra inferior | `bottom-nav` | `.app-bottom-nav` | Solo celular: Inicio, Comprobantes, Emitir, Clientes, Menú |

**Emitir siempre a un clic:** botón con el degradado en el header (escritorio y tablet) y botón central de
la barra inferior (celular). Es lo que más hace el usuario.

### Empresa activa y "Elige tu empresa"

Pedido del usuario (como en los sistemas multiempresa que ya conoce): la empresa se elige en una pantalla
aparte, a pantalla completa y sin menú, como una pantalla de bloqueo; en el header solo se informa.

- **Header:** bajo el nombre del usuario, la empresa activa y su perfil en ella (`.app-user-empresa`,
  `.app-user-role`). En celular, donde no hay espacio bajo el nombre, la empresa va a la izquierda. No es
  un botón: se cambia desde el menú del usuario.
- **Menú del usuario:** Mi perfil, **Cambiar de empresa** (abre la pantalla de abajo, donde también se registra
  otra empresa) y Cerrar sesión. Sin más datos de la empresa: ya se ven bajo el nombre.
- **`/elegir-empresa`** (`ElegirEmpresaComponent`): se abre al iniciar sesión si el usuario tiene varias
  empresas (con una sola entra directo) y desde "Cambiar de empresa". Mientras no elija, ninguna otra
  pantalla se abre (`authGuard`), salvo registrar una empresa nueva.
  - **Tabla** de 10 empresas por página (razón social, RUC y tu perfil; la actual dice "Actual"), las usadas
    más recientemente primero. Pensada para estudios contables con 50 o 100 empresas.
  - **Buscador** siempre visible: filtra la tabla mientras se escribe, por RUC o razón social (la tabla hace
    de autocompletado). A su derecha, el **paginado** ("1–10 de 53" y ‹ ›), para que siempre se vea.
  - **Elegir en dos pasos**, para que un clic accidental no cambie de empresa: un clic selecciona la fila
    (círculo marcado y fondo de color); se entra con **Continuar**. Atajos: doble clic en la fila o Enter.
    La empresa actual (o la primera) viene seleccionada.
  - Teclado: ↑ ↓ cambian la fila, Re Pág / Av Pág la página, Enter continúa y Escape vuelve sin cambiar. La
    leyenda está en la barra de abajo.
  - Barra de acciones pegada abajo: "Registrar otra empresa", leyenda, "Volver" (si ya trabajaba con una) y
    **Continuar**. En celular los botones ocupan todo el ancho (Continuar primero), sin leyenda, y cada fila
    muestra el RUC y el perfil bajo el nombre.
  - Al continuar: aviso "Ahora trabajas con …" y vuelve a la pantalla en la que estaba (o a la que iba).
- **No hay paso de "elegir perfil":** cada usuario tiene un solo perfil por empresa y se ve en la tarjeta.
- **Emitir** muestra arriba "Emites como … · RUC …", para no equivocarse de empresa.

### Menú (hasta 3 niveles)

Definido en `core/config/menu.config.ts` (`MenuItem`). Se lee como un árbol:

| Nivel | Qué es | Aspecto |
|---|---|---|
| 1 | Sección (Ventas, Catálogos…) | Icono y texto en negrita |
| 2 | Pantalla o grupo | Cuelga de una línea guía, con icono |
| 3 | Pantalla dentro de un grupo | Segunda línea guía, sin icono |

- Pantalla actual: fondo suave, texto en color de acción y una marca sobre la línea guía (`.is-active`).
  La sección y el grupo que la contienen llevan el icono en color de acción (`.contiene-activa`).
- **Buscador:** filtra sin distinguir tildes ni mayúsculas y abre las ramas que coinciden. Enter abre la
  primera pantalla encontrada; Escape limpia; **Ctrl + K** lo enfoca desde cualquier parte.
- En tablet y celular las opciones son más altas (44 px) para tocarlas con el dedo.

## 6. Pantallas sin sesión (`.auth-*`)

Inicio de sesión (`/auth/login`), crear cuenta (`/auth/register`) y recuperar contraseña (`/auth/recovery`)
comparten `AuthLayoutComponent` (styles.css, sección 6):

- **Desde 1024 px:** dos columnas. A la izquierda, panel de marca siempre oscuro (retícula de puntos y
  brillo, como la web de ZIARON) con la marca, una frase y tres beneficios. A la derecha, el formulario.
- **Tablet y celular:** solo el formulario, con la marca arriba.
- Botón de tema arriba a la derecha; versión abajo.

Inicio de sesión: correo, contraseña (con botón para verla), "Recordar mi correo en este equipo",
"¿La olvidaste?", estado "Ingresando…" y errores en lenguaje claro. Tras entrar vuelve a la pantalla a la
que se iba.

Crear cuenta (`.auth-card-ancha` + `.auth-form-ancho`): **sin scroll en laptops de 768 px de alto, aun con
los mensajes de error** (pedido de Wilmer). El formulario usa el ancho de la mitad derecha (hasta 37rem) en una
retícula de 6 columnas: nombres, apellido paterno y materno en una fila desde 768 px (nombres y luego los dos
apellidos entre 640 y 767 px); correo en una fila; contraseña y repetirla lado a lado, con las reglas debajo.
Entre 1024 y 1279 px el panel de marca se angosta para darle espacio. En pantallas bajas se reduce el aire
vertical del contenido. Mensajes de error cortos (una línea) y sin textos de ayuda que no aporten. En celular
el formulario va en una columna y puede desplazarse.

Campos de crear cuenta: nombres y apellidos, correo, contraseña con sus reglas marcadas
en verde mientras se escribe (`.ui-reglas`: 8 caracteres, una letra, un número; las mismas que valida la
API), repetir contraseña y aceptar los términos. Si el correo ya tiene cuenta, ofrece iniciar sesión o
recuperar la contraseña. Al crearla, confirma el resultado y ofrece un botón para iniciar sesión; no crea una
sesión automáticamente.

Usuario sin empresas: bajo su nombre dice "Sin empresa" y el panel muestra "Registra tu primera empresa"
en lugar de los indicadores, con el botón para registrarla.

Avisos al llegar al inicio de sesión: la sesión venció, o **se inició sesión con su cuenta en otro navegador
o dispositivo** (la API permite una sola sesión por usuario). Al cerrar sesión a propósito no se muestra aviso.

Verificación en dos pasos (`/auth/two-factor`): solo se llega tras una contraseña correcta de una cuenta con MFA.
Icono de escudo, título "Verificación en dos pasos", un campo grande de 6 dígitos (monoespaciado, `inputmode`
numérico, `autocomplete="one-time-code"`) que se verifica solo al completarse, la hora a la que vence el paso y el
enlace "¿No tienes tu teléfono? Usa un código de recuperación" (cambia el campo a `ABCDE-12345`). Si el paso vence o se
agotan los intentos, un aviso ámbar y un único botón "Volver a iniciar sesión".

Con un celular verificado (y proveedor), debajo aparece "¿Sin tu aplicación? Recibe un código en tu celular ••• 321"
con un botón por medio (Mensaje de texto, Llamada). Se pide una vez; luego un aviso cian dice a dónde se envió y el
código se escribe en el mismo campo.

Confirmar correo (`/auth/confirm-email`): con `#token=…` confirma solo; sin enlace (o si el enlace falló) muestra
correo + "Enviarme un código" y luego el campo del código. Desde el inicio de sesión, si la cuenta debe confirmar su
correo, el error sale en ámbar con el botón "Confirmar mi correo con un código" (el correo viaja en el estado de la
navegación, nunca en la URL).

Recuperar contraseña (`/auth/recovery`): correo y "¿Cómo quieres recuperarla?" (enlace o código de 6 dígitos). Con
código, la misma tarjeta pasa a código + contraseña nueva (con `.ui-reglas`) + repetir, y se confirma antes de
guardar.

Contraseña temporal (`/auth/change-password`): quien entra con la clave que le dio un administrador solo
ve esta pantalla hasta crear la suya; luego entra con los permisos de su perfil.

## 7. Mantenimientos (patrón)

Clientes, Usuarios y Perfiles siguen el mismo patrón, para que el usuario aprenda una vez:

- **Una tarjeta** con barra arriba (`.ui-toolbar`): buscador, filtros y la acción principal a la derecha
  ("Nuevo cliente", "Agregar usuario").
- **Tabla** en tablet y escritorio; **lista** en celular (`.ui-list`), con lo esencial y el botón editar.
- **Alta y edición en una ventana** (`app-modal`), nunca en otra página: no se pierde el lugar en la lista.
- **Acciones de fila** con iconos (`.ui-icon-btn`), con `aria-label` y `title`. Las destructivas piden
  confirmación (`ConfirmService`) y explican la consecuencia.
- **Avisos breves** al terminar ("Cliente registrado: …") y estados vacíos que dicen qué hacer.
- Lo que el perfil no permite **no se muestra** (botones, opciones del menú).

## 7.1 Confirmaciones (regla)

Todo proceso se confirma antes de hacerse (pedido del usuario): emitir, registrar, guardar, dar acceso,
cambiar la contraseña, eliminar. Con `ConfirmService.preguntar()` (ventana de SweetAlert2 vía `AlertService`):

- Título en pregunta ("¿Emitir la boleta?") y un mensaje breve y genérico de lo que va a pasar ("Se emitirá
  la boleta por S/ 115.00 y se enviará a SUNAT. ¿Deseas continuar?").
- Botones "Sí, …" (primero, con el foco: Enter confirma) y "Cancelar" o "Revisar". ← → cambian de botón;
  Escape cancela. Al cerrar, el foco vuelve al campo o botón donde estaba, para seguir con el teclado.
- Las acciones destructivas llevan el botón en rojo (`peligro: true`) y el icono de advertencia.
- En celular los botones van a lo ancho, uno debajo del otro ("Sí" arriba).

## 7.2 Mensajes y toasts (SweetAlert2)

`AlertService` (la misma API que en Peajes) pinta avisos, confirmaciones y toasts con el aspecto de la app:
superficie, borde y sombra de las ventanas, título en Space Grotesk, iconos con los colores de estado (`--ok`,
`--err`, `--warn`, `--info`; la pregunta en `--primary`) y botones `.ui-btn`. Los toasts van abajo a la derecha
(en celular, sobre la barra inferior), se cierran solos en 4–5 s con barra de progreso, se pausan con el mouse
encima y tienen ✕. Estilos en `styles.css`, sección 8.

## 7.3 Selectores de fecha

`<app-date-picker>` y sus variantes (fecha y hora, hora, mes, rango con rangos rápidos ⚡) usan el mismo
`.ui-input` con los botones dentro, a la derecha (✕ para limpiar y el calendario). Se escribe solo con números
(las barras se agregan solas) o se elige en el calendario: ↓ lo abre y pasa a los días, Enter o Escape lo
cierran. Los días fuera del rango permitido salen tachados. Pie con "Hoy" y "Limpiar". Estilos en
`styles.css`, sección 7 (`.ui-picker`, `.app-picker-calendar`).

## 8. Responsive

| Ancho | Comportamiento |
|---|---|
| < 360 px | La empresa del header oculta el recuadro de iniciales; "Elige tu empresa" oculta la bajada de la marca |
| < 640 px (celular compacto) | Las acciones de formularios ocupan el ancho disponible; los rangos de fecha divididos se apilan y muestran «Desde» / «Hasta»; las acciones secundarias de una tabla pueden conservar solo su icono |
| < 768 px (celular) | Barra inferior; header con ☰, empresa activa y avatar (tema dentro del menú del usuario); tablas pasan a lista; indicadores en 2 columnas |
| < 992 px (tablet) | Una columna; el sidebar es un panel con fondo oscurecido |
| < 1024 px | El botón del header dice solo "Emitir"; sin panel de marca en el inicio de sesión |
| ≥ 992 px | Sidebar fijo; se contrae a iconos con ☰ (se recuerda) y se despliega al pasar el mouse |
| ≥ 1920 / 2560 / 3840 px | Se escala la base de la tipografía (17 / 20 / 28 px) para Full HD, 2K y 4K |

Revisado sin scroll horizontal en 320, 390, 800, 820, 1024, 1280, 1440 y 1920 px.

## 9. Componentes de estilo (`.ui-*`)

| Clase | Uso |
|---|---|
| `.ui-card`, `.ui-card-header`, `.ui-card-title`, `.ui-card-subtitle` | Tarjetas |
| `.ui-btn` + `.ui-btn-primary` / `.ui-btn-ghost` / `.ui-btn-brand`; `.ui-btn-sm`, `.ui-btn-lg` | Botones. Uno solo principal por bloque; `brand` solo para Emitir |
| `.ui-link` | Enlace de texto |
| `.ui-field`, `.ui-label`, `.ui-input-wrap`, `.ui-input` (`.is-invalid`), `.ui-input-action`, `.ui-field-error`, `.ui-check`, `.ui-reglas` | Campos de formulario |
| `.ui-alert` + `.is-info` / `.is-ok` / `.is-warn` / `.is-err` | Aviso dentro de la página |
| `.ui-status` + `.is-ok` / `.is-info` / `.is-warn` / `.is-err` | Estado del comprobante en SUNAT |
| `.ui-env` (+ `.is-produccion`) | Ambiente de SUNAT de la empresa (BETA en ámbar, PRODUCCIÓN en verde), en "Datos de la empresa" |
| `.ui-dropdown`, `.ui-dropdown-item`, `.ui-dropdown-title`, `.ui-dropdown-divider` | Desplegables |
| `.ui-table-wrap`, `.ui-table` (`.is-num` en celdas numéricas) | Tablas con desplazamiento horizontal propio |
| `.ui-kpi`, `.ui-kpi-icon`, `.ui-kpi-value` (`--kpi-color`, `--kpi-bg`) | Indicadores |
| `.ui-picker`, `.ui-picker-btn`, `.ui-picker-menu` | Selectores de fecha (sección 7.3) |
| `.ui-select` | Lista desplegable nativa con el aspecto de `.ui-input` |
| `.ui-field-help` | Ayuda bajo un campo |
| `.ui-toolbar`, `.ui-search` | Barra sobre una tabla: buscador a la izquierda, acciones a la derecha |
| `.ui-acciones`, `.ui-acciones--card` | Grupo reutilizable de acciones de formulario; en móvil sus botones ocupan todo el ancho y, dentro de una tarjeta, conserva un separador superior |
| `.ui-btn-icono-movil` | Acción compacta: muestra solo el icono bajo 640 px y el texto desde 640 px |
| `.ui-icon-btn` (`.is-danger`), `.ui-btn-danger` | Acciones de una fila; botón de acción destructiva |
| `.ui-tag` (`.is-primary`) | Etiqueta neutra: tipo de documento, perfil, "Tú" |
| `.ui-chip` | Botón compacto de atajo (ítems frecuentes en Emitir); mínimo 1.9 rem de alto para el dedo |
| `.ui-empty` | Estado vacío o de carga dentro de una tarjeta |
| `.ui-pager` | Paginación bajo una tabla |
| `.ui-list` | La tabla en celular: una fila por elemento |
| `.ui-modal` y partes | Ventana modal (`ModalComponent`); en celular sube desde abajo, a lo ancho |
| `.ui-suggest` | Sugerencias de un campo con búsqueda (distrito) |
| `.ui-secret` | Valor que se muestra una sola vez (contraseña temporal, clave manual de MFA), con botón copiar |
| `.ui-qr` | Código QR sobre `--qr-fondo` (blanco también en modo oscuro, para que lo lea la cámara) |
| `.ui-codigos` | Códigos de recuperación: rejilla monoespaciada de 1 columna (2 desde 360 px), borde punteado |
| `.ui-scroll`, `.ui-spin`, `.tabular` | Barra de desplazamiento discreta, icono girando, cifras alineadas |

## 10. Accesibilidad

- Foco visible con teclado en todo control (`:focus-visible`).
- Botones con `aria-label`; desplegables con `aria-expanded`; breadcrumb con `aria-current`; el buscador de
  empresas es un `combobox` con `listbox`; los errores de formulario se anuncian (`role="alert"`).
- Respeta "reducir movimiento" del sistema.
- Contraste AA: por eso el acento es teal en claro y cian en oscuro, y los rellenos con degradado usan la
  variante profunda con texto blanco.

## 11. Centro de seguridad de la cuenta

`<app-seguridad-cuenta>` en Mi perfil (debajo de datos y contraseña) y en la configuración guiada (tras los pasos
obligatorios, como paso recomendado). Una tarjeta con cabecera (escudo, título, subtítulo y nivel: "Protección
básica" ámbar, "buena" cian, "alta" verde; en celular el nivel baja bajo el subtítulo) y una fila por protección:
icono en círculo de estado, título con `.ui-status` ("Activa", "Recomendada", "Próximamente"), una línea de
explicación y una sola acción a la derecha (abajo en celular).

La ventana de activación (`app-modal`, ancho `lg`) sigue tres pasos numerados: instalar la aplicación, escanear el QR
(o copiar la clave manual en grupos de cuatro, que se cortan por grupo y no por letra) y escribir el código. Luego
la misma ventana muestra los códigos de recuperación con aviso ámbar "Solo los verás esta vez", Copiar, Descargar
.txt y la casilla "Ya guardé mis códigos". Desactivar usa el botón rojo y un aviso ámbar que recomienda no hacerlo.

Verificar el celular y confirmar el correo con código usan la misma ventana chica (`<app-verificar-contacto>`): primero
"Enviar código" (en el celular se elige el medio con radios), luego el campo de 6 dígitos y "Verificar", con "Enviar
otro código" como enlace. En la fila del correo sin confirmar, "Confirmar con código" es la acción principal y "Enviar
enlace" la secundaria.

"Actividad reciente" (`<app-actividad-cuenta>`, solo en Mi perfil, debajo del centro de seguridad): una fila por
evento con icono en círculo (verde neutro si es normal, ámbar con escudo si conviene revisarlo), la descripción y,
en texto chico, fecha, hora e IP.

## 12. Confirma que eres tú (reautenticación)

Ventana global chica (`<app-reautenticacion>` en `App`, cargada con `@defer` la primera vez que hace falta): título
"Confirma que eres tú", subtítulo "Por seguridad, esta acción pide tu contraseña otra vez.", contraseña con ver/ocultar
y, si la cuenta tiene dos pasos, el código. Botones Cancelar y Confirmar. La abre `authInterceptor` ante un 403
`reautenticacion-requerida`; al confirmar se repite la acción sola. No se suma otra confirmación: la acción ya se
confirmó antes con `ConfirmService`.

En Usuarios, "Restablecer acceso" es un botón de icono con llave (solo en las personas que administra la cuenta);
se confirma en rojo y muestra la contraseña temporal en la misma ventana de "Cuenta creada" con el título "Acceso
restablecido" y, si se le apagó la verificación en dos pasos, un aviso cian.

Registrar empresa: al consultar el RUC, si SUNAT no responde o no lo encuentra, aviso rojo arriba de los campos
("…Puedes completar los datos a mano."); si lo reporta con baja o no habido, aviso ámbar que explica que así no
podrá emitir.

## 13. Guías de remisión

Emitir guía usa el mismo lenguaje que Emitir comprobante (`.ui-compact`, dos columnas desde `lg`): a la izquierda,
el selector segmentado Remitente / Transportista (con una línea que explica quién emite cada una), serie y número de
referencia, inicio del traslado, motivo y el selector segmentado Público / Privado; debajo, Destinatario y Recorrido.
A la derecha, solo la tarjeta que corresponde a la modalidad (Transportista, o Vehículo y conductor), los bienes en
filas con su unidad y cantidad, y el peso bruto con una nota de que no se calcula de las cantidades. Si no hay serie
del tipo, un aviso ámbar lleva a "Series y numeración". El resultado reutiliza el patrón de Emitir: icono, título
("¡Guía emitida!" o "Guía registrada, falta enviarla") y el detalle con las descargas.

El estado de una guía sin enviar se muestra en ámbar ("Sin enviar"); el resto sigue el semáforo de los comprobantes.

## 14. Webhooks y zona de cierre de la empresa

Webhooks: lista con la URL en monoespaciada, estado (Activo / Pausado), eventos y último aviso; acciones con iconos
(historial, editar, secreto nuevo, eliminar). El secreto aparece una sola vez en `.ui-secret` con "Copiar" y "Ya lo
guardé". El historial es una tabla con el estado de cada entrega y la respuesta HTTP.

"Dejar de usar esta empresa" va al final de "Datos de la empresa": dos filas (Salir, botón ghost; Desactivar, botón
rojo) con su explicación, ambas confirmadas en rojo y con reautenticación.

## 15. Contratación y área de plataforma

En "Plan y suscripción", las tarjetas de los planes de pago son seleccionables (clic, Enter o espacio; `role="radio"`):
la elegida se marca con borde y fondo de acento y un check, y aparece una barra fija con el plan, el precio y
"Continuar". El plan activo lleva "Tu plan" y no se elige. "Ver planes"/"Cambiar de plan" en la cabecera baja a la
lista. La ventana abre con el plan y el ciclo elegidos y calcula el importe sola (también al cambiar plan, ciclo o
modalidad); el cupón se aplica con su botón. Luego "Crear orden" (confirmada). Las órdenes se listan debajo con su estado en lenguaje claro;
el estado viene siempre de la API ("Constancia en revisión" no es "Plan activado"). Medios no habilitados se muestran
como "próximamente", nunca como un botón que falla.

"Plataforma" es un grupo del menú separado de los permisos de empresa: se ve solo con permisos de plataforma vigentes y
no se cierra al cambiar de empresa. Pagos: dos tarjetas con tabla (intentos y constancias); cada acción abre una ventana
con motivo obligatorio y luego la confirmación (cerrar y rechazar, en rojo). Auditoría: pestañas Auditoría / Eventos
técnicos, filtros en una fila desde `lg` y paginación Anterior/Siguiente sin total. Cuentas: cuatro indicadores
arriba, tabla con buscador y detalle en ventana (períodos y pagos). "Planes, cupones y bancos": pestañas con una tabla
cada una y el alta o edición en ventana. Planes a medida: una tarjeta por solicitud con su propuesta vigente.
