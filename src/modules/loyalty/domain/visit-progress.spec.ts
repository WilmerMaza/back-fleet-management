/**
 * Pruebas unitarias de progreso de ciclo de fidelización.
 */
import { describe, expect, it } from 'vitest';
import {
  applyRecordedVisit,
  isValidHexColor,
  recalculateProgressFromActiveVisits,
} from './visit-progress.js';

describe('applyRecordedVisit', () => {
  it('incrementa visitas sin completar ciclo', () => {
    const result = applyRecordedVisit({
      currentCycle: 1,
      visitsInCycle: 2,
      totalVisits: 2,
      visitsRequired: 5,
      repeatable: true,
    });
    expect(result.visitNumber).toBe(3);
    expect(result.issuedRewardCycle).toBeNull();
    expect(result.nextState.visitsInCycle).toBe(3);
    expect(result.nextState.currentCycle).toBe(1);
  });

  it('completa ciclo repetible y reinicia contador', () => {
    const result = applyRecordedVisit({
      currentCycle: 1,
      visitsInCycle: 4,
      totalVisits: 4,
      visitsRequired: 5,
      repeatable: true,
    });
    expect(result.visitNumber).toBe(5);
    expect(result.issuedRewardCycle).toBe(1);
    expect(result.nextState.currentCycle).toBe(2);
    expect(result.nextState.visitsInCycle).toBe(0);
    expect(result.nextState.totalVisits).toBe(5);
  });

  it('completa ciclo no repetible sin avanzar ciclo', () => {
    const result = applyRecordedVisit({
      currentCycle: 1,
      visitsInCycle: 2,
      totalVisits: 2,
      visitsRequired: 3,
      repeatable: false,
    });
    expect(result.issuedRewardCycle).toBe(1);
    expect(result.nextState.currentCycle).toBe(1);
    expect(result.nextState.visitsInCycle).toBe(3);
  });
});

describe('recalculateProgressFromActiveVisits', () => {
  it('recalcula tras anulación en programa repetible', () => {
    expect(
      recalculateProgressFromActiveVisits({
        visitsRequired: 5,
        repeatable: true,
        activeVisitCount: 7,
      }),
    ).toEqual({ currentCycle: 2, visitsInCycle: 2, totalVisits: 7 });
  });

  it('maneja cero visitas', () => {
    expect(
      recalculateProgressFromActiveVisits({
        visitsRequired: 5,
        repeatable: true,
        activeVisitCount: 0,
      }),
    ).toEqual({ currentCycle: 1, visitsInCycle: 0, totalVisits: 0 });
  });
});

describe('isValidHexColor', () => {
  it('acepta hex válidos', () => {
    expect(isValidHexColor('#0F5B5B')).toBe(true);
    expect(isValidHexColor('#fff')).toBe(true);
  });
  it('rechaza inválidos', () => {
    expect(isValidHexColor('0F5B5B')).toBe(false);
    expect(isValidHexColor('#GG0000')).toBe(false);
  });
});
