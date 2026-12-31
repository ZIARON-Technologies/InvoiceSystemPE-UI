import {
  companyIsRecipient,
  despatchAdviceNumber,
  canSendDespatchAdvice,
  requiresBuyer,
  requiresEstablishments,
  requiresProvider,
  requiresCarrier,
  requiresVehicle,
  despatchAdviceStatusView,
} from './despatch-advice.model';

describe('guia-remision.model', () => {
  it('pide transportista solo en la remitente con transporte público', () => {
    expect(requiresCarrier('Sender', '01')).toBe(true);
    expect(requiresCarrier('Sender', '02')).toBe(false);
    expect(requiresCarrier('Carrier', '01')).toBe(false);
  });

  it('pide vehículo y conductor en transporte privado y siempre en la transportista', () => {
    expect(requiresVehicle('Sender', '02')).toBe(true);
    expect(requiresVehicle('Sender', '01')).toBe(false);
    expect(requiresVehicle('Carrier', null)).toBe(true);
  });

  it('con un vehículo M1 o L no pide transportista ni vehículo', () => {
    expect(requiresCarrier('Sender', '01', true)).toBe(false);
    expect(requiresVehicle('Sender', '02', true)).toBe(false);
    expect(requiresVehicle('Carrier', null, true)).toBe(true);
  });

  it('cada motivo pide sus datos, como la API', () => {
    expect(requiresProvider('Sender', '02')).toBe(true);
    expect(requiresProvider('Sender', '07')).toBe(true);
    expect(requiresProvider('Carrier', '02')).toBe(false);
    expect(requiresBuyer('Sender', '03')).toBe(true);
    expect(requiresEstablishments('Sender', '04')).toBe(true);
    expect(companyIsRecipient('Sender', '04')).toBe(true);
    expect(companyIsRecipient('Sender', '01')).toBe(false);
  });

  it('arma el número con 8 dígitos', () => {
    expect(despatchAdviceNumber({ series: 'T001', number: 12 })).toBe('T001-00000012');
  });

  it('no deja reenviar una guía aceptada, rechazada o anulada', () => {
    expect(canSendDespatchAdvice('Draft')).toBe(true);
    expect(canSendDespatchAdvice('SubmissionError')).toBe(true);
    expect(canSendDespatchAdvice('Accepted')).toBe(false);
    expect(canSendDespatchAdvice('Rejected')).toBe(false);
  });

  it('muestra la guía sin enviar como aviso', () => {
    expect(despatchAdviceStatusView('Draft')).toEqual({ text: 'Sin enviar', class: 'is-warn' });
  });
});
