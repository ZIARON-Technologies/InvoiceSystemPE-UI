import { mensajeResultado, vistaEstado } from './comprobante.model';

describe('vistaEstado', () => {
  it('pinta el semáforo de SUNAT', () => {
    expect(vistaEstado('Aceptado').clase).toBe('is-ok');
    expect(vistaEstado('AceptadoConObservaciones').clase).toBe('is-warn');
    expect(vistaEstado('Rechazado').clase).toBe('is-err');
    expect(vistaEstado('PendienteEnvio').clase).toBe('is-info');
  });

  it('distingue el error que se reintenta solo del que hay que corregir', () => {
    expect(vistaEstado('ErrorEnvio', '2027-01-01T10:00:00Z')).toEqual({
      texto: 'Reintentando envío',
      clase: 'is-warn',
    });
    expect(vistaEstado('ErrorEnvio', null)).toEqual({ texto: 'Error de envío', clase: 'is-err' });
  });
});

describe('mensajeResultado', () => {
  it('felicita y dice qué hacer, con el número', () => {
    const r = mensajeResultado({
      tipoDocumento: '03',
      serieNumero: 'B001-00000001',
      estado: 'Aceptado',
    });
    expect(r.titulo).toBe('¡Boleta electrónica emitida!');
    expect(r.texto).toBe(
      'Tu boleta electrónica B001-00000001 fue aceptada por SUNAT. Ya puedes entregársela a tu cliente.',
    );
    expect(r.aviso).toBe('ok');
  });

  it('distingue el reintento automático del error que hay que corregir', () => {
    const base = {
      tipoDocumento: '01',
      serieNumero: 'F001-00000002',
      estado: 'ErrorEnvio' as const,
    };
    expect(mensajeResultado({ ...base, proximoIntento: '2027-01-01T10:00:00Z' }).aviso).toBe(
      'info',
    );
    expect(mensajeResultado({ ...base, proximoIntento: null }).texto).toContain('Reenviar a SUNAT');
  });
});
