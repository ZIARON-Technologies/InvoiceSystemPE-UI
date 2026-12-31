import type { EstadoPlan } from '../services/api/suscripcion.api';
import { avisarRenovacion, diasParaVencer, fechaVencimiento, textoVencimiento } from './renovacion';

const plan = (estado: EstadoPlan['estado'], fechaFin: string | null): EstadoPlan => ({
  codigo: 'PYME',
  nombre: 'Pyme',
  estado,
  finPrueba: null,
  fechaFin,
  maxEmpresas: 1,
  maxUsuarios: 3,
  maxComprobantesMes: 500,
  permiteApi: false,
  empresasUsadas: 1,
  usuariosUsados: 1,
  comprobantesMesUsados: 10,
  ciclo: 'Mensual',
  personalizado: false,
});

describe('aviso de renovación', () => {
  // 15/01/2027 a las 09:00 en Lima.
  const ahora = new Date('2027-01-15T14:00:00Z');

  it('cuenta días calendario en hora de Perú', () => {
    // 18/01 a las 23:00 en Lima ya es 19/01 en UTC.
    expect(diasParaVencer(plan('Activa', '2027-01-19T04:00:00Z'), ahora)).toBe(3);
    expect(diasParaVencer(plan('Activa', '2027-01-15T23:00:00Z'), ahora)).toBe(0);
    // Sin zona horaria se interpreta como UTC.
    expect(diasParaVencer(plan('Activa', '2027-01-19T04:00:00'), ahora)).toBe(3);
  });

  it('solo aplica a planes activos con fecha de fin', () => {
    expect(diasParaVencer(plan('Prueba', '2027-01-19T04:00:00Z'), ahora)).toBeNull();
    expect(diasParaVencer(plan('Activa', null), ahora)).toBeNull();
    expect(diasParaVencer(null, ahora)).toBeNull();
  });

  it('avisa desde 7 días antes hasta el mismo día', () => {
    expect(avisarRenovacion(7)).toBe(true);
    expect(avisarRenovacion(0)).toBe(true);
    expect(avisarRenovacion(8)).toBe(false);
    expect(avisarRenovacion(-1)).toBe(false);
    expect(avisarRenovacion(null)).toBe(false);
  });

  it('describe el vencimiento', () => {
    expect(textoVencimiento(0)).toBe('vence hoy');
    expect(textoVencimiento(1)).toBe('vence mañana');
    expect(textoVencimiento(5)).toBe('vence en 5 días');
  });

  it('muestra la fecha de fin en hora de Perú', () => {
    expect(fechaVencimiento('2027-01-19T04:00:00Z')).toBe('18/01/2027');
    expect(fechaVencimiento('2027-01-19T04:00:00')).toBe('18/01/2027');
  });
});
