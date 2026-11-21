import {
  destinatarioEsLaEmpresa,
  numeroGuia,
  puedeEnviarGuia,
  requiereComprador,
  requiereEstablecimientos,
  requiereProveedor,
  requiereTransportista,
  requiereVehiculo,
  vistaEstadoGuia,
} from './guia-remision.model';

describe('guia-remision.model', () => {
  it('pide transportista solo en la remitente con transporte público', () => {
    expect(requiereTransportista('Remitente', '01')).toBe(true);
    expect(requiereTransportista('Remitente', '02')).toBe(false);
    expect(requiereTransportista('Transportista', '01')).toBe(false);
  });

  it('pide vehículo y conductor en transporte privado y siempre en la transportista', () => {
    expect(requiereVehiculo('Remitente', '02')).toBe(true);
    expect(requiereVehiculo('Remitente', '01')).toBe(false);
    expect(requiereVehiculo('Transportista', null)).toBe(true);
  });

  it('con un vehículo M1 o L no pide transportista ni vehículo', () => {
    expect(requiereTransportista('Remitente', '01', true)).toBe(false);
    expect(requiereVehiculo('Remitente', '02', true)).toBe(false);
    expect(requiereVehiculo('Transportista', null, true)).toBe(true);
  });

  it('cada motivo pide sus datos, como la API', () => {
    expect(requiereProveedor('Remitente', '02')).toBe(true);
    expect(requiereProveedor('Remitente', '07')).toBe(true);
    expect(requiereProveedor('Transportista', '02')).toBe(false);
    expect(requiereComprador('Remitente', '03')).toBe(true);
    expect(requiereEstablecimientos('Remitente', '04')).toBe(true);
    expect(destinatarioEsLaEmpresa('Remitente', '04')).toBe(true);
    expect(destinatarioEsLaEmpresa('Remitente', '01')).toBe(false);
  });

  it('arma el número con 8 dígitos', () => {
    expect(numeroGuia({ serie: 'T001', numero: 12 })).toBe('T001-00000012');
  });

  it('no deja reenviar una guía aceptada, rechazada o anulada', () => {
    expect(puedeEnviarGuia('Borrador')).toBe(true);
    expect(puedeEnviarGuia('ErrorEnvio')).toBe(true);
    expect(puedeEnviarGuia('Aceptada')).toBe(false);
    expect(puedeEnviarGuia('Rechazada')).toBe(false);
  });

  it('muestra la guía sin enviar como aviso', () => {
    expect(vistaEstadoGuia('Borrador')).toEqual({ texto: 'Sin enviar', clase: 'is-warn' });
  });
});
