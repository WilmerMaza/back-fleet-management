import { describe, expect, it } from 'vitest';
import {
  brandContrastIssues,
  contrastRatio,
  KONTI_ACCENT_COLOR,
  KONTI_PRIMARY_COLOR,
  normalizeHexColor,
} from './brand-colors.js';

describe('normalizeHexColor', () => {
  it('normaliza forma corta, sin # y minúsculas', () => {
    expect(normalizeHexColor('#abc')).toBe('#AABBCC');
    expect(normalizeHexColor(' 0f5b5b ')).toBe('#0F5B5B');
  });

  it('rechaza valores inválidos', () => {
    expect(normalizeHexColor('')).toBeNull();
    expect(normalizeHexColor(undefined)).toBeNull();
    expect(normalizeHexColor('#12345')).toBeNull();
    expect(normalizeHexColor('rgb(0,0,0)')).toBeNull();
  });
});

describe('contrastRatio', () => {
  it('blanco/negro = 21', () => {
    expect(contrastRatio('#FFFFFF', '#000000')).toBeCloseTo(21, 1);
  });
});

describe('brandContrastIssues', () => {
  it('la marca KONTI cumple AA', () => {
    expect(brandContrastIssues(KONTI_PRIMARY_COLOR, KONTI_ACCENT_COLOR)).toEqual([]);
  });

  it('rechaza primario claro y acento oscuro', () => {
    expect(brandContrastIssues('#FFE066', '#1E293B')).toEqual([
      'PRIMARY_LOW_CONTRAST',
      'ACCENT_LOW_CONTRAST',
    ]);
  });
});
