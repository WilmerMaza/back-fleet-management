/**
 * Pruebas del generador local de QR Add-to-Wallet.
 */
import { describe, expect, it } from 'vitest';
import { generateQrImage } from './generate-qr.js';

describe('generateQrImage', () => {
  it('genera PNG a partir de installUrl', async () => {
    const result = await generateQrImage(
      'https://example.com/wallet/install/abc',
      'png',
    );
    expect(result.contentType).toBe('image/png');
    expect(Buffer.isBuffer(result.body)).toBe(true);
    expect((result.body as Buffer).length).toBeGreaterThan(100);
  });

  it('genera SVG a partir de installUrl', async () => {
    const result = await generateQrImage(
      'https://pay.google.com/gp/v/save/token',
      'svg',
    );
    expect(result.contentType).toContain('svg');
    expect(String(result.body)).toContain('<svg');
  });
});
