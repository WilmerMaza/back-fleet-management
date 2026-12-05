import { describe, expect, it } from 'vitest';
import {
  documentMatchesStored,
  isValidPortalDocument,
  isValidPortalPlate,
  normalizePortalDocument,
  normalizePortalPlate,
} from './normalize-portal-lookup.js';

describe('normalizePortalPlate', () => {
  it('normaliza espacios y guiones', () => {
    expect(normalizePortalPlate(' abc-123 ')).toBe('ABC123');
  });

  it('valida longitud mínima', () => {
    expect(isValidPortalPlate('AB12')).toBe(false);
    expect(isValidPortalPlate('ABC123')).toBe(true);
  });
});

describe('normalizePortalDocument', () => {
  it('quita guiones y puntos del NIT', () => {
    expect(normalizePortalDocument('800.999.888-1')).toBe('8009998881');
  });

  it('valida cédula mínima', () => {
    expect(isValidPortalDocument('1234')).toBe(false);
    expect(isValidPortalDocument('1234567890')).toBe(true);
  });
});

describe('documentMatchesStored', () => {
  it('acepta documentNumber o nit', () => {
    expect(documentMatchesStored('1234567890', '1234567890', null)).toBe(true);
    expect(documentMatchesStored('8009998881', null, '800999888-1')).toBe(true);
    expect(documentMatchesStored('999', '1234567890', null)).toBe(false);
  });
});
