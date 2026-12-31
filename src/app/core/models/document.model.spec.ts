import { resultMessage, statusView } from './document.model';

describe('statusView', () => {
  it('pinta el semáforo de SUNAT', () => {
    expect(statusView('Accepted').class).toBe('is-ok');
    expect(statusView('AcceptedWithObservations').class).toBe('is-warn');
    expect(statusView('Rejected').class).toBe('is-err');
    expect(statusView('SubmissionPending').class).toBe('is-info');
  });

  it('distingue el error que se reintenta solo del que hay que corregir', () => {
    expect(statusView('SubmissionError', '2027-01-01T10:00:00Z')).toEqual({
      text: 'Reintentando envío',
      class: 'is-warn',
    });
    expect(statusView('SubmissionError', null)).toEqual({ text: 'Error de envío', class: 'is-err' });
  });
});

describe('resultMessage', () => {
  it('felicita y dice qué hacer, con el número', () => {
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

  it('distingue el reintento automático del error que hay que corregir', () => {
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
