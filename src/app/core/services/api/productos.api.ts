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
  }): Observable<PaginaProductos> {
    return this.http.get<PaginaProductos>(API.productos, { params: filtro });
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
