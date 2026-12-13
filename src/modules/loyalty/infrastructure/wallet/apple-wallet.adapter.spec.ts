/**
 * Hash de token PassKit.
 */
import { describe, expect, it } from 'vitest';
import { hashAppleAuthToken, timingSafeEqualHex } from './apple-wallet.adapter.js';

describe('apple-wallet.adapter helpers', () => {
  it('hashAppleAuthToken es estable', () => {
    const a = hashAppleAuthToken('token-abc');
    const b = hashAppleAuthToken('token-abc');
    expect(a).toBe(b);
    expect(a).toHaveLength(64);
  });

  it('timingSafeEqualHex compara hex', () => {
    const h = hashAppleAuthToken('x');
    expect(timingSafeEqualHex(h, h)).toBe(true);
    expect(timingSafeEqualHex(h, hashAppleAuthToken('y'))).toBe(false);
  });
});
