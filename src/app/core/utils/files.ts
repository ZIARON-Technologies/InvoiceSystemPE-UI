import { HttpResponse } from '@angular/common/http';

/** Nombre del archivo de la cabecera Content-Disposition (`filename*=` o `filename=`), o el de respaldo. */
export function fileName(contentDisposition: string | null, backup: string): string {
  if (!contentDisposition) {
    return backup;
  }
  const utf8 = /filename\*=UTF-8''([^;]+)/i.exec(contentDisposition);
  if (utf8) {
    return decodeURIComponent(utf8[1].trim());
  }
  const simple = /filename="?([^";]+)"?/i.exec(contentDisposition);
  return simple ? simple[1].trim() : backup;
}

/** Descarga en el navegador el archivo que devolvió la API (con su nombre original). */
export function saveFile(response: HttpResponse<Blob>, backup: string): void {
  if (!response.body) {
    return;
  }
  const url = URL.createObjectURL(response.body);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName(response.headers.get('Content-Disposition'), backup);
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Descarga el archivo con el nombre indicado (no el de la API). Sirve para nombres únicos por descarga, por ejemplo
 * con {@link marcaDeTiempo}, y así dos descargas seguidas no terminan en "archivo (1).pdf".
 */
export function saveAsFile(response: HttpResponse<Blob>, name: string): void {
  if (!response.body) {
    return;
  }
  const url = URL.createObjectURL(response.body);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Fecha y hora local de la descarga para el nombre del archivo: "2026-12-26_15-31-45". */
export function timeBrand(date = new Date()): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return (
    `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}_` +
    `${two(date.getHours())}-${two(date.getMinutes())}-${two(date.getSeconds())}`
  );
}

/** Descarga un texto generado en el navegador (por ejemplo, los códigos de recuperación) como archivo .txt. */
export function downloadText(name: string, content: string): void {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/plain;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
