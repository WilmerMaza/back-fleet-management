/**
 * Generación local de QR (Add-to-Wallet). Sin APIs SaaS de terceros.
 */
import QRCode from 'qrcode';

export type QrImageFormat = 'png' | 'svg';

export async function generateQrImage(
  payload: string,
  format: QrImageFormat,
): Promise<{ contentType: string; body: Buffer | string }> {
  if (format === 'svg') {
    const body = await QRCode.toString(payload, {
      type: 'svg',
      margin: 1,
      errorCorrectionLevel: 'M',
    });
    return { contentType: 'image/svg+xml; charset=utf-8', body };
  }
  const body = await QRCode.toBuffer(payload, {
    type: 'png',
    margin: 1,
    errorCorrectionLevel: 'M',
    width: 320,
  });
  return { contentType: 'image/png', body };
}
