/**
 * Generación local de QR (Add-to-Wallet). Sin APIs SaaS de terceros.
 *
 * Prioriza lectura instantánea en cámara móvil:
 * - Zona silenciosa ISO (`margin: 4`) y máximo contraste (`#000000` sobre `#FFFFFF`).
 * - Corrección `'L'` para URLs largas (> 400 chars, p. ej. JWT de Google Wallet)
 *   y `'M'` para URLs cortas (Apple Wallet): evita matrices ultra densas sin
 *   sacrificar fiabilidad en pantalla limpia (no se superpone logo al QR).
 * - PNG a 720 px para nitidez en pantallas HiDPI cuando no se usa SVG.
 */
import QRCode from 'qrcode';

export type QrImageFormat = 'png' | 'svg';

const QR_DARK_COLOR = '#000000';
const QR_LIGHT_COLOR = '#FFFFFF';
const QR_MARGIN_MODULES = 4;
const QR_PNG_WIDTH = 720;
const LONG_PAYLOAD_THRESHOLD = 400;

export function pickQrErrorCorrectionLevel(payload: string): 'L' | 'M' {
  return payload.length > LONG_PAYLOAD_THRESHOLD ? 'L' : 'M';
}

export async function generateQrImage(
  payload: string,
  format: QrImageFormat,
): Promise<{ contentType: string; body: Buffer | string }> {
  const color = {
    dark: QR_DARK_COLOR,
    light: QR_LIGHT_COLOR,
  };
  const errorCorrectionLevel = pickQrErrorCorrectionLevel(payload);

  if (format === 'svg') {
    const body = await QRCode.toString(payload, {
      type: 'svg',
      margin: QR_MARGIN_MODULES,
      errorCorrectionLevel,
      color,
    });
    return { contentType: 'image/svg+xml; charset=utf-8', body };
  }

  const body = await QRCode.toBuffer(payload, {
    type: 'png',
    margin: QR_MARGIN_MODULES,
    errorCorrectionLevel,
    width: QR_PNG_WIDTH,
    color,
  });
  return { contentType: 'image/png', body };
}
