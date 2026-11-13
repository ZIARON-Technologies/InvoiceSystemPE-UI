import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { API } from '../../config/api.config';
import { Cliente, ConsultaDocumento, DatosCliente, Pagina } from '../../models/cliente.model';

/** Clientes de la empresa activa. */
@Injectable({ providedIn: 'root' })
export class ClientesApi {
  private readonly http = inject(HttpClient);

  buscar(filtro: {
    buscar: string;
    incluirInactivos: boolean;
    pagina: number;
    tamano: number;
  }): Observable<Pagina<Cliente>> {
    const params: Record<string, string | number | boolean> = {
      incluirInactivos: filtro.incluirInactivos,
      pagina: filtro.pagina,
      tamano: filtro.tamano,
    };
    if (filtro.buscar.trim()) {
      params['buscar'] = filtro.buscar.trim();
    }
    return this.http.get<Pagina<Cliente>>(API.clientes, { params });
  }

  /**
   * Busca un documento para completar el cliente al emitir: primero en los clientes de la empresa y luego en
   * SUNAT (RUC) o RENIEC (DNI). Responde 404 si no se encontró.
   */
  consultar(tipoDocumento: string, numero: string): Observable<ConsultaDocumento> {
    return this.http.get<ConsultaDocumento>(`${API.clientes}/consultar`, {
      params: { tipoDocumento, numero },
    });
  }

  crear(datos: DatosCliente): Observable<Cliente> {
    return this.http.post<Cliente>(API.clientes, datos);
  }

  actualizar(idPublico: string, datos: DatosCliente): Observable<Cliente> {
    return this.http.put<Cliente>(`${API.clientes}/${idPublico}`, datos);
  }

  cambiarEstado(idPublico: string, activo: boolean): Observable<Cliente> {
    return this.http.put<Cliente>(`${API.clientes}/${idPublico}/estado`, { activo });
  }
}
