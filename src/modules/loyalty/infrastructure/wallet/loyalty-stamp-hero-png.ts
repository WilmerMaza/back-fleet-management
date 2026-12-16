/**
 * Convierte el SVG de sellos a PNG para que Google Wallet pueda mostrarlo.
 */
import sharp from 'sharp';

export async function renderStampHeroPng(svg: string): Promise<Buffer> {
  return sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toBuffer();
}
