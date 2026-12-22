import { describe, expect, it } from 'vitest';
import {
  customerScanCode,
  maskCustomerDocument,
  normalizeCustomerDocument,
} from './card-scan-code.js';

describe('normalizeCustomerDocument', () => {
  it('quita puntos, guiones y espacios y pasa a mayúscula', () => {
    expect(normalizeCustomerDocument(' 1.234.567.890 ')).toBe('1234567890');
    expect(normalizeCustomerDocument('900123456-7')).toBe('9001234567');
    expect(normalizeCustomerDocument('pe 12ab')).toBe('PE12AB');
  });

  it('devuelve vacío para null o solo símbolos', () => {
    expect(normalizeCustomerDocument(null)).toBe('');
    expect(normalizeCustomerDocument(' -. ')).toBe('');
  });
});

describe('maskCustomerDocument', () => {
  it('muestra solo los últimos 4 caracteres', () => {
    expect(maskCustomerDocument('1234567890')).toBe('•••• 7890');
  });

  it('oculta por completo documentos cortos', () => {
    expect(maskCustomerDocument('1234')).toBe('••••');
    expect(maskCustomerDocument('')).toBe('');
  });
});

describe('customerScanCode', () => {
  it('usa el documento de una persona y el NIT de una empresa', () => {
    expect(customerScanCode({ type: 'PERSON', documentNumber: '1.234.567', nit: null })).toBe(
      '1234567',
    );
    expect(customerScanCode({ type: 'COMPANY', documentNumber: null, nit: '900.123.456-7' })).toBe(
      '9001234567',
    );
  });

  it('cae al otro campo si el principal falta', () => {
    expect(customerScanCode({ type: 'COMPANY', documentNumber: '555', nit: null })).toBe('555');
    expect(customerScanCode({ type: 'PERSON', documentNumber: null, nit: null })).toBe('');
  });
});
