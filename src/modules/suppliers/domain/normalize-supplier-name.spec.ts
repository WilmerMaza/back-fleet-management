import { describe, expect, it } from 'vitest';
import {
  isValidSupplierName,
  normalizeSupplierName,
  normalizeSupplierNit,
} from './normalize-supplier-name.js';

describe('normalizeSupplierName', () => {
  it('colapsa espacios y minúsculas es-CO', () => {
    expect(normalizeSupplierName('  Acme   Lubricantes  ')).toBe('acme lubricantes');
  });

  it('valida longitud tras normalizar', () => {
    expect(isValidSupplierName('  A  ')).toBe(true);
    expect(isValidSupplierName('   ')).toBe(false);
  });
});

describe('normalizeSupplierNit', () => {
  it('devuelve null si vacío', () => {
    expect(normalizeSupplierNit('')).toBeNull();
    expect(normalizeSupplierNit('   ')).toBeNull();
    expect(normalizeSupplierNit(null)).toBeNull();
  });

  it('upper y sin espacios', () => {
    expect(normalizeSupplierNit(' 900 123 ')).toBe('900123');
  });
});
