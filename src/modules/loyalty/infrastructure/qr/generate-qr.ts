/**
 * Generación local de QR (Add-to-Wallet). Sin APIs SaaS de terceros.
 *
 * Usa `errorCorrectionLevel: 'H'` (30% de redundancia) para permitir
 * incrustar el isotipo de marca en el centro sin comprometer el escaneo.
 */
import QRCode from 'qrcode';

export type QrImageFormat = 'png' | 'svg';

const QR_DARK_COLOR = '#0F172A';
const QR_LIGHT_COLOR = '#FFFFFF';

export async function generateQrImage(
  payload: string,
  format: QrImageFormat,
): Promise<{ contentType: string; body: Buffer | string }> {
  const color = {
    dark: QR_DARK_COLOR,
    light: QR_LIGHT_COLOR,
  };

  if (format === 'svg') {
    const body = await QRCode.toString(payload, {
      type: 'svg',
      margin: 2,
      errorCorrectionLevel: 'H',
      color,
    });
    return { contentType: 'image/svg+xml; charset=utf-8', body };
  }

  const body = await QRCode.toBuffer(payload, {
    type: 'png',
    margin: 2,
    errorCorrectionLevel: 'H',
    width: 360,
    color,
  });
  return { contentType: 'image/png', body };
}
