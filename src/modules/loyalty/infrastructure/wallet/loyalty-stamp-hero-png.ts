/**
 * Rasteriza el hero de sellos para que Google Wallet pueda mostrarlo.
 *
 * Sin foto: PNG del SVG (colores planos, nítido y liviano). Con foto: la foto
 * se recorta a la medida del hero, el SVG (velo + sellos) se compone encima y
 * sale en JPEG, que pesa una fracción del PNG para una imagen fotográfica.
 */
import sharp from 'sharp';
import { STAMP_HERO_HEIGHT, STAMP_HERO_WIDTH } from './loyalty-stamp-hero.js';

export interface StampHeroImage {
  body: Buffer;
  contentType: 'image/png' | 'image/jpeg';
}

export async function renderStampHeroPng(svg: string): Promise<Buffer> {
  return sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toBuffer();
}

export async function renderStampHeroImage(
  svg: string,
  background?: Buffer | null,
): Promise<StampHeroImage> {
  if (!background) {
    return { body: await renderStampHeroPng(svg), contentType: 'image/png' };
  }
  const body = await sharp(background)
    .resize({ width: STAMP_HERO_WIDTH, height: STAMP_HERO_HEIGHT, fit: 'cover' })
    .composite([{ input: Buffer.from(svg), top: 0, left: 0 }])
    .jpeg({ quality: 85, mozjpeg: true })
    .toBuffer();
  return { body, contentType: 'image/jpeg' };
}
