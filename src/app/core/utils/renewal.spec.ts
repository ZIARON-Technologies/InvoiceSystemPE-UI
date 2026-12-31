import type { PlanStatus } from '../services/api/subscription.api';
import { notifyRenewal, daysForExpire, dueDate, expirationText } from './renewal';

const plan = (status: PlanStatus['status'], endDate: string | null): PlanStatus => ({
  code: 'PYME',
  name: 'Pyme',
  status,
  testEnd: null,
  endDate,
  maxCompanies: 1,
  maxUsers: 3,
  maxMonthlyDocuments: 500,
  allowsApi: false,
  usedCompanies: 1,
  usedUsers: 1,
  usedMonthDocuments: 10,
  cycle: 'Monthly',
  custom: false,
});

describe('aviso de renovación', () => {
  // 15/01/2027 a las 09:00 en Lima.
  const now = new Date('2027-01-15T14:00:00Z');

  it('cuenta días calendario en hora de Perú', () => {
    // 18/01 a las 23:00 en Lima ya es 19/01 en UTC.
    expect(daysForExpire(plan('Active', '2027-01-19T04:00:00Z'), now)).toBe(3);
    expect(daysForExpire(plan('Active', '2027-01-15T23:00:00Z'), now)).toBe(0);
    // Sin zona horaria se interpreta como UTC.
    expect(daysForExpire(plan('Active', '2027-01-19T04:00:00'), now)).toBe(3);
  });

  it('solo aplica a planes activos con fecha de fin', () => {
    expect(daysForExpire(plan('Test', '2027-01-19T04:00:00Z'), now)).toBeNull();
    expect(daysForExpire(plan('Active', null), now)).toBeNull();
    expect(daysForExpire(null, now)).toBeNull();
  });

  it('avisa desde 7 días antes hasta el mismo día', () => {
    expect(notifyRenewal(7)).toBe(true);
    expect(notifyRenewal(0)).toBe(true);
    expect(notifyRenewal(8)).toBe(false);
    expect(notifyRenewal(-1)).toBe(false);
    expect(notifyRenewal(null)).toBe(false);
  });

  it('describe el vencimiento', () => {
    expect(expirationText(0)).toBe('vence hoy');
    expect(expirationText(1)).toBe('vence mañana');
    expect(expirationText(5)).toBe('vence en 5 días');
  });

  it('muestra la fecha de fin en hora de Perú', () => {
    expect(dueDate('2027-01-19T04:00:00Z')).toBe('18/01/2027');
    expect(dueDate('2027-01-19T04:00:00')).toBe('18/01/2027');
  });
});
