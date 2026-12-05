import { describe, expect, it } from 'vitest';
import { evaluateScheduleStatus } from './evaluate-schedule.js';

describe('evaluateScheduleStatus', () => {
  it('marca OVERDUE por km con regla MILEAGE', () => {
    expect(
      evaluateScheduleStatus({
        ruleType: 'MILEAGE',
        status: 'SCHEDULED',
        nextDueMileage: 10000,
        nextDueDate: null,
        vehicleMileage: 10000,
        today: '2026-06-01',
      }),
    ).toBe('OVERDUE');
  });

  it('marca UPCOMING dentro del umbral de km', () => {
    expect(
      evaluateScheduleStatus({
        ruleType: 'WHICHEVER_FIRST',
        status: 'SCHEDULED',
        nextDueMileage: 10000,
        nextDueDate: '2027-01-01',
        vehicleMileage: 9200,
        today: '2026-06-01',
      }),
    ).toBe('UPCOMING');
  });

  it('conserva DONE', () => {
    expect(
      evaluateScheduleStatus({
        ruleType: 'TIME',
        status: 'DONE',
        nextDueMileage: null,
        nextDueDate: '2020-01-01',
        vehicleMileage: 0,
        today: '2026-06-01',
      }),
    ).toBe('DONE');
  });
});
