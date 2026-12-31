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

describe('renewal notice', () => {
  // 15/01/2027 a las 09:00 en Lima.
  const now = new Date('2027-01-15T14:00:00Z');

  it('counts calendar days in Peru time', () => {
    // 18/01 a las 23:00 en Lima ya es 19/01 en UTC.
    expect(daysForExpire(plan('Active', '2027-01-19T04:00:00Z'), now)).toBe(3);
    expect(daysForExpire(plan('Active', '2027-01-15T23:00:00Z'), now)).toBe(0);
    // Sin zona horaria se interpreta como UTC.
    expect(daysForExpire(plan('Active', '2027-01-19T04:00:00'), now)).toBe(3);
  });

  it('only applies to active plans with an end date', () => {
    expect(daysForExpire(plan('Test', '2027-01-19T04:00:00Z'), now)).toBeNull();
    expect(daysForExpire(plan('Active', null), now)).toBeNull();
    expect(daysForExpire(null, now)).toBeNull();
  });

  it('warns from 7 days before up to the same day', () => {
    expect(notifyRenewal(7)).toBe(true);
    expect(notifyRenewal(0)).toBe(true);
    expect(notifyRenewal(8)).toBe(false);
    expect(notifyRenewal(-1)).toBe(false);
    expect(notifyRenewal(null)).toBe(false);
  });

  it('describes the expiration', () => {
    expect(expirationText(0)).toBe('vence hoy');
    expect(expirationText(1)).toBe('vence mañana');
    expect(expirationText(5)).toBe('vence en 5 días');
  });

  it('shows the end date in Peru time', () => {
    expect(dueDate('2027-01-19T04:00:00Z')).toBe('18/01/2027');
    expect(dueDate('2027-01-19T04:00:00')).toBe('18/01/2027');
  });
});
