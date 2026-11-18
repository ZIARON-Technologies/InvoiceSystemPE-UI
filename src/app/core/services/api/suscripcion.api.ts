import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '../../config/api.config';

export interface EstadoPlan { codigo: string; nombre: string; estado: 'Prueba' | 'Activa' | 'Vencida' | 'Cancelada'; finPrueba: string | null; fechaFin: string | null; maxEmpresas: number | null; maxUsuarios: number | null; maxComprobantesMes: number | null; permiteApi: boolean; empresasUsadas: number; usuariosUsados: number; comprobantesMesUsados: number; }
export interface PlanDisponible { codigo: string; nombre: string; descripcion: string; precioMensual: number; precioAnual: number; recomendado: boolean; maxEmpresas: number | null; maxUsuarios: number | null; maxComprobantesMes: number | null; permiteApi: boolean; beneficios: string[]; }
@Injectable({ providedIn: 'root' }) export class SuscripcionApi { private readonly http = inject(HttpClient); obtener(): Observable<EstadoPlan> { return this.http.get<EstadoPlan>(API.plan); } listarPlanes(): Observable<PlanDisponible[]> { return this.http.get<PlanDisponible[]>(API.planesCatalogo); } }
