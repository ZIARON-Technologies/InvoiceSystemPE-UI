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

/**
 * Descarga el archivo con el nombre indicado (no el de la API). Sirve para nombres únicos por descarga, por ejemplo
 * con {@link marcaDeTiempo}, y así dos descargas seguidas no terminan en "archivo (1).pdf".
 */
export function guardarArchivoComo(respuesta: HttpResponse<Blob>, nombre: string): void {
  if (!respuesta.body) {
    return;
  }
  const url = URL.createObjectURL(respuesta.body);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombre;
  enlace.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Fecha y hora local de la descarga para el nombre del archivo: "2026-12-26_15-31-45". */
export function marcaDeTiempo(fecha = new Date()): string {
  const dos = (n: number) => String(n).padStart(2, '0');
  return (
    `${fecha.getFullYear()}-${dos(fecha.getMonth() + 1)}-${dos(fecha.getDate())}_` +
    `${dos(fecha.getHours())}-${dos(fecha.getMinutes())}-${dos(fecha.getSeconds())}`
  );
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
