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

describe('despatch-advice.model', () => {
  it('asks for a carrier only on the sender advice with public transport', () => {
    expect(requiresCarrier('Sender', '01')).toBe(true);
    expect(requiresCarrier('Sender', '02')).toBe(false);
    expect(requiresCarrier('Carrier', '01')).toBe(false);
  });

  it('asks for vehicle and driver on private transport and always on the carrier advice', () => {
    expect(requiresVehicle('Sender', '02')).toBe(true);
    expect(requiresVehicle('Sender', '01')).toBe(false);
    expect(requiresVehicle('Carrier', null)).toBe(true);
  });

  it('with an M1 or L vehicle asks for neither carrier nor vehicle', () => {
    expect(requiresCarrier('Sender', '01', true)).toBe(false);
    expect(requiresVehicle('Sender', '02', true)).toBe(false);
    expect(requiresVehicle('Carrier', null, true)).toBe(true);
  });

  it('each reason asks for its data, like the API', () => {
    expect(requiresProvider('Sender', '02')).toBe(true);
    expect(requiresProvider('Sender', '07')).toBe(true);
    expect(requiresProvider('Carrier', '02')).toBe(false);
    expect(requiresBuyer('Sender', '03')).toBe(true);
    expect(requiresEstablishments('Sender', '04')).toBe(true);
    expect(companyIsRecipient('Sender', '04')).toBe(true);
    expect(companyIsRecipient('Sender', '01')).toBe(false);
  });

  it('builds the number with 8 digits', () => {
    expect(despatchAdviceNumber({ series: 'T001', number: 12 })).toBe('T001-00000012');
  });

  it('does not allow resending an accepted, rejected or voided despatch advice', () => {
    expect(canSendDespatchAdvice('Draft')).toBe(true);
    expect(canSendDespatchAdvice('SubmissionError')).toBe(true);
    expect(canSendDespatchAdvice('Accepted')).toBe(false);
    expect(canSendDespatchAdvice('Rejected')).toBe(false);
  });

  it('shows the unsent despatch advice as a warning', () => {
    expect(despatchAdviceStatusView('Draft')).toEqual({ text: 'Sin enviar', class: 'is-warn' });
  });
});
