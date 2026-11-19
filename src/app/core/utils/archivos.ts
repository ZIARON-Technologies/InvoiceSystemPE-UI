import { HttpResponse } from '@angular/common/http';

/** Nombre del archivo de la cabecera Content-Disposition (`filename*=` o `filename=`), o el de respaldo. */
export function nombreDeArchivo(contentDisposition: string | null, respaldo: string): string {
  if (!contentDisposition) {
    return respaldo;
  }
  const utf8 = /filename\*=UTF-8''([^;]+)/i.exec(contentDisposition);
  if (utf8) {
    return decodeURIComponent(utf8[1].trim());
  }
  const simple = /filename="?([^";]+)"?/i.exec(contentDisposition);
  return simple ? simple[1].trim() : respaldo;
}

/** Descarga en el navegador el archivo que devolvió la API (con su nombre original). */
export function guardarArchivo(respuesta: HttpResponse<Blob>, respaldo: string): void {
  if (!respuesta.body) {
    return;
  }
  const url = URL.createObjectURL(respuesta.body);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombreDeArchivo(respuesta.headers.get('Content-Disposition'), respaldo);
  enlace.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Descarga un texto generado en el navegador (por ejemplo, los códigos de recuperación) como archivo .txt. */
export function descargarTexto(nombre: string, contenido: string): void {
  const url = URL.createObjectURL(new Blob([contenido], { type: 'text/plain;charset=utf-8' }));
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombre;
  enlace.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
