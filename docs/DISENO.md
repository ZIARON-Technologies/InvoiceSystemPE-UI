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
| Header | `header` | `.app-header` | ☰ y empresa a la izquierda; **Emitir**, tema, pantalla completa y usuario a la derecha |
| Selector de empresa | `company-switcher` | `.app-company*` | Ver abajo |
| Sidebar | `sidebar` | `.app-sidebar` | Buscador (`.app-menu-search`) y menú (`.app-menu`) |
| Contenido | `main-layout` | `.app-main` | Título (`.app-page-title`), breadcrumb (`.app-breadcrumb`) y la pantalla |
| Footer | `footer` | `.app-footer` | © producto, versión, ambiente de SUNAT (`.ui-env`) y la firma de ZIARON |
| Barra inferior | `bottom-nav` | `.app-bottom-nav` | Solo celular: Inicio, Comprobantes, Emitir, Clientes, Menú |

**Emitir siempre a un clic:** botón con el degradado en el header (escritorio y tablet) y botón central de
la barra inferior (celular). Es lo que más hace el usuario.

### Selector de empresa

Un usuario (sobre todo un contador) puede tener muchas empresas, así que no es una lista fija:

- Al abrir muestra las **5 usadas más recientemente**.
- Al escribir busca **por RUC o razón social**, sin distinguir tildes ni mayúsculas, espera 220 ms tras la
  última tecla y muestra **hasta 10**; si hay más, pide seguir escribiendo.
- Resalta lo que coincide. La empresa actual lleva un visto; las demás, el rol del usuario en ellas.
- Teclado: ↑ ↓ para moverse, Enter para elegir, Escape para cerrar.
- En celular se abre a pantalla completa.
- Al cambiar, un aviso confirma: "Ahora trabajas con …".

La búsqueda la hace la API (`EmpresasApi.buscar(texto, top)`); hoy responde una versión de ejemplo.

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
- Botón de tema arriba a la derecha; versión y ambiente de SUNAT abajo.

Inicio de sesión: correo, contraseña (con botón para verla), "Recordar mi correo en este equipo",
"¿La olvidaste?", estado "Ingresando…" y errores en lenguaje claro. Avisos al llegar por cierre de sesión
o por sesión vencida. Tras entrar vuelve a la pantalla a la que se iba.

Crear cuenta: nombres y apellidos (en dos columnas desde 640 px), correo, contraseña con sus reglas marcadas
en verde mientras se escribe (`.ui-reglas`: 8 caracteres, una letra, un número; las mismas que valida la
API), repetir contraseña y aceptar los términos. Si el correo ya tiene cuenta, ofrece iniciar sesión o
recuperar la contraseña. Al crearla, entra directo al panel con un aviso de bienvenida.

Usuario sin empresas: el selector del header dice "Sin empresa" y el panel muestra "Registra tu primera
empresa" en lugar de los indicadores, con el botón para registrarla.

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

## 8. Responsive

| Ancho | Comportamiento |
|---|---|
| < 360 px | El selector de empresa oculta el recuadro de iniciales |
| < 768 px (celular) | Barra inferior; header con ☰, empresa y avatar (tema dentro del menú del usuario); selector de empresa a pantalla completa; tablas pasan a lista; indicadores en 2 columnas |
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
| `.ui-env` (+ `.is-produccion`) | Ambiente de SUNAT (BETA en ámbar, PRODUCCIÓN en verde) |
| `.ui-dropdown`, `.ui-dropdown-item`, `.ui-dropdown-title`, `.ui-dropdown-divider` | Desplegables |
| `.ui-table-wrap`, `.ui-table` (`.is-num` en celdas numéricas) | Tablas con desplazamiento horizontal propio |
| `.ui-kpi`, `.ui-kpi-icon`, `.ui-kpi-value` (`--kpi-color`, `--kpi-bg`) | Indicadores |
| `.ui-toasts`, `.ui-toast` (`.is-ok`, `.is-err`) | Notificaciones (`ToastService`) |
| `.ui-select` | Lista desplegable nativa con el aspecto de `.ui-input` |
| `.ui-field-help` | Ayuda bajo un campo |
| `.ui-toolbar`, `.ui-search` | Barra sobre una tabla: buscador a la izquierda, acciones a la derecha |
| `.ui-icon-btn` (`.is-danger`), `.ui-btn-danger` | Acciones de una fila; botón de acción destructiva |
| `.ui-tag` (`.is-primary`) | Etiqueta neutra: tipo de documento, perfil, "Tú" |
| `.ui-empty` | Estado vacío o de carga dentro de una tarjeta |
| `.ui-pager` | Paginación bajo una tabla |
| `.ui-list` | La tabla en celular: una fila por elemento |
| `.ui-modal` y partes | Ventana modal (`ModalComponent`); en celular sube desde abajo, a lo ancho |
| `.ui-suggest` | Sugerencias de un campo con búsqueda (distrito) |
| `.ui-secret` | Valor que se muestra una sola vez (contraseña temporal), con botón copiar |
| `.ui-scroll`, `.ui-spin`, `.tabular` | Barra de desplazamiento discreta, icono girando, cifras alineadas |

## 10. Accesibilidad

- Foco visible con teclado en todo control (`:focus-visible`).
- Botones con `aria-label`; desplegables con `aria-expanded`; breadcrumb con `aria-current`; el buscador de
  empresas es un `combobox` con `listbox`; los errores de formulario se anuncian (`role="alert"`).
- Respeta "reducir movimiento" del sistema.
- Contraste AA: por eso el acento es teal en claro y cian en oscuro, y los rellenos con degradado usan la
  variante profunda con texto blanco.
