import { resultMessage, statusView } from './document.model';

describe('statusView', () => {
  it('paints the SUNAT status light', () => {
    expect(statusView('Accepted').class).toBe('is-ok');
    expect(statusView('AcceptedWithObservations').class).toBe('is-warn');
    expect(statusView('Rejected').class).toBe('is-err');
    expect(statusView('SubmissionPending').class).toBe('is-info');
  });

  it('tells the error that retries by itself from the one that must be fixed', () => {
    expect(statusView('SubmissionError', '2027-01-01T10:00:00Z')).toEqual({
      text: 'Reintentando envío',
      class: 'is-warn',
    });
    expect(statusView('SubmissionError', null)).toEqual({ text: 'Error de envío', class: 'is-err' });
  });
});

describe('resultMessage', () => {
  it('congratulates and says what to do, with the number', () => {
    const r = resultMessage({
      documentType: '03',
      seriesNumber: 'B001-00000001',
      status: 'Accepted',
    });
    expect(r.title).toBe('¡Boleta electrónica emitida!');
    expect(r.text).toBe(
      'Tu boleta electrónica B001-00000001 fue aceptada por SUNAT. Ya puedes entregársela a tu cliente.',
    );
    expect(r.notice).toBe('ok');
  });

  it('tells the automatic retry from the error that must be fixed', () => {
    const base = {
      documentType: '01',
      seriesNumber: 'F001-00000002',
      status: 'SubmissionError' as const,
    };
    expect(resultMessage({ ...base, nextAttemptAt: '2027-01-01T10:00:00Z' }).notice).toBe(
      'info',
    );
    expect(resultMessage({ ...base, nextAttemptAt: null }).text).toContain('Reenviar a SUNAT');
  });
});
