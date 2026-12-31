import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { API } from '../../config/api.config';
import { DatosProducto, PaginaProductos, Producto } from '../../models/producto.model';

/** Productos y servicios de la empresa activa. */
@Injectable({ providedIn: 'root' })
export class ProductosApi {
  private readonly http = inject(HttpClient);

  buscar(filtro: {
    buscar: string;
    incluirInactivos: boolean;
    pagina: number;
    tamano: number;
    /** Familia de afectación del IGV: 10 gravado, 20 exonerado, 30 inafecto. */
    tipoAfectacionIgv?: string;
  }): Observable<PaginaProductos> {
    const params = Object.fromEntries(
      Object.entries(filtro).filter(([, valor]) => valor !== '' && valor !== undefined),
    ) as Record<string, string | number | boolean>;
    return this.http.get<PaginaProductos>(API.productos, { params });
  }

  crear(datos: DatosProducto): Observable<Producto> {
    return this.http.post<Producto>(API.productos, datos);
  }

  actualizar(idPublico: string, datos: DatosProducto): Observable<Producto> {
    return this.http.put<Producto>(`${API.productos}/${idPublico}`, datos);
  }

  cambiarEstado(idPublico: string, activo: boolean): Observable<Producto> {
    return this.http.put<Producto>(`${API.productos}/${idPublico}/estado`, { activo });
  }
}
