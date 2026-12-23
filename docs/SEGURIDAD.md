# Seguridad del frontend

Complementa `InvoiceSystemPE-API/docs/SEGURIDAD.md` (cabeceras, CORS, cookie y límites de la API).

## Política de seguridad de contenido (CSP)

La aplicación no tiene scripts en línea ni carga recursos de otros dominios, así que puede publicarse con una CSP
estricta. El servidor que sirva `dist/invoicesystempe-ui/browser` (Azure Static Web Apps, App Service, nginx…) debe
enviar con `index.html` y los archivos estáticos:

```text
Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; worker-src 'self' blob:; manifest-src 'self'
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()
Cross-Origin-Opener-Policy: same-origin
Strict-Transport-Security: max-age=31536000; includeSubDomains
```

- `style-src 'unsafe-inline'`: Angular, flatpickr y SweetAlert2 aplican estilos en línea. No permite ejecutar código.
- `img-src data: blob:`: QR de la verificación en dos pasos (data URI) y vistas previas de archivos descargados.
- `connect-src 'self'`: la API vive en el mismo origen (`/api/`). Si algún día se separa, se agrega su origen aquí.
- **Pago con Izipay (excepción):** el formulario de pago es el SDK oficial de Izipay, que se carga solo al pagar y
  solo si la API informa Izipay habilitado (`IzipayService`, URL en `environment.izipaySdkUrl`). Cuando se active, la
  CSP debe agregar su dominio: `script-src`, `frame-src` y `connect-src` con `https://sandbox-checkout.izipay.pe`
  (pruebas) o el dominio de producción que indique Izipay, y `Permissions-Policy` debe permitir `payment` a ese
  origen. Lista exacta por confirmar en el sandbox (el SDK puede abrir otros subdominios de Izipay); verificar en la
  compilación de producción que no haya violaciones. Los datos de tarjeta nunca pasan por la app.

Para que esto funcione:

- El tema guardado se aplica con `public/tema-inicial.js` (archivo, no script en línea) antes de que cargue Angular.
- La compilación de producción no incrusta el CSS crítico (`optimization.styles.inlineCritical: false` en
  `angular.json`): esa opción agrega un script en línea que la CSP bloquearía.
- **Regla:** nada de `<script>` en línea, atributos `on*=` en el HTML, `eval`/`new Function`, ni recursos de CDN o
  dominios externos (fuentes, iconos, QR, analítica). Todo se empaqueta con la aplicación.

**Verificado (20 nov 2026):** compilación de producción servida con esta CSP y la API en memoria: inicio de sesión,
registro, panel, Emitir factura (calendario, detracción y confirmación), Emitir guía y lista de comprobantes, sin
ninguna violación de CSP ni error en la consola; el tema oscuro se aplica antes de cargar.

## Sesión y datos en el navegador

- El token de acceso vive solo en memoria (`AuthService`); el de refresco, en la cookie `HttpOnly` de la API.
- `localStorage` solo para preferencias (`leerPreferencia` / `guardarPreferencia`), nunca datos sensibles.
- La API rechaza (403 `origen-no-permitido`) las llamadas a `/api/auth` hechas desde otro sitio.

## Integración continua

El CI falla con vulnerabilidades altas o críticas en las dependencias de producción (`npm audit --omit=dev
--audit-level=high`). Dependabot (`.github/dependabot.yml`) propone cada semana las actualizaciones de npm y de las
acciones de GitHub, siempre hacia `develop`.
