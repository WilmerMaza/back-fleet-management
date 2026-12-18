/**
 * Pruebas de la configuración opcional de R2.
 */
import { describe, expect, it } from 'vitest';
import { r2ConfigOrNull } from './storage.config.js';

const full = {
  R2_ACCOUNT_ID: 'acc',
  R2_ACCESS_KEY_ID: 'key',
  R2_SECRET_ACCESS_KEY: 'secret',
  R2_BUCKET: 'konti-assets',
  R2_PUBLIC_BASE_URL: 'https://assets.konti.test/',
};

describe('r2ConfigOrNull', () => {
  it('null si falta alguna variable', () => {
    expect(r2ConfigOrNull({ ...full, R2_BUCKET: '' })).toBeNull();
  });

  it('recorta la barra final de la URL pública', () => {
    expect(r2ConfigOrNull(full)?.publicBaseUrl).toBe('https://assets.konti.test');
  });

  it('exige https en la URL pública', () => {
    expect(() => r2ConfigOrNull({ ...full, R2_PUBLIC_BASE_URL: 'http://x.test' })).toThrow();
  });
});
