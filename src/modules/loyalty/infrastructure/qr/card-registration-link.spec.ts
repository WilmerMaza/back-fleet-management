/**
 * Firma y verificación del link de ficha digital.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  buildCardRegistrationUrl,
  signCardRegistrationLink,
  verifyCardRegistrationLink,
} from './card-registration-link.js';

describe('card-registration-link', () => {
  const prevSecret = process.env.JWT_SECRET;
  const prevFront = process.env.APP_FRONTEND_URL;

  beforeEach(() => {
    process.env.JWT_SECRET = 'test-jwt-secret-konti-min-32b!!';
    process.env.APP_FRONTEND_URL = 'https://app.example';
  });

  afterEach(() => {
    process.env.JWT_SECRET = prevSecret;
    process.env.APP_FRONTEND_URL = prevFront;
  });

  it('firma y valida un link vigente', () => {
    const link = signCardRegistrationLink(
      '11111111-1111-4111-8111-111111111111',
      '22222222-2222-4222-8222-222222222222',
    );
    expect(verifyCardRegistrationLink(link)).toBe(true);
    const url = buildCardRegistrationUrl(link);
    expect(url).toContain('/portal/loyalty/card?');
    expect(url).toContain('b=11111111-1111-4111-8111-111111111111');
    expect(url).toContain(`s=${link.sig}`);
  });

  it('rechaza firma alterada', () => {
    const link = signCardRegistrationLink(
      '11111111-1111-4111-8111-111111111111',
      '22222222-2222-4222-8222-222222222222',
    );
    expect(
      verifyCardRegistrationLink({ ...link, sig: `${link.sig}x` }),
    ).toBe(false);
  });
});
